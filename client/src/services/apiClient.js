import axios from 'axios';

const AUTH_BYPASS_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

let inMemoryAccessToken = null;
let inMemoryCsrfToken = null;
let refreshPromise = null;
let authFailureHandler = null;

export function getAccessToken() {
  return inMemoryAccessToken;
}

export function setAccessToken(token) {
  inMemoryAccessToken = token || null;
}

export function clearAuthTokens() {
  inMemoryAccessToken = null;
  inMemoryCsrfToken = null;
}

export function setCsrfToken(token) {
  inMemoryCsrfToken = token || null;
}

export function setAuthFailureHandler(handler) {
  authFailureHandler = typeof handler === 'function' ? handler : null;
}

function readCsrfCookie() {
  if (typeof document === 'undefined' || !document.cookie) {
    return null;
  }
  const match = document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith('cloudpulse_csrf_token='));
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : null;
}

function isAuthBypassUrl(url = '') {
  return AUTH_BYPASS_PATHS.some((path) => url.includes(path));
}

export function extractApiErrorMessage(error, fallback = 'An unexpected error occurred') {
  const data = error?.response?.data;
  if (!data) {
    return error?.message || fallback;
  }

  const firstDetail = Array.isArray(data?.error?.details) ? data.error.details[0]?.message : null;
  if (firstDetail) {
    return firstDetail;
  }

  if (typeof data?.error?.message === 'string' && data.error.message.trim()) {
    return data.error.message;
  }

  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message;
  }

  return fallback;
}

export function createApiClient() {
  const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

  const client = axios.create({
    baseURL,
    withCredentials: true,
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest'
    }
  });

  client.interceptors.request.use((config) => {
    const nextConfig = config;
    nextConfig.headers = nextConfig.headers || {};

    if (inMemoryAccessToken && !nextConfig.headers.Authorization) {
      nextConfig.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
    }

    const csrfToken = inMemoryCsrfToken || readCsrfCookie();
    if (csrfToken && !nextConfig.headers['X-CSRF-Token']) {
      nextConfig.headers['X-CSRF-Token'] = csrfToken;
    }

    return nextConfig;
  });

  client.interceptors.response.use(
    (response) => response,
    async (error) => {
      const originalRequest = error?.config;
      const status = error?.response?.status;

      if (
        status !== 401 ||
        !originalRequest ||
        originalRequest._retry ||
        isAuthBypassUrl(originalRequest.url || '')
      ) {
        return Promise.reject(error);
      }

      originalRequest._retry = true;

      try {
        if (!refreshPromise) {
          refreshPromise = client.post('/auth/refresh').then((refreshRes) => {
            const data = refreshRes?.data?.data || {};
            if (data.accessToken) {
              setAccessToken(data.accessToken);
            }
            if (data.csrfToken) {
              setCsrfToken(data.csrfToken);
            }
            return data;
          });
        }

        const refreshed = await refreshPromise;
        originalRequest.headers = originalRequest.headers || {};
        if (refreshed?.accessToken) {
          originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        }

        return client(originalRequest);
      } catch (refreshError) {
        clearAuthTokens();
        authFailureHandler?.();
        return Promise.reject(refreshError);
      } finally {
        refreshPromise = null;
      }
    }
  );

  return client;
}

export const apiClient = createApiClient();
