import mongoose from 'mongoose';
import { describe, it, expect } from 'vitest';
import { Monitor } from '../../src/models/index.js';

function createValidMonitorData(overrides = {}) {
  return {
    userId: new mongoose.Types.ObjectId(),
    name: 'Public Health API',
    url: 'https://api.example.com/health',
    ...overrides
  };
}

async function validateDoc(doc) {
  try {
    await doc.validate();
    return null;
  } catch (err) {
    return err;
  }
}

describe('Monitor Model', () => {
  it('applies expected V1 defaults for a valid monitor', async () => {
    const monitor = new Monitor(createValidMonitorData());
    const err = await validateDoc(monitor);

    expect(err).toBeNull();
    expect(monitor.method).toBe('GET');
    expect(monitor.expectedStatusCodes).toEqual([200]);
    expect(monitor.intervalMinutes).toBe(5);
    expect(monitor.timeoutMs).toBe(10000);
    expect(monitor.isActive).toBe(true);
    expect(monitor.lastStatus).toBeNull();
    expect(monitor.lastCheckAt).toBeNull();
    expect(monitor.lastResponseTimeMs).toBeNull();
    expect(monitor.lastStatusCode).toBeNull();
    expect(monitor.consecutiveFailures).toBe(0);
    expect(Monitor.schema.path('createdAt')).toBeDefined();
    expect(Monitor.schema.path('updatedAt')).toBeDefined();
  });

  it('requires userId, name, and url', async () => {
    const err = await validateDoc(new Monitor({}));

    expect(err.errors.userId).toBeDefined();
    expect(err.errors.name).toBeDefined();
    expect(err.errors.url).toBeDefined();
  });

  it('validates HTTP/HTTPS URLs and rejects credentials in URL', async () => {
    const ftpErr = await validateDoc(
      new Monitor(createValidMonitorData({ url: 'ftp://example.com/file' }))
    );
    expect(ftpErr.errors.url).toBeDefined();

    const invalidUrlErr = await validateDoc(
      new Monitor(createValidMonitorData({ url: 'not-a-url' }))
    );
    expect(invalidUrlErr.errors.url).toBeDefined();

    const userInfoErr = await validateDoc(
      new Monitor(createValidMonitorData({ url: 'https://user:pass@example.com/health' }))
    );
    expect(userInfoErr.errors.url).toBeDefined();
  });

  it('enforces method, status enums, numeric ranges, and blocked headers', async () => {
    const methodErr = await validateDoc(new Monitor(createValidMonitorData({ method: 'DELETE' })));
    expect(methodErr.errors.method).toBeDefined();

    const statusErr = await validateDoc(
      new Monitor(createValidMonitorData({ lastStatus: 'WARNING' }))
    );
    expect(statusErr.errors.lastStatus).toBeDefined();

    const intervalErr = await validateDoc(
      new Monitor(createValidMonitorData({ intervalMinutes: 0 }))
    );
    expect(intervalErr.errors.intervalMinutes).toBeDefined();

    const timeoutErr = await validateDoc(new Monitor(createValidMonitorData({ timeoutMs: 500 })));
    expect(timeoutErr.errors.timeoutMs).toBeDefined();

    const codesErr = await validateDoc(
      new Monitor(createValidMonitorData({ expectedStatusCodes: [] }))
    );
    expect(codesErr.errors.expectedStatusCodes).toBeDefined();

    const authHeaderErr = await validateDoc(
      new Monitor(createValidMonitorData({ headers: { Authorization: 'Bearer secret' } }))
    );
    expect(authHeaderErr.errors.headers).toBeDefined();

    const cookieHeaderErr = await validateDoc(
      new Monitor(createValidMonitorData({ headers: new Map([['cookie', 'sid=abc']]) }))
    );
    expect(cookieHeaderErr.errors.headers).toBeDefined();

    const allowedErr = await validateDoc(
      new Monitor(createValidMonitorData({ headers: { 'X-Check-Source': 'cloudpulse' } }))
    );
    expect(allowedErr).toBeNull();
  });

  it('defines ownership and scheduler indexes', () => {
    const indexes = Monitor.schema.indexes();

    expect(indexes).toContainEqual([{ userId: 1, isActive: 1 }, expect.any(Object)]);
    expect(indexes).toContainEqual([{ userId: 1, name: 1 }, expect.any(Object)]);
    expect(indexes).toContainEqual([{ isActive: 1 }, expect.any(Object)]);
  });
});
