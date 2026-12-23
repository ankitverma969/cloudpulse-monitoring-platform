import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { INCIDENT_STATUSES, MONITOR_STATUSES } from '../../src/models/constants.js';
import { CheckResult, Incident, Monitor } from '../../src/models/index.js';
import {
  CHECK_RESULT_RETENTION_DAYS,
  getIncidentSummary,
  getMonitorOverview,
  getResponseTimeTrends,
  getUptimeTrends,
  resolveDateWindow
} from '../../src/services/analytics.service.js';
import { ApiError } from '../../src/utils/apiError.js';

describe('analytics.service', () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create({
      binary: { version: process.env.MONGOMS_VERSION || '8.0.17' }
    });
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([Monitor.syncIndexes(), Incident.syncIndexes()]);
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

  it('handles zero monitors and zero checks safely without reporting 100% uptime', async () => {
    const userId = new mongoose.Types.ObjectId();
    const now = new Date('2026-12-23T12:00:00.000Z');

    const overview = await getMonitorOverview(userId, { range: '24h', now });
    expect(overview.monitors).toEqual({
      total: 0,
      up: 0,
      down: 0,
      pending: 0,
      active: 0,
      paused: 0
    });
    expect(overview.checks).toEqual({ total: 0, up: 0, down: 0 });
    expect(overview.uptimePercentage).toBeNull();
    expect(overview.avgResponseTimeMs).toBeNull();
    expect(overview.window.retentionDays).toBe(30);
    expect(overview.window.historyTruncatedByRetention).toBe(false);

    const incidents = await getIncidentSummary(userId, { now });
    expect(incidents).toEqual({
      openCount: 0,
      resolvedCount: 0,
      totalCount: 0,
      recentIncidents: []
    });
  });

  it('computes overview counts, uptime percentage, and response-time averages with strict user isolation', async () => {
    const userA = new mongoose.Types.ObjectId();
    const userB = new mongoose.Types.ObjectId();
    const now = new Date('2026-12-23T12:00:00.000Z');

    const [monUp, monDown, monPending, monOtherUser] = await Monitor.create([
      {
        userId: userA,
        name: 'A-UP',
        url: 'https://up.example.com',
        isActive: true,
        lastStatus: MONITOR_STATUSES.UP
      },
      {
        userId: userA,
        name: 'A-DOWN-PAUSED',
        url: 'https://down.example.com',
        isActive: false,
        lastStatus: MONITOR_STATUSES.DOWN
      },
      {
        userId: userA,
        name: 'A-PENDING',
        url: 'https://pending.example.com',
        isActive: true,
        lastStatus: null
      },
      {
        userId: userB,
        name: 'B-UP',
        url: 'https://other.example.com',
        isActive: true,
        lastStatus: MONITOR_STATUSES.UP
      }
    ]);

    // 3 checks for userA in window (2 UP, 1 DOWN => 66.67% uptime), plus 1 outside window and 1 for userB
    await CheckResult.create([
      {
        monitorId: monUp._id,
        userId: userA,
        status: MONITOR_STATUSES.UP,
        statusCode: 200,
        responseTimeMs: 100,
        checkedAt: new Date('2026-12-23T10:00:00.000Z')
      },
      {
        monitorId: monUp._id,
        userId: userA,
        status: MONITOR_STATUSES.UP,
        statusCode: 200,
        responseTimeMs: 200,
        checkedAt: new Date('2026-12-23T11:00:00.000Z')
      },
      {
        monitorId: monDown._id,
        userId: userA,
        status: MONITOR_STATUSES.DOWN,
        statusCode: 503,
        responseTimeMs: 300,
        checkedAt: new Date('2026-12-23T11:30:00.000Z')
      },
      // Excluded: outside 24h window
      {
        monitorId: monUp._id,
        userId: userA,
        status: MONITOR_STATUSES.DOWN,
        statusCode: 500,
        responseTimeMs: 999,
        checkedAt: new Date('2026-12-22T11:59:59.000Z')
      },
      // Excluded: belongs to userB
      {
        monitorId: monOtherUser._id,
        userId: userB,
        status: MONITOR_STATUSES.DOWN,
        statusCode: 500,
        responseTimeMs: 5000,
        checkedAt: new Date('2026-12-23T11:00:00.000Z')
      }
    ]);

    // Insert raw CheckResult with null responseTimeMs to verify null values are ignored in avg
    await CheckResult.collection.insertOne({
      monitorId: monPending._id,
      userId: userA,
      status: MONITOR_STATUSES.UP,
      statusCode: 200,
      responseTimeMs: null,
      checkedAt: new Date('2026-12-23T11:45:00.000Z')
    });

    const overview = await getMonitorOverview(userA, { range: '24h', now });
    expect(overview.monitors).toEqual({
      total: 3,
      up: 1,
      down: 1,
      pending: 1,
      active: 2,
      paused: 1
    });
    // 4 checks in window (3 UP, 1 DOWN => 75%), avg of [100, 200, 300] = 200 (null ignored)
    expect(overview.checks).toEqual({ total: 4, up: 3, down: 1 });
    expect(overview.uptimePercentage).toBe(75);
    expect(overview.avgResponseTimeMs).toBe(200);

    // Filtering by monitorId owned by userB yields zero results for userA
    const crossUserScoped = await getMonitorOverview(userA, {
      range: '24h',
      now,
      monitorId: monOtherUser._id
    });
    expect(crossUserScoped.monitors.total).toBe(0);
    expect(crossUserScoped.checks.total).toBe(0);
    expect(crossUserScoped.uptimePercentage).toBeNull();
  });

  it('produces UTC bucketed uptime and response-time trends with empty buckets preserved as null', async () => {
    const userId = new mongoose.Types.ObjectId();
    const otherUserId = new mongoose.Types.ObjectId();
    const monitor = await Monitor.create({
      userId,
      name: 'Trend API',
      url: 'https://trend.example.com'
    });

    const from = new Date('2026-12-23T00:00:00.000Z');
    const to = new Date('2026-12-23T04:00:00.000Z'); // 4 hourly buckets: 00, 01, 02, 03

    await CheckResult.create([
      // Bucket 00:00 (2 UP, 0 DOWN => 100%, avg 120)
      {
        monitorId: monitor._id,
        userId,
        status: MONITOR_STATUSES.UP,
        statusCode: 200,
        responseTimeMs: 100,
        checkedAt: new Date('2026-12-23T00:00:00.000Z') // inclusive start
      },
      {
        monitorId: monitor._id,
        userId,
        status: MONITOR_STATUSES.UP,
        statusCode: 200,
        responseTimeMs: 140,
        checkedAt: new Date('2026-12-23T00:45:00.000Z')
      },
      // Bucket 01:00 -> empty!
      // Bucket 02:00 (1 UP, 1 DOWN => 50%, avg 250)
      {
        monitorId: monitor._id,
        userId,
        status: MONITOR_STATUSES.UP,
        statusCode: 200,
        responseTimeMs: 200,
        checkedAt: new Date('2026-12-23T02:10:00.000Z')
      },
      {
        monitorId: monitor._id,
        userId,
        status: MONITOR_STATUSES.DOWN,
        statusCode: 502,
        responseTimeMs: 300,
        checkedAt: new Date('2026-12-23T02:50:00.000Z')
      },
      // Exclusive boundary `to` -> must NOT be included
      {
        monitorId: monitor._id,
        userId,
        status: MONITOR_STATUSES.DOWN,
        statusCode: 500,
        responseTimeMs: 999,
        checkedAt: new Date('2026-12-23T04:00:00.000Z')
      },
      // Other user in bucket 01:00 -> must NOT leak
      {
        monitorId: monitor._id,
        userId: otherUserId,
        status: MONITOR_STATUSES.DOWN,
        statusCode: 500,
        responseTimeMs: 500,
        checkedAt: new Date('2026-12-23T01:15:00.000Z')
      }
    ]);

    // Bucket 03:00 has only a null responseTimeMs UP check
    await CheckResult.collection.insertOne({
      monitorId: monitor._id,
      userId,
      status: MONITOR_STATUSES.UP,
      statusCode: 200,
      responseTimeMs: null,
      checkedAt: new Date('2026-12-23T03:20:00.000Z')
    });

    const uptime = await getUptimeTrends(userId, { from, to, bucket: 'hour' });
    expect(uptime.bucketUnit).toBe('hour');
    expect(uptime.points).toEqual([
      {
        timestamp: '2026-12-23T00:00:00.000Z',
        totalChecks: 2,
        upChecks: 2,
        downChecks: 0,
        uptimePercentage: 100
      },
      {
        timestamp: '2026-12-23T01:00:00.000Z',
        totalChecks: 0,
        upChecks: 0,
        downChecks: 0,
        uptimePercentage: null
      },
      {
        timestamp: '2026-12-23T02:00:00.000Z',
        totalChecks: 2,
        upChecks: 1,
        downChecks: 1,
        uptimePercentage: 50
      },
      {
        timestamp: '2026-12-23T03:00:00.000Z',
        totalChecks: 1,
        upChecks: 1,
        downChecks: 0,
        uptimePercentage: 100
      }
    ]);

    const responseTimes = await getResponseTimeTrends(userId, { from, to, bucket: 'hour' });
    expect(responseTimes.bucketUnit).toBe('hour');
    expect(responseTimes.points).toEqual([
      { timestamp: '2026-12-23T00:00:00.000Z', sampleCount: 2, avgResponseTimeMs: 120 },
      { timestamp: '2026-12-23T01:00:00.000Z', sampleCount: 0, avgResponseTimeMs: null },
      { timestamp: '2026-12-23T02:00:00.000Z', sampleCount: 2, avgResponseTimeMs: 250 },
      { timestamp: '2026-12-23T03:00:00.000Z', sampleCount: 0, avgResponseTimeMs: null }
    ]);
  });

  it('summarizes incidents with ownership isolation, ordering, and derived duration', async () => {
    const userA = new mongoose.Types.ObjectId();
    const userB = new mongoose.Types.ObjectId();
    const now = new Date('2026-12-23T12:00:00.000Z');

    const [monA, monB] = await Monitor.create([
      { userId: userA, name: 'Auth API', url: 'https://auth.example.com' },
      { userId: userB, name: 'Secret API', url: 'https://secret.example.com' }
    ]);

    await Incident.create([
      {
        monitorId: monA._id,
        userId: userA,
        status: INCIDENT_STATUSES.RESOLVED,
        startedAt: new Date('2026-12-23T09:00:00.000Z'),
        resolvedAt: new Date('2026-12-23T09:15:00.000Z'),
        failureCount: 3,
        lastFailureStatusCode: 503,
        recoveryStatusCode: 200
      },
      {
        monitorId: monA._id,
        userId: userA,
        status: INCIDENT_STATUSES.OPEN,
        startedAt: new Date('2026-12-23T11:30:00.000Z'),
        resolvedAt: null,
        failureCount: 2,
        lastFailureStatusCode: 502
      },
      {
        monitorId: monB._id,
        userId: userB,
        status: INCIDENT_STATUSES.OPEN,
        startedAt: new Date('2026-12-23T11:45:00.000Z'),
        resolvedAt: null,
        failureCount: 4
      }
    ]);

    const summary = await getIncidentSummary(userA, { limit: 10, now });
    expect(summary.openCount).toBe(1);
    expect(summary.resolvedCount).toBe(1);
    expect(summary.totalCount).toBe(2);
    expect(summary.recentIncidents).toHaveLength(2);

    // Ordered newest first
    expect(summary.recentIncidents[0].status).toBe(INCIDENT_STATUSES.OPEN);
    expect(summary.recentIncidents[0].durationMs).toBe(30 * 60 * 1000);
    expect(summary.recentIncidents[0].monitor.name).toBe('Auth API');

    expect(summary.recentIncidents[1].status).toBe(INCIDENT_STATUSES.RESOLVED);
    expect(summary.recentIncidents[1].durationMs).toBe(15 * 60 * 1000);
  });

  it('validates date ranges, retention boundaries, and invalid ObjectIds', async () => {
    const now = new Date('2026-12-23T12:00:00.000Z');
    const withinRetention = resolveDateWindow({ range: '30d', now });
    expect(withinRetention.retentionDays).toBe(CHECK_RESULT_RETENTION_DAYS);
    expect(withinRetention.historyTruncatedByRetention).toBe(false);

    const beyondRetention = resolveDateWindow({
      from: new Date('2026-11-01T00:00:00.000Z'),
      to: now,
      now
    });
    expect(beyondRetention.historyTruncatedByRetention).toBe(true);

    expect(() =>
      resolveDateWindow({
        from: '2026-12-23T12:00:00.000Z',
        to: '2026-12-23T11:00:00.000Z'
      })
    ).toThrow(ApiError);
    expect(() => resolveDateWindow({ range: '90d', now })).toThrow(ApiError);
    await expect(getMonitorOverview('not-an-object-id')).rejects.toThrow(ApiError);
    await expect(
      getUptimeTrends(new mongoose.Types.ObjectId(), { monitorId: 'bad-id' })
    ).rejects.toThrow(ApiError);
  });
});
