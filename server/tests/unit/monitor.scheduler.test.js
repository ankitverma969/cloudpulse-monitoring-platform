import { EventEmitter } from 'node:events';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMonitorScheduler, isMonitorDue } from '../../src/jobs/monitor.scheduler.js';
import { CheckResult, Monitor } from '../../src/models/index.js';
import { createServerLifecycle } from '../../src/server.js';
import { executeMonitorCheck } from '../../src/services/checkExecution.service.js';

function createMockCron() {
  const scheduled = [];
  return {
    scheduled,
    schedule: vi.fn((expression, callback, options) => {
      const task = {
        expression,
        options,
        callback,
        stop: vi.fn(),
        destroy: vi.fn(),
        unref: vi.fn()
      };
      scheduled.push(task);
      return task;
    })
  };
}

function createOkTransport() {
  return vi.fn((_options, responseCb) => {
    const req = new EventEmitter();
    req.destroy = vi.fn();
    req.write = vi.fn();
    req.end = vi.fn(() => {
      queueMicrotask(() => {
        const res = new EventEmitter();
        res.statusCode = 200;
        res.headers = {};
        res.resume = vi.fn();
        res.destroy = vi.fn();
        responseCb(res);
        res.emit('data', Buffer.from('ok'));
        res.emit('end');
      });
    });
    return req;
  });
}

describe('monitor.scheduler', () => {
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
    await Promise.all([Monitor.deleteMany({}), CheckResult.deleteMany({})]);
    publicLookup.mockClear();
  });

  it('starts idempotently and stops cron tasks cleanly', async () => {
    const mockCron = createMockCron();
    const scheduler = createMonitorScheduler({ cron: mockCron });

    expect(scheduler.start()).toBe(true);
    expect(scheduler.start()).toBe(false);
    expect(mockCron.schedule).toHaveBeenCalledTimes(1);
    expect(scheduler.getStatus().isRunning).toBe(true);

    const stopResult = await scheduler.stop();
    expect(stopResult).toEqual({ stopped: true, remainingInFlight: 0 });
    expect(mockCron.scheduled[0].stop).toHaveBeenCalledTimes(1);
    expect(mockCron.scheduled[0].destroy).toHaveBeenCalledTimes(1);
    expect(scheduler.getStatus().isRunning).toBe(false);
  });

  it('evaluates monitor intervalMinutes eligibility accurately', () => {
    const now = new Date('2026-12-23T12:05:00.000Z');

    expect(isMonitorDue({ isActive: false, intervalMinutes: 1, lastCheckAt: null }, now)).toBe(
      false
    );
    expect(isMonitorDue({ isActive: true, intervalMinutes: 5, lastCheckAt: null }, now)).toBe(true);
    expect(
      isMonitorDue(
        { isActive: true, intervalMinutes: 5, lastCheckAt: new Date('2026-12-23T12:01:00.000Z') },
        now
      )
    ).toBe(false);
    expect(
      isMonitorDue(
        { isActive: true, intervalMinutes: 5, lastCheckAt: new Date('2026-12-23T12:00:00.500Z') },
        now
      )
    ).toBe(true);
    expect(
      isMonitorDue(
        { isActive: true, intervalMinutes: 60, lastCheckAt: new Date('2026-12-23T11:30:00.000Z') },
        now
      )
    ).toBe(false);
  });

  it('discovers only active due monitors in bounded batches and executes via executeMonitorCheck', async () => {
    const userId = new mongoose.Types.ObjectId();
    const now = new Date('2026-12-23T12:10:00.000Z');

    const dueMonitors = await Monitor.create([
      {
        userId,
        name: 'Due 1',
        url: 'https://a.example.com',
        intervalMinutes: 5,
        lastCheckAt: null
      },
      {
        userId,
        name: 'Due 2',
        url: 'https://b.example.com',
        intervalMinutes: 5,
        lastCheckAt: null
      },
      {
        userId,
        name: 'Due 3',
        url: 'https://c.example.com',
        intervalMinutes: 5,
        lastCheckAt: new Date('2026-12-23T12:04:00.000Z')
      },
      {
        userId,
        name: 'Not Due',
        url: 'https://d.example.com',
        intervalMinutes: 15,
        lastCheckAt: new Date('2026-12-23T12:05:00.000Z')
      },
      {
        userId,
        name: 'Paused',
        url: 'https://e.example.com',
        isActive: false,
        intervalMinutes: 1,
        lastCheckAt: null
      }
    ]);

    const transport = createOkTransport();
    const executeSpy = vi.fn((id) =>
      executeMonitorCheck(id, {
        httpClientOptions: { lookup: publicLookup, httpsTransport: transport }
      })
    );

    const scheduler = createMonitorScheduler({
      batchSize: 2,
      concurrency: 2,
      executeCheck: executeSpy
    });

    const tickResult = await scheduler.runTick(now);
    expect(tickResult).toEqual({ skipped: false, reason: null, checkedCount: 3 });
    expect(executeSpy).toHaveBeenCalledTimes(3);

    const checkedIds = executeSpy.mock.calls.map(([id]) => String(id)).sort();
    const expectedIds = dueMonitors
      .slice(0, 3)
      .map((m) => String(m._id))
      .sort();
    expect(checkedIds).toEqual(expectedIds);
    expect(await CheckResult.countDocuments({})).toBe(3);
  });

  it('prevents scheduler tick overlap and per-monitor overlap', async () => {
    let releaseFirst;
    const gate = new Promise((resolve) => {
      releaseFirst = resolve;
    });

    const executeCheck = vi.fn(async () => {
      await gate;
    });

    const scheduler = createMonitorScheduler({
      fetchMonitorBatch: vi.fn(async () => [
        { _id: 'mon-1', isActive: true, intervalMinutes: 1, lastCheckAt: null }
      ]),
      executeCheck
    });

    const firstTickPromise = scheduler.runTick();
    // Yield microtask so first tick enters executeCheck
    await Promise.resolve();

    const overlappingTick = await scheduler.runTick();
    expect(overlappingTick).toEqual({
      skipped: true,
      reason: 'TICK_IN_PROGRESS',
      checkedCount: 0
    });

    releaseFirst();
    await firstTickPromise;
    expect(executeCheck).toHaveBeenCalledTimes(1);

    // Also verify per-monitor lock inside executeMonitorCheck prevents concurrent overlap
    const monitor = await Monitor.create({
      userId: new mongoose.Types.ObjectId(),
      name: 'Per-Monitor Lock',
      url: 'https://lock.example.com'
    });
    const slowTransport = vi.fn((_options, responseCb) => {
      const req = new EventEmitter();
      req.destroy = vi.fn();
      req.write = vi.fn();
      req.end = vi.fn(() => {
        setTimeout(() => {
          const res = new EventEmitter();
          res.statusCode = 200;
          res.headers = {};
          res.resume = vi.fn();
          res.destroy = vi.fn();
          responseCb(res);
          res.emit('data', Buffer.from('ok'));
          res.emit('end');
        }, 30);
      });
      return req;
    });

    const [r1, r2] = await Promise.all([
      executeMonitorCheck(monitor._id, {
        httpClientOptions: { lookup: publicLookup, httpsTransport: slowTransport }
      }),
      executeMonitorCheck(monitor._id, {
        httpClientOptions: { lookup: publicLookup, httpsTransport: slowTransport }
      })
    ]);
    expect(r1.executed).toBe(true);
    expect(r2).toMatchObject({ executed: false, skipped: true, reason: 'IN_FLIGHT' });
  });

  it('isolates monitor failures and handles database query errors safely', async () => {
    const executeCheck = vi
      .fn()
      .mockRejectedValueOnce(new Error('Unexpected check crash'))
      .mockResolvedValueOnce({ executed: true })
      .mockResolvedValueOnce({ executed: true });

    const scheduler = createMonitorScheduler({
      concurrency: 1,
      fetchMonitorBatch: vi.fn(async () => [
        { _id: 'm1', isActive: true, intervalMinutes: 1, lastCheckAt: null },
        { _id: 'm2', isActive: true, intervalMinutes: 1, lastCheckAt: null },
        { _id: 'm3', isActive: true, intervalMinutes: 1, lastCheckAt: null }
      ]),
      executeCheck
    });

    const res = await scheduler.runTick();
    expect(res).toEqual({ skipped: false, reason: null, checkedCount: 3 });
    expect(executeCheck).toHaveBeenCalledTimes(3);

    // Database query error is caught safely and releases isTickRunning
    const failingScheduler = createMonitorScheduler({
      fetchMonitorBatch: vi.fn().mockRejectedValueOnce(new Error('Mongo connection lost'))
    });

    const errRes = await failingScheduler.runTick();
    expect(errRes).toEqual({ skipped: false, reason: 'ERROR', checkedCount: 0 });
    expect(failingScheduler.getStatus().isTickRunning).toBe(false);
  });

  it('skips monitors paused or deleted between discovery and execution', async () => {
    const userId = new mongoose.Types.ObjectId();
    const paused = await Monitor.create({
      userId,
      name: 'Paused Between Steps',
      url: 'https://paused.example.com',
      isActive: true
    });
    const deletedId = new mongoose.Types.ObjectId();
    const transport = createOkTransport();

    const scheduler = createMonitorScheduler({
      fetchMonitorBatch: vi.fn(async () => [
        { _id: paused._id, isActive: true, intervalMinutes: 1, lastCheckAt: null },
        { _id: deletedId, isActive: true, intervalMinutes: 1, lastCheckAt: null }
      ]),
      executeCheck: async (id) => {
        await Monitor.updateOne({ _id: paused._id }, { $set: { isActive: false } });
        return executeMonitorCheck(id, {
          httpClientOptions: { lookup: publicLookup, httpsTransport: transport }
        });
      }
    });

    await scheduler.runTick();
    expect(transport).not.toHaveBeenCalled();
    expect(await CheckResult.countDocuments({})).toBe(0);
  });

  it('waits for in-flight checks on stop() and integrates cleanly with server lifecycle shutdown', async () => {
    let checkFinished = false;
    let releaseCheck;
    const checkGate = new Promise((resolve) => {
      releaseCheck = resolve;
    });

    const mockCron = createMockCron();
    const scheduler = createMonitorScheduler({
      cron: mockCron,
      fetchMonitorBatch: vi.fn(async () => [
        { _id: 'm-inflight', isActive: true, intervalMinutes: 1, lastCheckAt: null }
      ]),
      executeCheck: async () => {
        await checkGate;
        checkFinished = true;
      }
    });

    scheduler.start();
    const tickPromise = scheduler.runTick();
    await Promise.resolve();

    const stopPromise = scheduler.stop({ waitForInFlight: true, timeoutMs: 2000 });
    expect(checkFinished).toBe(false);

    releaseCheck();
    const stopResult = await stopPromise;
    await tickPromise;

    expect(checkFinished).toBe(true);
    expect(stopResult).toEqual({ stopped: true, remainingInFlight: 0 });

    // Verify server.js lifecycle ordering: connect -> listen -> scheduler.start -> close -> scheduler.stop -> disconnect -> exit
    const events = [];
    const fakeServer = {
      close: vi.fn((cb) => {
        events.push('http.close');
        cb();
      })
    };
    const fakeApp = {
      listen: vi.fn((_port, cb) => {
        events.push('http.listen');
        cb();
        return fakeServer;
      })
    };

    const lifecycle = createServerLifecycle({
      config: { port: 3000, nodeEnv: 'test', mongodbUri: 'mongodb://127.0.0.1:27017/test' },
      connectDb: vi.fn(async () => {
        events.push('db.connect');
      }),
      disconnectDb: vi.fn(async () => {
        events.push('db.disconnect');
      }),
      appFactory: vi.fn(() => fakeApp),
      scheduler: {
        start: vi.fn(() => events.push('scheduler.start')),
        stop: vi.fn(async () => events.push('scheduler.stop'))
      },
      exit: vi.fn((code) => events.push(`exit:${code}`)),
      shutdownTimeoutMs: 1000
    });

    await lifecycle.start();
    await lifecycle.shutdown('SIGTERM', 0);

    expect(events).toEqual([
      'db.connect',
      'http.listen',
      'scheduler.start',
      'http.close',
      'scheduler.stop',
      'db.disconnect',
      'exit:0'
    ]);
  });
});
