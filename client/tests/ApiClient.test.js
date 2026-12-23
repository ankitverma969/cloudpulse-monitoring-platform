import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearAuthTokens,
  createApiClient,
  getAccessToken,
  setAccessToken,
  setAuthFailureHandler,
  setCsrfToken
} from '../src/services/apiClient.js';

describe('apiClient 401 refresh & retry interceptor', () => {
  beforeEach(() => {
    clearAuthTokens();
    setAuthFailureHandler(null);
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('refreshes on 401, retries the original request once, and keeps tokens in memory only', async () => {
    const client = createApiClient();
    setAccessToken('expired-token');
    setCsrfToken('csrf-initial');

    let protectedCalls = 0;
    let refreshCalls = 0;

    client.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        refreshCalls += 1;
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: { accessToken: 'fresh-token', csrfToken: 'csrf-fresh' }
          }
        };
      }

      if (config.url === '/monitors') {
        protectedCalls += 1;
        if (protectedCalls === 1) {
          const err = new Error('Unauthorized');
          err.config = config;
          err.response = { status: 401, data: { error: { message: 'Token expired' } } };
          throw err;
        }
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { success: true, data: { monitors: [] } }
        };
      }

      throw new Error(`Unexpected URL: ${config.url}`);
    };

    const res = await client.get('/monitors');
    expect(res.status).toBe(200);
    expect(refreshCalls).toBe(1);
    expect(protectedCalls).toBe(2);
    expect(getAccessToken()).toBe('fresh-token');
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('shares a single refresh request across concurrent 401 responses', async () => {
    const client = createApiClient();
    setAccessToken('expired-token');

    let refreshCalls = 0;
    client.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 15));
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: { accessToken: 'shared-fresh-token', csrfToken: 'csrf-2' }
          }
        };
      }

      if (config.headers?.Authorization !== 'Bearer shared-fresh-token') {
        const err = new Error('Unauthorized');
        err.config = config;
        err.response = { status: 401, data: {} };
        throw err;
      }

      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { success: true, url: config.url }
      };
    };

    const [r1, r2] = await Promise.all([client.get('/dashboard'), client.get('/incidents')]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(refreshCalls).toBe(1);
  });

  it('clears tokens and triggers authFailureHandler when refresh fails', async () => {
    const client = createApiClient();
    setAccessToken('expired-token');
    const onFailure = vi.fn();
    setAuthFailureHandler(onFailure);

    let refreshCalls = 0;
    client.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        refreshCalls += 1;
      }
      const err = new Error('Unauthorized');
      err.config = config;
      err.response = { status: 401, data: {} };
      throw err;
    };

    await expect(client.get('/monitors')).rejects.toThrow('Unauthorized');
    expect(refreshCalls).toBe(1);
    expect(getAccessToken()).toBeNull();
    expect(onFailure).toHaveBeenCalledTimes(1);
  });

  it('does not attempt refresh on /auth/login 401 responses', async () => {
    const client = createApiClient();
    let refreshCalls = 0;

    client.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        refreshCalls += 1;
      }
      const err = new Error('Invalid credentials');
      err.config = config;
      err.response = { status: 401, data: {} };
      throw err;
    };

    await expect(client.post('/auth/login', { email: 'a@b.com', password: 'bad' })).rejects.toThrow(
      'Invalid credentials'
    );
    expect(refreshCalls).toBe(0);
  });

  it('reads cloudpulse_csrf_token cookie and attaches X-CSRF-Token header on requests', async () => {
    document.cookie = 'cloudpulse_csrf_token=cookie-csrf-123';
    const client = createApiClient();
    let seenCsrfHeader = null;

    client.defaults.adapter = async (config) => {
      seenCsrfHeader = config.headers?.['X-CSRF-Token'];
      return { status: 200, statusText: 'OK', headers: {}, config, data: { success: true } };
    };

    await client.post('/auth/logout');
    expect(seenCsrfHeader).toBe('cookie-csrf-123');
    document.cookie = 'cloudpulse_csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  });
});
