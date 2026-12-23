import { EventEmitter } from 'node:events';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHECK_ERROR_CATEGORIES, MONITOR_STATUSES } from '../../src/models/constants.js';
import { CheckResult, Incident, Monitor } from '../../src/models/index.js';
import { runImmediateCheck } from '../../src/services/immediateCheck.service.js';

function createDelayedTransport(delayMs, statusCode = 200) {
  return vi.fn((_options, responseCb) => {
    const req = new EventEmitter();
    req.destroy = vi.fn();
    req.write = vi.fn();
    req.end = vi.fn(() => {
      setTimeout(() => {
        const res = new EventEmitter();
        res.statusCode = statusCode;
        res.headers = {};
        res.resume = vi.fn();
        res.destroy = vi.fn();
        responseCb(res);
        res.emit('data', Buffer.from('ok'));
        res.emit('end');
      }, delayMs);
    });
    return req;
  });
}

describe('immediateCheck.service', () => {
  let mongoServer;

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
  });

  it('prevents duplicate concurrent immediate checks for the same monitor', async () => {
    const monitor = await Monitor.create({
      userId: new mongoose.Types.ObjectId(),
      name: 'Concurrent Check Target',
      url: 'https://api.example.com/health'
    });

    const lookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]);
    const httpsTransport = createDelayedTransport(35, 200);

    const [firstResult, secondResult] = await Promise.all([
      runImmediateCheck(monitor, { httpClientOptions: { lookup, httpsTransport } }),
      runImmediateCheck(monitor, { httpClientOptions: { lookup, httpsTransport } })
    ]);

    expect(firstResult).not.toBeNull();
    expect(secondResult).toBeNull();
    expect(httpsTransport).toHaveBeenCalledTimes(1);

    const checks = await CheckResult.find({ monitorId: monitor._id });
    expect(checks).toHaveLength(1);
    expect(checks[0].status).toBe(MONITOR_STATUSES.UP);
  });

  it('maps status code mismatches to DOWN without creating incidents', async () => {
    const monitor = await Monitor.create({
      userId: new mongoose.Types.ObjectId(),
      name: 'Mismatch Target',
      url: 'https://api.example.com/health',
      expectedStatusCodes: [200]
    });

    const lookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]);
    const httpsTransport = createDelayedTransport(5, 503);

    const result = await runImmediateCheck(monitor, {
      httpClientOptions: { lookup, httpsTransport }
    });

    expect(result.checkResult.status).toBe(MONITOR_STATUSES.DOWN);
    expect(result.checkResult.statusCode).toBe(503);
    expect(result.checkResult.errorCategory).toBe(CHECK_ERROR_CATEGORIES.HTTP_STATUS_MISMATCH);
    expect(result.monitor.lastStatus).toBe(MONITOR_STATUSES.DOWN);
    expect(result.monitor.consecutiveFailures).toBe(1);
    expect(await Incident.countDocuments({ monitorId: monitor._id })).toBe(0);
  });
});
