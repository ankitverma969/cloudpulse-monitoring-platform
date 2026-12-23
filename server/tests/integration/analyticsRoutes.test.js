import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { parseEnv } from '../../src/config/env.js';
import { INCIDENT_STATUSES, MONITOR_STATUSES } from '../../src/models/constants.js';
import { CheckResult, Incident, Monitor, User } from '../../src/models/index.js';

function createConfig() {
  return parseEnv({
    NODE_ENV: 'test',
    PORT: '3000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/cloudpulse_test',
    JWT_ACCESS_SECRET: 'analytics-routes-access-secret-32-chars!',
    JWT_REFRESH_SECRET: 'analytics-routes-refresh-secret-32-chars',
    BCRYPT_ROUNDS: '4',
    CORS_ORIGIN: 'http://localhost:5173',
    AUTH_RATE_LIMIT_MAX: '50'
  });
}

describe('Dashboard, Check History & Incident API Integration', () => {
  let mongoServer;
  let app;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create({
      binary: { version: process.env.MONGOMS_VERSION || '8.0.17' }
    });
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      User.syncIndexes(),
      Monitor.syncIndexes(),
      CheckResult.syncIndexes(),
      Incident.syncIndexes()
    ]);

    app = createApp(createConfig());
  }, 30000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Monitor.deleteMany({}),
      CheckResult.deleteMany({}),
      Incident.deleteMany({})
    ]);
  });

  async function registerUser(email, name = 'Test User') {
    const res = await request(app).post('/api/auth/register').send({
      name,
      email,
      password: 'Password123!'
    });
    expect(res.status).toBe(201);
    return {
      user: res.body.data.user,
      userId: res.body.data.user.id || res.body.data.user._id,
      token: res.body.data.accessToken
    };
  }

  it('rejects unauthenticated requests across all dashboard, check history, and incident routes', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    const endpoints = [
      '/api/dashboard',
      '/api/checks',
      `/api/monitors/${fakeId}/checks`,
      '/api/incidents',
      `/api/incidents/${fakeId}`
    ];

    for (const url of endpoints) {
      const res = await request(app).get(url);
      expect(res.status).toBe(401);
    }
  });

  it('returns clean empty dashboard structure for a user with no monitors or checks', async () => {
    const { token } = await registerUser('empty@example.com');

    const res = await request(app).get('/api/dashboard').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.overview.monitors).toEqual({
      total: 0,
      up: 0,
      down: 0,
      pending: 0,
      active: 0,
      paused: 0
    });
    expect(res.body.data.overview.uptimePercentage).toBeNull();
    expect(res.body.data.overview.avgResponseTimeMs).toBeNull();
    expect(res.body.data.incidentSummary).toEqual({
      openCount: 0,
      resolvedCount: 0,
      totalCount: 0,
      recentIncidents: []
    });
    expect(res.body.data.recentChecks).toEqual([]);
    expect(res.body.data.uptimeTrends.points.length).toBeGreaterThan(0);
    expect(res.body.data.responseTimeTrends.points.length).toBeGreaterThan(0);
  });

  it('returns populated dashboard data and enforces query validation and user isolation', async () => {
    const userA = await registerUser('dash-a@example.com', 'User A');
    const userB = await registerUser('dash-b@example.com', 'User B');

    const monA = await Monitor.create({
      userId: userA.userId,
      name: 'User A API',
      url: 'https://a.example.com',
      lastStatus: MONITOR_STATUSES.UP,
      isActive: true
    });
    const monB = await Monitor.create({
      userId: userB.userId,
      name: 'User B API',
      url: 'https://b.example.com',
      lastStatus: MONITOR_STATUSES.DOWN,
      isActive: true
    });

    const now = Date.now();
    await CheckResult.create([
      {
        monitorId: monA._id,
        userId: userA.userId,
        status: MONITOR_STATUSES.UP,
        statusCode: 200,
        responseTimeMs: 120,
        checkedAt: new Date(now - 30 * 60 * 1000)
      },
      {
        monitorId: monA._id,
        userId: userA.userId,
        status: MONITOR_STATUSES.DOWN,
        statusCode: 503,
        responseTimeMs: 240,
        checkedAt: new Date(now - 15 * 60 * 1000)
      },
      {
        monitorId: monB._id,
        userId: userB.userId,
        status: MONITOR_STATUSES.DOWN,
        statusCode: 500,
        responseTimeMs: 900,
        checkedAt: new Date(now - 10 * 60 * 1000)
      }
    ]);

    await Incident.create([
      {
        monitorId: monA._id,
        userId: userA.userId,
        status: INCIDENT_STATUSES.OPEN,
        startedAt: new Date(now - 10 * 60 * 1000),
        failureCount: 2
      },
      {
        monitorId: monB._id,
        userId: userB.userId,
        status: INCIDENT_STATUSES.OPEN,
        startedAt: new Date(now - 5 * 60 * 1000),
        failureCount: 3
      }
    ]);

    const res = await request(app)
      .get('/api/dashboard?range=24h&bucket=hour')
      .set('Authorization', `Bearer ${userA.token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.overview.monitors.total).toBe(1);
    expect(res.body.data.overview.checks).toEqual({ total: 2, up: 1, down: 1 });
    expect(res.body.data.overview.uptimePercentage).toBe(50);
    expect(res.body.data.overview.avgResponseTimeMs).toBe(180);
    expect(res.body.data.incidentSummary.openCount).toBe(1);
    expect(res.body.data.recentChecks).toHaveLength(2);

    // Non-owned monitorId returns 404
    const nonOwnedRes = await request(app)
      .get(`/api/dashboard?monitorId=${monB._id}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(nonOwnedRes.status).toBe(404);

    // Invalid range / date order / bucket / monitorId
    const badRange = await request(app)
      .get('/api/dashboard?range=90d')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(badRange.status).toBe(400);

    const badOrder = await request(app)
      .get('/api/dashboard?from=2026-12-23T12:00:00.000Z&to=2026-12-23T11:00:00.000Z')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(badOrder.status).toBe(400);
  });

  it('paginates, filters, and deterministically orders check history while respecting 30-day TTL and ownership', async () => {
    const userA = await registerUser('checks-a@example.com');
    const userB = await registerUser('checks-b@example.com');

    const [monA1, monA2, monB] = await Monitor.create([
      { userId: userA.userId, name: 'A1', url: 'https://a1.example.com' },
      { userId: userA.userId, name: 'A2', url: 'https://a2.example.com' },
      { userId: userB.userId, name: 'B1', url: 'https://b1.example.com' }
    ]);

    const now = Date.now();
    const sharedTimestamp = new Date(now - 2 * 60 * 1000);

    await CheckResult.create([
      {
        monitorId: monA1._id,
        userId: userA.userId,
        status: MONITOR_STATUSES.UP,
        statusCode: 200,
        responseTimeMs: 50,
        checkedAt: new Date(now - 5 * 60 * 1000)
      },
      {
        monitorId: monA1._id,
        userId: userA.userId,
        status: MONITOR_STATUSES.DOWN,
        statusCode: 503,
        responseTimeMs: 120,
        checkedAt: sharedTimestamp
      },
      {
        monitorId: monA2._id,
        userId: userA.userId,
        status: MONITOR_STATUSES.UP,
        statusCode: 200,
        responseTimeMs: 80,
        checkedAt: sharedTimestamp
      },
      // Older than 30 days -> excluded from default history
      {
        monitorId: monA1._id,
        userId: userA.userId,
        status: MONITOR_STATUSES.UP,
        statusCode: 200,
        responseTimeMs: 40,
        checkedAt: new Date(now - 35 * 24 * 60 * 60 * 1000)
      },
      // Other user check
      {
        monitorId: monB._id,
        userId: userB.userId,
        status: MONITOR_STATUSES.UP,
        statusCode: 200,
        responseTimeMs: 30,
        checkedAt: new Date(now - 60 * 1000)
      }
    ]);

    // Page 1, limit 2
    const page1 = await request(app)
      .get('/api/checks?page=1&limit=2')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.data.checks).toHaveLength(2);
    expect(page1.body.data.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
      hasNextPage: true,
      hasPrevPage: false
    });
    expect(page1.body.data.retention.retentionDays).toBe(30);

    // Page 2, limit 2
    const page2 = await request(app)
      .get('/api/checks?page=2&limit=2')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(page2.status).toBe(200);
    expect(page2.body.data.checks).toHaveLength(1);
    expect(page2.body.data.pagination.hasNextPage).toBe(false);
    expect(page2.body.data.pagination.hasPrevPage).toBe(true);

    // Monitor-specific route + status filter
    const monChecks = await request(app)
      .get(`/api/monitors/${monA1._id}/checks?status=DOWN`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(monChecks.status).toBe(200);
    expect(monChecks.body.data.checks).toHaveLength(1);
    expect(monChecks.body.data.checks[0].status).toBe(MONITOR_STATUSES.DOWN);

    // Explicit window beyond 30 days flags retention truncation
    const oldFrom = new Date(now - 40 * 24 * 60 * 60 * 1000).toISOString();
    const toIso = new Date(now).toISOString();
    const retentionRes = await request(app)
      .get(`/api/checks?from=${encodeURIComponent(oldFrom)}&to=${encodeURIComponent(toIso)}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(retentionRes.status).toBe(200);
    expect(retentionRes.body.data.retention.historyTruncatedByRetention).toBe(true);

    // Ownership & validation checks
    expect(
      (
        await request(app)
          .get(`/api/monitors/${monB._id}/checks`)
          .set('Authorization', `Bearer ${userA.token}`)
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .get('/api/checks?limit=500')
          .set('Authorization', `Bearer ${userA.token}`)
      ).status
    ).toBe(400);
    expect(
      (
        await request(app)
          .get('/api/monitors/not-an-id/checks')
          .set('Authorization', `Bearer ${userA.token}`)
      ).status
    ).toBe(400);
  });

  it('lists paginated filtered incidents and retrieves incident details with ownership enforcement', async () => {
    const userA = await registerUser('inc-a@example.com');
    const userB = await registerUser('inc-b@example.com');

    const [monA, monB] = await Monitor.create([
      { userId: userA.userId, name: 'Payments', url: 'https://pay.example.com' },
      { userId: userB.userId, name: 'Other', url: 'https://other.example.com' }
    ]);

    const now = Date.now();
    const [incResolved, incOpen, incB] = await Incident.create([
      {
        monitorId: monA._id,
        userId: userA.userId,
        status: INCIDENT_STATUSES.RESOLVED,
        startedAt: new Date(now - 60 * 60 * 1000),
        resolvedAt: new Date(now - 45 * 60 * 1000),
        failureCount: 3,
        lastFailureStatusCode: 503,
        recoveryStatusCode: 200
      },
      {
        monitorId: monA._id,
        userId: userA.userId,
        status: INCIDENT_STATUSES.OPEN,
        startedAt: new Date(now - 10 * 60 * 1000),
        failureCount: 2,
        lastFailureStatusCode: 502
      },
      {
        monitorId: monB._id,
        userId: userB.userId,
        status: INCIDENT_STATUSES.OPEN,
        startedAt: new Date(now - 5 * 60 * 1000),
        failureCount: 4
      }
    ]);

    // List all for userA (newest first)
    const listAll = await request(app)
      .get('/api/incidents?page=1&limit=10')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(listAll.status).toBe(200);
    expect(listAll.body.data.incidents).toHaveLength(2);
    expect(listAll.body.data.incidents[0].id).toBe(String(incOpen._id));
    expect(listAll.body.data.incidents[0].monitor.name).toBe('Payments');
    expect(listAll.body.data.pagination.total).toBe(2);

    // Filter by status=RESOLVED
    const listResolved = await request(app)
      .get('/api/incidents?status=RESOLVED')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(listResolved.status).toBe(200);
    expect(listResolved.body.data.incidents).toHaveLength(1);
    expect(listResolved.body.data.incidents[0].id).toBe(String(incResolved._id));
    expect(listResolved.body.data.incidents[0].durationMs).toBe(15 * 60 * 1000);

    // Detail lookup
    const detailRes = await request(app)
      .get(`/api/incidents/${incOpen._id}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.incident.id).toBe(String(incOpen._id));
    expect(detailRes.body.data.incident.monitor.name).toBe('Payments');

    // Non-owned incident detail -> 404
    const nonOwnedDetail = await request(app)
      .get(`/api/incidents/${incB._id}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(nonOwnedDetail.status).toBe(404);

    // Non-owned monitorId filter -> 404
    const nonOwnedFilter = await request(app)
      .get(`/api/incidents?monitorId=${monB._id}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(nonOwnedFilter.status).toBe(404);

    // Invalid incident ID -> 400
    const badId = await request(app)
      .get('/api/incidents/bad-object-id')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(badId.status).toBe(400);
  });
});
