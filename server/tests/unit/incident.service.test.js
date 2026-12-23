import { EventEmitter } from 'node:events';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { INCIDENT_STATUSES, MONITOR_STATUSES } from '../../src/models/constants.js';
import { CheckResult, Incident, Monitor } from '../../src/models/index.js';
import { executeMonitorCheck } from '../../src/services/checkExecution.service.js';
import {
  getIncidentDurationMs,
  openOrUpdateIncident,
  processCheckIncident,
  resolveOpenIncident
} from '../../src/services/incident.service.js';

function createStatusTransport(statusCode) {
  return vi.fn((_options, responseCb) => {
    const req = new EventEmitter();
    req.destroy = vi.fn();
    req.write = vi.fn();
    req.end = vi.fn(() => {
      queueMicrotask(() => {
        const res = new EventEmitter();
        res.statusCode = statusCode;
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

describe('incident.service', () => {
  let mongoServer;
  const publicLookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]);

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create({
      binary: { version: process.env.MONGOMS_VERSION || '8.0.17' }
    });
    await mongoose.connect(mongoServer.getUri());
    await Incident.syncIndexes();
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
      name: 'Checkout API',
      url: 'https://checkout.example.com/health',
      expectedStatusCodes: [200],
      ...overrides
    });
  }

  it('follows full incident lifecycle: 1st fail none, 2nd fail OPEN, 3rd+ fail no duplicate, recovery RESOLVED, new outage new OPEN', async () => {
    const monitor = await createMonitorDoc();
    const downTransport = createStatusTransport(502);
    const upTransport = createStatusTransport(200);

    // 1st failure -> no incident
    const fail1 = await executeMonitorCheck(monitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: downTransport }
    });
    expect(fail1.monitor.consecutiveFailures).toBe(1);
    expect(fail1.incidentAction).toBe('NONE');
    expect(await Incident.countDocuments({ monitorId: monitor._id })).toBe(0);

    // 2nd consecutive failure -> 1 OPEN incident
    const fail2 = await executeMonitorCheck(monitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: downTransport }
    });
    expect(fail2.monitor.consecutiveFailures).toBe(2);
    expect(fail2.incidentAction).toBe('OPENED');
    expect(fail2.incident.status).toBe(INCIDENT_STATUSES.OPEN);
    expect(fail2.incident.failureCount).toBe(2);
    expect(fail2.incident.lastFailureStatusCode).toBe(502);
    expect(String(fail2.incident.userId)).toBe(String(monitor.userId));
    expect(String(fail2.incident.monitorId)).toBe(String(monitor._id));

    const initialStartedAt = fail2.incident.startedAt;

    // 3rd and 4th consecutive failures -> same OPEN incident updated, no duplicates
    const fail3 = await executeMonitorCheck(monitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: downTransport }
    });
    const fail4 = await executeMonitorCheck(monitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: downTransport }
    });
    expect(fail3.incidentAction).toBe('UPDATED');
    expect(fail4.incidentAction).toBe('UPDATED');
    expect(fail4.incident.failureCount).toBe(4);
    expect(fail4.incident.startedAt).toEqual(initialStartedAt);
    expect(await Incident.countDocuments({ monitorId: monitor._id })).toBe(1);

    // Recovery -> resolves existing OPEN incident
    const rec1 = await executeMonitorCheck(monitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: upTransport }
    });
    expect(rec1.incidentAction).toBe('RESOLVED');
    expect(rec1.incident.status).toBe(INCIDENT_STATUSES.RESOLVED);
    expect(rec1.incident.resolvedAt).toBeInstanceOf(Date);
    expect(rec1.incident.resolvedAt.getTime()).toBeGreaterThanOrEqual(initialStartedAt.getTime());
    expect(rec1.incident.recoveryStatusCode).toBe(200);
    expect(getIncidentDurationMs(rec1.incident)).toBeGreaterThanOrEqual(0);

    // Repeated UP checks -> no duplicate resolution or incident creation
    const rec2 = await executeMonitorCheck(monitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: upTransport }
    });
    expect(rec2.incidentAction).toBe('NONE');
    expect(rec2.incident).toBeNull();
    expect(await Incident.countDocuments({ monitorId: monitor._id })).toBe(1);

    // New outage after recovery -> 2 more failures create a second incident
    await executeMonitorCheck(monitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: downTransport }
    });
    const newOutage = await executeMonitorCheck(monitor._id, {
      httpClientOptions: { lookup: publicLookup, httpsTransport: downTransport }
    });
    expect(newOutage.incidentAction).toBe('OPENED');
    expect(await Incident.countDocuments({ monitorId: monitor._id })).toBe(2);
    expect(
      await Incident.countDocuments({ monitorId: monitor._id, status: INCIDENT_STATUSES.OPEN })
    ).toBe(1);
    expect(
      await Incident.countDocuments({ monitorId: monitor._id, status: INCIDENT_STATUSES.RESOLVED })
    ).toBe(1);
  });

  it('guarantees at most one OPEN incident under concurrent failure processing', async () => {
    const monitor = await createMonitorDoc({ consecutiveFailures: 2 });
    const checkResult = {
      status: MONITOR_STATUSES.DOWN,
      statusCode: 500,
      errorMessage: 'Internal Server Error',
      checkedAt: new Date()
    };

    const results = await Promise.all([
      openOrUpdateIncident({ monitor, checkResult }),
      openOrUpdateIncident({ monitor, checkResult }),
      openOrUpdateIncident({ monitor, checkResult })
    ]);

    const openIncidents = await Incident.find({
      monitorId: monitor._id,
      status: INCIDENT_STATUSES.OPEN
    });
    expect(openIncidents).toHaveLength(1);
    expect(String(openIncidents[0].userId)).toBe(String(monitor.userId));
    expect(results.every((r) => r.incident && r.incident.status === INCIDENT_STATUSES.OPEN)).toBe(
      true
    );
  });

  it('does not create an incident on UP check when no OPEN incident exists', async () => {
    const monitor = await createMonitorDoc();
    const res = await processCheckIncident({
      monitor,
      checkResult: {
        status: MONITOR_STATUSES.UP,
        statusCode: 200,
        checkedAt: new Date()
      }
    });

    expect(res).toEqual({ action: 'NONE', incident: null });
    expect(await Incident.countDocuments({ monitorId: monitor._id })).toBe(0);
  });

  it('propagates unexpected database errors on open and resolve', async () => {
    const monitor = await createMonitorDoc({ consecutiveFailures: 2 });
    const downCheck = {
      status: MONITOR_STATUSES.DOWN,
      statusCode: 500,
      errorMessage: 'HTTP 500',
      checkedAt: new Date()
    };

    const spy = vi
      .spyOn(Incident, 'findOneAndUpdate')
      .mockRejectedValueOnce(new Error('Mongo write timeout'));

    await expect(openOrUpdateIncident({ monitor, checkResult: downCheck })).rejects.toThrow(
      'Mongo write timeout'
    );

    spy.mockRejectedValueOnce(new Error('Mongo resolve error'));
    await expect(
      resolveOpenIncident({
        monitor,
        checkResult: { status: MONITOR_STATUSES.UP, statusCode: 200, checkedAt: new Date() }
      })
    ).rejects.toThrow('Mongo resolve error');

    spy.mockRestore();
  });
});
