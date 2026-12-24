import { EventEmitter } from 'node:events';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHECK_ERROR_CATEGORIES, MONITOR_STATUSES } from '../../src/models/constants.js';
import { CheckResult, Incident, Monitor } from '../../src/models/index.js';
import {
  executeMonitorCheck,
  isMonitorCheckInFlight
} from '../../src/services/checkExecution.service.js';

function createControlledTransport(handler) {
  return vi.fn((options, responseCb) => {
    const req = new EventEmitter();
    req.destroy = vi.fn((err) => {
      if (err) {
        queueMicrotask(() => req.emit('error', err));
      }
    });
    req.write = vi.fn();
    req.end = vi.fn(() => {
      queueMicrotask(() => handler({ options, req, responseCb }));
    });
    return req;
  });
}

function emitHttpResponse(responseCb, statusCode, body = '{"ok":true}') {
  const res = new EventEmitter();
  res.statusCode = statusCode;
  res.headers = { 'content-type': 'application/json' };
  res.resume = vi.fn();
  res.destroy = vi.fn();
  responseCb(res);
  res.emit('data', Buffer.from(body));
  res.emit('end');
}

describe('checkExecution.service', () => {
  let mongoServer;
  const publicLookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]);

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create({
      binary: { version: process.env.MONGOMS_VERSION || '8.0.17' }
    });
    await mongoose.connect(mongoServer.getUri());
  }, 30000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([
      Monitor.deleteMany({}),
      CheckResult.deleteMany({}),
      Incident.deleteMany({})
    ]);
    publicLookup.mockClear();
  });

  async function createMonitorDoc(overrides = {}) {
    return Monitor.create({
      userId: new mongoose.Types.ObjectId(),
      name: 'Service Endpoint',
      url: 'https://api.example.com/health',
      expectedStatusCodes: [200],
      timeoutMs: 1000,
      ...overrides
    });
  }

  it('executes a successful HTTP check, persists CheckResult, and updates Monitor fields', async () => {
    const monitor = await createMonitorDoc({ consecutiveFailures: 2 });
    const httpsTransport = createControlledTransport(({ responseCb }) => {
      emitHttpResponse(responseCb, 200);
    });

    const result = await executeMonitorCheck(monitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport }
    });

    expect(result.executed).toBe(true);
    expect(result.skipped).toBe(false);
    expect(result.checkResult.status).toBe(MONITOR_STATUSES.UP);
    expect(result.checkResult.statusCode).toBe(200);
    expect(result.checkResult.responseTimeMs).toBeGreaterThanOrEqual(0);
    expect(result.checkResult.errorCategory).toBeNull();

    expect(result.monitor.lastStatus).toBe(MONITOR_STATUSES.UP);
    expect(result.monitor.lastStatusCode).toBe(200);
    expect(result.monitor.lastResponseTimeMs).toBe(result.checkResult.responseTimeMs);
    expect(result.monitor.lastCheckAt).toEqual(result.checkResult.checkedAt);
    expect(result.monitor.consecutiveFailures).toBe(0);

    expect(await CheckResult.countDocuments({ monitorId: monitor._id })).toBe(1);
    expect(await Incident.countDocuments({ monitorId: monitor._id })).toBe(0);
  });

  it('increments consecutiveFailures on expected-status mismatch and resets to 0 on recovery without creating incidents', async () => {
    const monitor = await createMonitorDoc({ expectedStatusCodes: [200, 204] });

    const failTransport = createControlledTransport(({ responseCb }) => {
      emitHttpResponse(responseCb, 503, 'Service Unavailable');
    });

    const fail1 = await executeMonitorCheck(monitor, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: failTransport }
    });
    expect(fail1.checkResult.status).toBe(MONITOR_STATUSES.DOWN);
    expect(fail1.checkResult.statusCode).toBe(503);
    expect(fail1.checkResult.errorCategory).toBe(CHECK_ERROR_CATEGORIES.HTTP_STATUS_MISMATCH);
    expect(fail1.monitor.consecutiveFailures).toBe(1);

    const fail2 = await executeMonitorCheck(monitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: failTransport }
    });
    expect(fail2.monitor.consecutiveFailures).toBe(2);
    expect(fail2.incidentAction).toBe('OPENED');
    expect(await Incident.countDocuments({ monitorId: monitor._id, status: 'OPEN' })).toBe(1);

    const recoverTransport = createControlledTransport(({ responseCb }) => {
      emitHttpResponse(responseCb, 204, '');
    });
    const recovery = await executeMonitorCheck(monitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: recoverTransport }
    });
    expect(recovery.checkResult.status).toBe(MONITOR_STATUSES.UP);
    expect(recovery.monitor.consecutiveFailures).toBe(0);
    expect(recovery.incidentAction).toBe('RESOLVED');
    expect(await Incident.countDocuments({ monitorId: monitor._id, status: 'RESOLVED' })).toBe(1);
    expect(await CheckResult.countDocuments({ monitorId: monitor._id })).toBe(3);
  });

  it('classifies timeout and network failures safely as DOWN CheckResults', async () => {
    const monitor = await createMonitorDoc({ timeoutMs: 1000 });

    const timeoutTransport = createControlledTransport(() => {
      // Never emit response
    });
    const timeoutRes = await executeMonitorCheck(monitor, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: timeoutTransport }
    });

    expect(timeoutRes.executed).toBe(true);
    expect(timeoutRes.checkResult.status).toBe(MONITOR_STATUSES.DOWN);
    expect(timeoutRes.checkResult.statusCode).toBeNull();
    expect(timeoutRes.checkResult.errorCategory).toBe(CHECK_ERROR_CATEGORIES.TIMEOUT);
    expect(timeoutRes.monitor.consecutiveFailures).toBe(1);

    const networkErrTransport = createControlledTransport(({ req }) => {
      const err = new Error('connect ECONNREFUSED');
      err.code = 'ECONNREFUSED';
      req.emit('error', err);
    });
    const netRes = await executeMonitorCheck(monitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: networkErrTransport }
    });

    expect(netRes.checkResult.status).toBe(MONITOR_STATUSES.DOWN);
    expect(netRes.checkResult.statusCode).toBeNull();
    expect(netRes.checkResult.errorCategory).toBe(CHECK_ERROR_CATEGORIES.CONNECTION_ERROR);
    expect(netRes.monitor.consecutiveFailures).toBe(2);
  });

  it('skips paused and deleted monitors without executing HTTP requests or writing CheckResults', async () => {
    const pausedMonitor = await createMonitorDoc({ isActive: false });
    const httpsTransport = createControlledTransport(({ responseCb }) => {
      emitHttpResponse(responseCb, 200);
    });

    const pausedRes = await executeMonitorCheck(pausedMonitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport }
    });
    expect(pausedRes).toMatchObject({
      executed: false,
      skipped: true,
      reason: 'PAUSED',
      checkResult: null
    });

    const missingId = new mongoose.Types.ObjectId();
    const deletedRes = await executeMonitorCheck(missingId, {
      httpClientOptions: { lookup: publicLookup, httpsTransport }
    });
    expect(deletedRes).toMatchObject({
      executed: false,
      skipped: true,
      reason: 'DELETED',
      monitor: null,
      checkResult: null
    });
    expect(httpsTransport).not.toHaveBeenCalled();

    // Also test monitor deleted mid-flight during HTTP execution
    const midFlightMonitor = await createMonitorDoc();
    const midFlightTransport = createControlledTransport(async ({ responseCb }) => {
      await Monitor.deleteOne({ _id: midFlightMonitor._id });
      emitHttpResponse(responseCb, 200);
    });

    const midFlightRes = await executeMonitorCheck(midFlightMonitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: midFlightTransport }
    });
    expect(midFlightRes).toMatchObject({
      executed: false,
      skipped: true,
      reason: 'DELETED',
      checkResult: null
    });
    expect(await CheckResult.countDocuments({ monitorId: midFlightMonitor._id })).toBe(0);
  });

  it('prevents concurrent overlapping checks for the same monitor and releases lock afterwards', async () => {
    const monitor = await createMonitorDoc();
    const delayedTransport = createControlledTransport(({ responseCb }) => {
      setTimeout(() => emitHttpResponse(responseCb, 200), 30);
    });

    const [first, second] = await Promise.all([
      executeMonitorCheck(monitor._id, {
        httpClientOptions: { lookup: publicLookup, httpsTransport: delayedTransport }
      }),
      executeMonitorCheck(monitor._id, {
        httpClientOptions: { lookup: publicLookup, httpsTransport: delayedTransport }
      })
    ]);

    expect(first.executed).toBe(true);
    expect(second).toMatchObject({
      executed: false,
      skipped: true,
      reason: 'IN_FLIGHT',
      checkResult: null
    });
    expect(delayedTransport).toHaveBeenCalledTimes(1);
    expect(isMonitorCheckInFlight(monitor._id)).toBe(false);

    // Lock was released, so a subsequent check executes normally
    const third = await executeMonitorCheck(monitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: delayedTransport }
    });
    expect(third.executed).toBe(true);
    expect(await CheckResult.countDocuments({ monitorId: monitor._id })).toBe(2);
  });

  it('propagates unexpected database persistence errors instead of swallowing them as network failures', async () => {
    const monitor = await createMonitorDoc();
    const httpsTransport = createControlledTransport(({ responseCb }) => {
      emitHttpResponse(responseCb, 200);
    });

    const createSpy = vi
      .spyOn(CheckResult, 'create')
      .mockRejectedValueOnce(new Error('Database write failed'));

    await expect(
      executeMonitorCheck(monitor._id, {
        httpClientOptions: { lookup: publicLookup, httpsTransport }
      })
    ).rejects.toThrow('Database write failed');

    createSpy.mockRestore();
    expect(isMonitorCheckInFlight(monitor._id)).toBe(false);
  });

  it('transmits POST method, custom headers, and JSON body for 201 checks and maps slow POST timeouts to DOWN', async () => {
    const postMonitor = await createMonitorDoc({
      name: 'POST Payload Monitor',
      url: 'https://api.example.com/posts',
      method: 'POST',
      headers: new Map([['X-CloudPulse-Check', 'qa-15m']]),
      body: '{"title":"cloudpulse","body":"heartbeat","userId":1}',
      expectedStatusCodes: [201],
      timeoutMs: 1000
    });

    const slowPostTransport = createControlledTransport(() => {
      // Intentionally stall to reproduce >timeoutMs slow POST response
    });

    const timeoutRes = await executeMonitorCheck(postMonitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: slowPostTransport }
    });
    expect(timeoutRes.executed).toBe(true);
    expect(timeoutRes.checkResult.status).toBe('DOWN');
    expect(timeoutRes.checkResult.statusCode).toBeNull();
    expect(timeoutRes.checkResult.errorCategory).toBe('TIMEOUT');
    expect(timeoutRes.monitor.consecutiveFailures).toBe(1);

    const captured = [];
    const okPostTransport = createControlledTransport(({ options, req, responseCb }) => {
      captured.push({
        method: options.method,
        headers: options.headers,
        body: Buffer.concat(req.write.mock.calls.map(([chunk]) => Buffer.from(chunk))).toString(
          'utf8'
        )
      });
      emitHttpResponse(responseCb, 201);
    });

    const okRes = await executeMonitorCheck(postMonitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: okPostTransport }
    });
    expect(okRes.executed).toBe(true);
    expect(okRes.checkResult.status).toBe('UP');
    expect(okRes.checkResult.statusCode).toBe(201);
    expect(okRes.monitor.consecutiveFailures).toBe(0);
    expect(captured).toHaveLength(1);
    expect(captured[0].method).toBe('POST');
    expect(captured[0].headers['X-CloudPulse-Check']).toBe('qa-15m');
    expect(captured[0].headers['Content-Length']).toBe(
      String(Buffer.byteLength('{"title":"cloudpulse","body":"heartbeat","userId":1}'))
    );
    expect(captured[0].body).toBe('{"title":"cloudpulse","body":"heartbeat","userId":1}');
  });
});
