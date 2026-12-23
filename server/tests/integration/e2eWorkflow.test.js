import { EventEmitter } from 'node:events';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { parseEnv } from '../../src/config/env.js';
import { createMonitorScheduler } from '../../src/jobs/monitor.scheduler.js';
import { CheckResult, Incident, Monitor, RefreshSession, User } from '../../src/models/index.js';
import { executeMonitorCheck } from '../../src/services/checkExecution.service.js';

function createConfig() {
  return parseEnv({
    NODE_ENV: 'test',
    PORT: '3000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/cloudpulse_e2e',
    JWT_ACCESS_SECRET: 'e2e-audit-access-secret-minimum-32-chars!',
    JWT_REFRESH_SECRET: 'e2e-audit-refresh-secret-minimum-32-chars',
    BCRYPT_ROUNDS: '4',
    CORS_ORIGIN: 'http://localhost:5173',
    AUTH_RATE_LIMIT_MAX: '50',
    AUTH_RATE_LIMIT_REFRESH_MAX: '50'
  });
}

function createControllableTransport() {
  let statusCode = 200;
  const transport = vi.fn((_options, responseCb) => {
    const req = new EventEmitter();
    req.destroy = vi.fn();
    req.write = vi.fn();
    req.end = vi.fn(() => {
      queueMicrotask(() => {
        const res = new EventEmitter();
        res.statusCode = statusCode;
        res.headers = { 'content-type': 'application/json' };
        res.resume = vi.fn();
        res.destroy = vi.fn();
        responseCb(res);
        res.emit('data', Buffer.from('{"ok":true}'));
        res.emit('end');
      });
    });
    return req;
  });

  return {
    transport,
    setStatus(nextStatus) {
      statusCode = nextStatus;
    }
  };
}

describe('End-to-End Express + MongoDB Workflow Audit', () => {
  let mongoServer;
  let app;
  const publicLookup = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]);
  const transportCtrl = createControllableTransport();

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create({
      binary: { version: process.env.MONGOMS_VERSION || '8.0.17' }
    });
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      User.syncIndexes(),
      Monitor.syncIndexes(),
      CheckResult.syncIndexes(),
      Incident.syncIndexes(),
      RefreshSession.syncIndexes()
    ]);

    app = createApp(createConfig(), {
      monitorOptions: {
        ssrfOptions: { lookup: publicLookup },
        httpClientOptions: { lookup: publicLookup, httpsTransport: transportCtrl.transport }
      }
    });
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
      Incident.deleteMany({}),
      RefreshSession.deleteMany({})
    ]);
    transportCtrl.setStatus(200);
    publicLookup.mockClear();
  });

  it('executes full user lifecycle across auth, monitor CRUD, scheduled checks, incidents, dashboard, and logout', async () => {
    const agent = request.agent(app);

    // 1. Register & Login
    const regRes = await agent.post('/api/auth/register').send({
      name: 'Audit User',
      email: 'audit@example.com',
      password: 'Password123!'
    });
    expect(regRes.status).toBe(201);

    const loginRes = await agent.post('/api/auth/login').send({
      email: 'audit@example.com',
      password: 'Password123!'
    });
    expect(loginRes.status).toBe(200);
    let accessToken = loginRes.body.data.accessToken;
    let csrfToken = loginRes.body.data.csrfToken;

    // 2. Refresh authentication (cookie + CSRF)
    const refreshRes = await agent
      .post('/api/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken);
    expect(refreshRes.status).toBe(200);
    accessToken = refreshRes.body.data.accessToken;
    csrfToken = refreshRes.body.data.csrfToken;

    // 3. Create monitor + immediate check
    const createRes = await agent
      .post('/api/monitors')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Audit API',
        url: 'https://audit.example.com/health',
        expectedStatusCodes: [200]
      });
    expect(createRes.status).toBe(201);
    const monitorId = createRes.body.data.monitor._id;
    expect(createRes.body.data.monitor.lastStatus).toBe('UP');

    // 4. View monitor status and check history
    const detailRes = await agent
      .get(`/api/monitors/${monitorId}`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(detailRes.status).toBe(200);

    const historyRes = await agent
      .get(`/api/monitors/${monitorId}/checks`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.checks).toHaveLength(1);

    // 5. Pause, resume, edit
    expect(
      (
        await agent
          .patch(`/api/monitors/${monitorId}/pause`)
          .set('Authorization', `Bearer ${accessToken}`)
      ).body.data.monitor.isActive
    ).toBe(false);
    expect(
      (
        await agent
          .patch(`/api/monitors/${monitorId}/resume`)
          .set('Authorization', `Bearer ${accessToken}`)
      ).body.data.monitor.isActive
    ).toBe(true);
    expect(
      (
        await agent
          .patch(`/api/monitors/${monitorId}`)
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ name: 'Audit API Updated' })
      ).body.data.monitor.name
    ).toBe('Audit API Updated');

    // 6 & 7. Scheduled checks -> 2 consecutive failures open an incident
    const scheduler = createMonitorScheduler({
      executeCheck: (id) =>
        executeMonitorCheck(id, {
          httpClientOptions: { lookup: publicLookup, httpsTransport: transportCtrl.transport }
        })
    });

    transportCtrl.setStatus(503);
    const baseMs = Date.now();
    await scheduler.runTick(new Date(baseMs + 6 * 60 * 1000));
    await scheduler.runTick(new Date(baseMs + 12 * 60 * 1000));

    const openIncidentsRes = await agent
      .get('/api/incidents?status=OPEN')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(openIncidentsRes.status).toBe(200);
    expect(openIncidentsRes.body.data.incidents).toHaveLength(1);
    const incidentId = openIncidentsRes.body.data.incidents[0].id;

    // 8. Recovery resolves incident
    transportCtrl.setStatus(200);
    await scheduler.runTick(new Date(baseMs + 18 * 60 * 1000));

    const resolvedDetail = await agent
      .get(`/api/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(resolvedDetail.status).toBe(200);
    expect(resolvedDetail.body.data.incident.status).toBe('RESOLVED');

    // 9. View dashboard analytics
    const dashboardRes = await agent
      .get('/api/dashboard?range=24h')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(dashboardRes.status).toBe(200);
    expect(dashboardRes.body.data.overview.monitors.total).toBe(1);
    expect(dashboardRes.body.data.overview.checks.total).toBe(4);
    expect(dashboardRes.body.data.incidentSummary.resolvedCount).toBe(1);

    // Delete monitor
    const deleteRes = await agent
      .delete(`/api/monitors/${monitorId}`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(deleteRes.status).toBe(200);

    // 10. Logout & verify refresh is rejected
    const logoutRes = await agent
      .post('/api/auth/logout')
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken);
    expect(logoutRes.status).toBe(200);

    const postLogoutRefresh = await agent
      .post('/api/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('X-Requested-With', 'XMLHttpRequest')
      .set('X-CSRF-Token', csrfToken);
    expect(postLogoutRefresh.status).toBe(401);
  });
});
