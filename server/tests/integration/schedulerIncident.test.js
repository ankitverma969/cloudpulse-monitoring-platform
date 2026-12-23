import { EventEmitter } from 'node:events';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMonitorScheduler } from '../../src/jobs/monitor.scheduler.js';
import {
  CHECK_ERROR_CATEGORIES,
  INCIDENT_STATUSES,
  MONITOR_STATUSES
} from '../../src/models/constants.js';
import { CheckResult, Incident, Monitor } from '../../src/models/index.js';
import { executeMonitorCheck } from '../../src/services/checkExecution.service.js';

function createDynamicTransport(handler) {
  return vi.fn((options, responseCb) => {
    const req = new EventEmitter();
    req.destroy = vi.fn((err) => {
      if (err) {
        queueMicrotask(() => req.emit('error', err));
      }
    });
    req.write = vi.fn();
    req.end = vi.fn(() => {
      handler(options, req, responseCb);
    });
    return req;
  });
}

function sendJsonResponse(responseCb, statusCode, body = '{"ok":true}') {
  queueMicrotask(() => {
    const res = new EventEmitter();
    res.statusCode = statusCode;
    res.headers = { 'content-type': 'application/json' };
    res.resume = vi.fn();
    res.destroy = vi.fn();
    responseCb(res);
    res.emit('data', Buffer.from(body));
    res.emit('end');
  });
}

describe('Scheduler + Incident Lifecycle Integration', () => {
  let mongoServer;
  const publicLookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]);

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create({
      binary: { version: process.env.MONGOMS_VERSION || '8.0.17' }
    });
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([Monitor.syncIndexes(), CheckResult.syncIndexes(), Incident.syncIndexes()]);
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

  it('executes due active monitor, persists CheckResult, and updates Monitor state', async () => {
    const userId = new mongoose.Types.ObjectId();
    const monitor = await Monitor.create({
      userId,
      name: 'API Gateway',
      url: 'https://api.example.com/health',
      intervalMinutes: 5,
      expectedStatusCodes: [200]
    });

    const transport = createDynamicTransport((_opts, _req, responseCb) => {
      sendJsonResponse(responseCb, 200);
    });

    const scheduler = createMonitorScheduler({
      executeCheck: (id) =>
        executeMonitorCheck(id, {
          httpClientOptions: { lookup: publicLookup, httpsTransport: transport }
        })
    });

    const tickResult = await scheduler.runTick(new Date());
    expect(tickResult).toEqual({ skipped: false, reason: null, checkedCount: 1 });
    expect(transport).toHaveBeenCalledTimes(1);

    const updatedMonitor = await Monitor.findById(monitor._id);
    expect(updatedMonitor.lastStatus).toBe(MONITOR_STATUSES.UP);
    expect(updatedMonitor.lastCheckAt).toBeInstanceOf(Date);
    expect(updatedMonitor.lastResponseTimeMs).toBeGreaterThanOrEqual(0);
    expect(updatedMonitor.lastStatusCode).toBe(200);
    expect(updatedMonitor.consecutiveFailures).toBe(0);

    const checkResults = await CheckResult.find({ monitorId: monitor._id });
    expect(checkResults).toHaveLength(1);
    expect(checkResults[0].status).toBe(MONITOR_STATUSES.UP);
    expect(checkResults[0].statusCode).toBe(200);
    expect(String(checkResults[0].userId)).toBe(String(userId));
    expect(await Incident.countDocuments({ monitorId: monitor._id })).toBe(0);
  });

  it('drives full incident lifecycle across scheduled ticks: open at 2nd fail, no duplicates, resolve on recovery, new incident on next outage', async () => {
    const userId = new mongoose.Types.ObjectId();
    const monitor = await Monitor.create({
      userId,
      name: 'Billing Service',
      url: 'https://billing.example.com/health',
      intervalMinutes: 5,
      expectedStatusCodes: [200]
    });

    let currentStatus = 503;
    const transport = createDynamicTransport((_opts, _req, responseCb) => {
      sendJsonResponse(responseCb, currentStatus);
    });

    const scheduler = createMonitorScheduler({
      executeCheck: (id) =>
        executeMonitorCheck(id, {
          httpClientOptions: { lookup: publicLookup, httpsTransport: transport }
        })
    });

    const baseTimeMs = Date.now();

    // Tick 1: 1st failure -> DOWN, consecutiveFailures = 1, no incident
    await scheduler.runTick(new Date(baseTimeMs));
    let latestMonitor = await Monitor.findById(monitor._id);
    expect(latestMonitor.lastStatus).toBe(MONITOR_STATUSES.DOWN);
    expect(latestMonitor.consecutiveFailures).toBe(1);
    expect(await Incident.countDocuments({ monitorId: monitor._id })).toBe(0);

    // Tick 2: 2nd consecutive failure -> creates 1 OPEN incident
    await scheduler.runTick(new Date(baseTimeMs + 6 * 60 * 1000));
    latestMonitor = await Monitor.findById(monitor._id);
    expect(latestMonitor.consecutiveFailures).toBe(2);

    let incidents = await Incident.find({ monitorId: monitor._id }).sort({ createdAt: 1 });
    expect(incidents).toHaveLength(1);
    expect(incidents[0].status).toBe(INCIDENT_STATUSES.OPEN);
    expect(incidents[0].failureCount).toBe(2);
    expect(incidents[0].lastFailureStatusCode).toBe(503);
    expect(incidents[0].resolvedAt).toBeNull();
    expect(String(incidents[0].userId)).toBe(String(userId));
    const firstIncidentId = incidents[0]._id;

    // Tick 3: 3rd consecutive failure -> updates existing OPEN incident, no duplicate
    currentStatus = 500;
    await scheduler.runTick(new Date(baseTimeMs + 12 * 60 * 1000));
    latestMonitor = await Monitor.findById(monitor._id);
    expect(latestMonitor.consecutiveFailures).toBe(3);

    incidents = await Incident.find({ monitorId: monitor._id });
    expect(incidents).toHaveLength(1);
    expect(String(incidents[0]._id)).toBe(String(firstIncidentId));
    expect(incidents[0].status).toBe(INCIDENT_STATUSES.OPEN);
    expect(incidents[0].failureCount).toBe(3);
    expect(incidents[0].lastFailureStatusCode).toBe(500);

    // Tick 4: Recovery (200 OK) -> resolves OPEN incident and records resolvedAt
    currentStatus = 200;
    await scheduler.runTick(new Date(baseTimeMs + 18 * 60 * 1000));
    latestMonitor = await Monitor.findById(monitor._id);
    expect(latestMonitor.lastStatus).toBe(MONITOR_STATUSES.UP);
    expect(latestMonitor.consecutiveFailures).toBe(0);

    const resolvedIncident = await Incident.findById(firstIncidentId);
    expect(resolvedIncident.status).toBe(INCIDENT_STATUSES.RESOLVED);
    expect(resolvedIncident.resolvedAt).toBeInstanceOf(Date);
    expect(resolvedIncident.recoveryStatusCode).toBe(200);

    // Tick 5 & 6: Subsequent outage (2 consecutive failures) -> creates a second OPEN incident
    currentStatus = 502;
    await scheduler.runTick(new Date(baseTimeMs + 24 * 60 * 1000));
    await scheduler.runTick(new Date(baseTimeMs + 30 * 60 * 1000));

    incidents = await Incident.find({ monitorId: monitor._id }).sort({ createdAt: 1 });
    expect(incidents).toHaveLength(2);
    expect(incidents[0].status).toBe(INCIDENT_STATUSES.RESOLVED);
    expect(incidents[1].status).toBe(INCIDENT_STATUSES.OPEN);
    expect(incidents[1].failureCount).toBe(2);
    expect(await CheckResult.countDocuments({ monitorId: monitor._id })).toBe(6);
  });

  it('skips paused and deleted monitors without executing HTTP checks or creating incidents', async () => {
    const userId = new mongoose.Types.ObjectId();
    await Monitor.create({
      userId,
      name: 'Paused Monitor',
      url: 'https://paused.example.com',
      isActive: false
    });
    const toDelete = await Monitor.create({
      userId,
      name: 'Deleted Monitor',
      url: 'https://deleted.example.com',
      isActive: true
    });
    await Monitor.deleteOne({ _id: toDelete._id });

    const transport = createDynamicTransport((_opts, _req, responseCb) => {
      sendJsonResponse(responseCb, 200);
    });

    const scheduler = createMonitorScheduler({
      executeCheck: (id) =>
        executeMonitorCheck(id, {
          httpClientOptions: { lookup: publicLookup, httpsTransport: transport }
        })
    });

    const tickResult = await scheduler.runTick(new Date());
    expect(tickResult).toEqual({ skipped: false, reason: null, checkedCount: 0 });
    expect(transport).not.toHaveBeenCalled();
    expect(await CheckResult.countDocuments({})).toBe(0);
    expect(await Incident.countDocuments({})).toBe(0);
  });

  it('isolates one monitor failure so other due monitors still complete', async () => {
    const userId = new mongoose.Types.ObjectId();
    const failingMonitor = await Monitor.create({
      userId,
      name: 'Failing Host',
      url: 'https://fail.example.com/health',
      expectedStatusCodes: [200]
    });
    const healthyMonitor = await Monitor.create({
      userId,
      name: 'Healthy Host',
      url: 'https://healthy.example.com/health',
      expectedStatusCodes: [200]
    });

    const transport = createDynamicTransport((opts, req, responseCb) => {
      if (opts.hostname === 'fail.example.com') {
        queueMicrotask(() => {
          const err = new Error('connect ECONNREFUSED');
          err.code = 'ECONNREFUSED';
          req.emit('error', err);
        });
        return;
      }
      sendJsonResponse(responseCb, 200);
    });

    const scheduler = createMonitorScheduler({
      concurrency: 2,
      executeCheck: (id) =>
        executeMonitorCheck(id, {
          httpClientOptions: { lookup: publicLookup, httpsTransport: transport }
        })
    });

    const tickResult = await scheduler.runTick(new Date());
    expect(tickResult).toEqual({ skipped: false, reason: null, checkedCount: 2 });

    const [failedDoc, healthyDoc] = await Promise.all([
      Monitor.findById(failingMonitor._id),
      Monitor.findById(healthyMonitor._id)
    ]);

    expect(failedDoc.lastStatus).toBe(MONITOR_STATUSES.DOWN);
    expect(failedDoc.consecutiveFailures).toBe(1);
    expect(healthyDoc.lastStatus).toBe(MONITOR_STATUSES.UP);
    expect(healthyDoc.consecutiveFailures).toBe(0);

    const failedCheck = await CheckResult.findOne({ monitorId: failingMonitor._id });
    expect(failedCheck.status).toBe(MONITOR_STATUSES.DOWN);
    expect(failedCheck.errorCategory).toBe(CHECK_ERROR_CATEGORIES.CONNECTION_ERROR);
  });

  it('prevents concurrent scheduler ticks from executing overlapping work', async () => {
    const userId = new mongoose.Types.ObjectId();
    const monitor = await Monitor.create({
      userId,
      name: 'Overlap Monitor',
      url: 'https://overlap.example.com/health'
    });

    let releaseResponse;
    const responseGate = new Promise((resolve) => {
      releaseResponse = resolve;
    });

    const transport = createDynamicTransport((_opts, _req, responseCb) => {
      void responseGate.then(() => {
        sendJsonResponse(responseCb, 200);
      });
    });

    const scheduler = createMonitorScheduler({
      executeCheck: (id) =>
        executeMonitorCheck(id, {
          httpClientOptions: { lookup: publicLookup, httpsTransport: transport }
        })
    });

    const tick1Promise = scheduler.runTick(new Date());
    // Allow tick1 to fetch batch and start executeMonitorCheck
    await new Promise((resolve) => setTimeout(resolve, 20));

    const tick2Result = await scheduler.runTick(new Date());
    expect(tick2Result).toEqual({
      skipped: true,
      reason: 'TICK_IN_PROGRESS',
      checkedCount: 0
    });

    releaseResponse();
    const tick1Result = await tick1Promise;
    expect(tick1Result).toEqual({ skipped: false, reason: null, checkedCount: 1 });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(await CheckResult.countDocuments({ monitorId: monitor._id })).toBe(1);
  });

  it('processes all eligible monitors across bounded batches and concurrency limits without skipping', async () => {
    const userId = new mongoose.Types.ObjectId();
    const created = await Monitor.create(
      Array.from({ length: 5 }, (_, idx) => ({
        userId,
        name: `Batch Monitor ${idx + 1}`,
        url: `https://batch-${idx + 1}.example.com/health`,
        intervalMinutes: 5,
        isActive: true
      }))
    );

    let activeCalls = 0;
    let maxObservedConcurrency = 0;

    const transport = createDynamicTransport((_opts, _req, responseCb) => {
      activeCalls += 1;
      maxObservedConcurrency = Math.max(maxObservedConcurrency, activeCalls);
      queueMicrotask(() => {
        activeCalls -= 1;
        sendJsonResponse(responseCb, 200);
      });
    });

    const scheduler = createMonitorScheduler({
      batchSize: 2,
      concurrency: 2,
      executeCheck: (id) =>
        executeMonitorCheck(id, {
          httpClientOptions: { lookup: publicLookup, httpsTransport: transport }
        })
    });

    const tickResult = await scheduler.runTick(new Date());
    expect(tickResult).toEqual({ skipped: false, reason: null, checkedCount: 5 });
    expect(maxObservedConcurrency).toBeLessThanOrEqual(2);
    expect(await CheckResult.countDocuments({})).toBe(5);

    const updatedMonitors = await Monitor.find({ _id: { $in: created.map((m) => m._id) } });
    expect(updatedMonitors.every((m) => m.lastStatus === MONITOR_STATUSES.UP)).toBe(true);
  });
});
