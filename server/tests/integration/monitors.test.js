import { EventEmitter } from 'node:events';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { parseEnv } from '../../src/config/env.js';
import { CHECK_ERROR_CATEGORIES, MONITOR_STATUSES } from '../../src/models/constants.js';
import { CheckResult, Incident, Monitor, User } from '../../src/models/index.js';

function createConfig() {
  return parseEnv({
    NODE_ENV: 'test',
    PORT: '3000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/cloudpulse_test',
    JWT_ACCESS_SECRET: 'monitor-test-access-secret-32-chars!!',
    JWT_REFRESH_SECRET: 'monitor-test-refresh-secret-32-chars!',
    BCRYPT_ROUNDS: '4',
    CORS_ORIGIN: 'http://localhost:5173',
    AUTH_RATE_LIMIT_MAX: '50'
  });
}

function createTransportController() {
  const mode = { type: 'status', statusCode: 200 };

  const transport = vi.fn((_options, responseCb) => {
    const req = new EventEmitter();
    req.destroy = vi.fn((err) => {
      if (err) {
        queueMicrotask(() => req.emit('error', err));
      }
    });
    req.write = vi.fn();
    req.end = vi.fn(() => {
      if (mode.type === 'timeout') {
        return;
      }
      if (mode.type === 'error') {
        queueMicrotask(() => {
          const err = new Error('connect ECONNREFUSED');
          err.code = 'ECONNREFUSED';
          req.emit('error', err);
        });
        return;
      }

      queueMicrotask(() => {
        const res = new EventEmitter();
        res.statusCode = mode.statusCode;
        res.headers = { 'content-type': 'application/json' };
        res.resume = vi.fn();
        res.destroy = vi.fn();
        responseCb(res);
        res.emit('data', Buffer.from('{"status":"ok"}'));
        res.emit('end');
      });
    });
    return req;
  });

  return {
    transport,
    setStatus(statusCode) {
      mode.type = 'status';
      mode.statusCode = statusCode;
    },
    setTimeoutMode() {
      mode.type = 'timeout';
    },
    setConnectionError() {
      mode.type = 'error';
    }
  };
}

describe('Monitor CRUD & Immediate Check Integration', () => {
  let mongoServer;
  const config = createConfig();
  const transportCtrl = createTransportController();
  const lookup = vi.fn(async (hostname) => {
    if (hostname === 'mixed.example.com') {
      return [
        { address: '93.184.216.34', family: 4 },
        { address: '10.0.0.5', family: 4 }
      ];
    }
    return [{ address: '93.184.216.34', family: 4 }];
  });

  const app = createApp(config, {
    monitorOptions: {
      ssrfOptions: { lookup },
      httpClientOptions: {
        lookup,
        httpTransport: transportCtrl.transport,
        httpsTransport: transportCtrl.transport
      }
    }
  });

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
    transportCtrl.setStatus(200);
    lookup.mockClear();
    transportCtrl.transport.mockClear();
  });

  async function registerAndGetAuth(email, name = 'Monitor Owner') {
    const res = await request(app).post('/api/auth/register').send({
      name,
      email,
      password: 'Password123'
    });
    return {
      user: res.body.data.user,
      token: res.body.data.accessToken
    };
  }

  describe('Authentication & validation guards', () => {
    it('rejects unauthenticated requests across all monitor endpoints', async () => {
      const validId = new mongoose.Types.ObjectId().toString();
      const responses = await Promise.all([
        request(app).post('/api/monitors').send({ name: 'API', url: 'https://example.com' }),
        request(app).get('/api/monitors'),
        request(app).get(`/api/monitors/${validId}`),
        request(app).patch(`/api/monitors/${validId}`).send({ name: 'Updated' }),
        request(app).patch(`/api/monitors/${validId}/pause`),
        request(app).patch(`/api/monitors/${validId}/resume`),
        request(app).delete(`/api/monitors/${validId}`)
      ]);

      for (const res of responses) {
        expect(res.status).toBe(401);
      }
    });

    it('rejects invalid ObjectIds, invalid URLs, SSRF targets, and unsafe headers', async () => {
      const { token } = await registerAndGetAuth('owner@example.com');

      const badIdRes = await request(app)
        .get('/api/monitors/not-a-valid-object-id')
        .set('Authorization', `Bearer ${token}`);
      expect(badIdRes.status).toBe(400);
      expect(badIdRes.body.error.code).toBe('VALIDATION_ERROR');

      for (const badUrl of [
        'not-a-url',
        'ftp://example.com/health',
        'http://127.0.0.1/admin',
        'http://169.254.169.254/latest/meta-data',
        'http://localhost:3000/health',
        'https://mixed.example.com/internal'
      ]) {
        const res = await request(app)
          .post('/api/monitors')
          .set('Authorization', `Bearer ${token}`)
          .send({ name: 'Bad Target', url: badUrl });
        expect(res.status).toBe(400);
      }

      for (const unsafeHeaders of [
        { Authorization: 'Bearer leaked' },
        { Cookie: 'sid=123' },
        { Host: 'internal.local' },
        { 'X-Forwarded-For': '127.0.0.1' }
      ]) {
        const res = await request(app)
          .post('/api/monitors')
          .set('Authorization', `Bearer ${token}`)
          .send({
            name: 'Unsafe Headers',
            url: 'https://api.example.com/health',
            headers: unsafeHeaders
          });
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }

      expect(await Monitor.countDocuments({})).toBe(0);
    });
  });

  describe('Creation & immediate SSRF-safe health checks', () => {
    it('creates a monitor, ignores spoofed userId, runs an immediate UP check, and persists CheckResult', async () => {
      const { user, token } = await registerAndGetAuth('creator@example.com');
      const spoofedUserId = new mongoose.Types.ObjectId().toString();

      const res = await request(app)
        .post('/api/monitors')
        .set('Authorization', `Bearer ${token}`)
        .send({
          userId: spoofedUserId,
          name: 'Primary API',
          url: 'https://api.example.com/health',
          headers: { 'X-Monitor-Check': 'cloudpulse' }
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.monitor.userId).toBe(user._id);
      expect(res.body.data.monitor.userId).not.toBe(spoofedUserId);
      expect(res.body.data.monitor.lastStatus).toBe(MONITOR_STATUSES.UP);
      expect(res.body.data.monitor.lastStatusCode).toBe(200);
      expect(res.body.data.monitor.consecutiveFailures).toBe(0);
      expect(res.body.data.immediateCheck.status).toBe(MONITOR_STATUSES.UP);

      expect(lookup).toHaveBeenCalled();
      expect(transportCtrl.transport).toHaveBeenCalledTimes(1);

      const savedChecks = await CheckResult.find({ monitorId: res.body.data.monitor._id });
      expect(savedChecks).toHaveLength(1);
      expect(savedChecks[0].status).toBe(MONITOR_STATUSES.UP);
    });

    it('handles failed immediate check (connection error & status mismatch) without unhandled errors', async () => {
      const { token } = await registerAndGetAuth('failcheck@example.com');

      transportCtrl.setConnectionError();
      const connFailRes = await request(app)
        .post('/api/monitors')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Down Service', url: 'https://down.example.com/health' });

      expect(connFailRes.status).toBe(201);
      expect(connFailRes.body.data.monitor.lastStatus).toBe(MONITOR_STATUSES.DOWN);
      expect(connFailRes.body.data.monitor.lastStatusCode).toBeNull();
      expect(connFailRes.body.data.monitor.consecutiveFailures).toBe(1);
      expect(connFailRes.body.data.immediateCheck.errorCategory).toBe(
        CHECK_ERROR_CATEGORIES.CONNECTION_ERROR
      );

      transportCtrl.setStatus(500);
      const mismatchRes = await request(app)
        .post('/api/monitors')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Mismatch Service',
          url: 'https://mismatch.example.com/health',
          expectedStatusCodes: [200, 204]
        });

      expect(mismatchRes.status).toBe(201);
      expect(mismatchRes.body.data.monitor.lastStatus).toBe(MONITOR_STATUSES.DOWN);
      expect(mismatchRes.body.data.monitor.lastStatusCode).toBe(500);
      expect(mismatchRes.body.data.immediateCheck.errorCategory).toBe(
        CHECK_ERROR_CATEGORIES.HTTP_STATUS_MISMATCH
      );
      expect(await Incident.countDocuments({})).toBe(0);
    });

    it('handles immediate check timeout safely and maps TIMEOUT category', async () => {
      const { token } = await registerAndGetAuth('timeout@example.com');
      transportCtrl.setTimeoutMode();

      const res = await request(app)
        .post('/api/monitors')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Slow Service',
          url: 'https://slow.example.com/health',
          timeoutMs: 1000
        });

      expect(res.status).toBe(201);
      expect(res.body.data.monitor.lastStatus).toBe(MONITOR_STATUSES.DOWN);
      expect(res.body.data.immediateCheck.errorCategory).toBe(CHECK_ERROR_CATEGORIES.TIMEOUT);
    }, 10000);
  });

  describe('Pagination, ownership isolation, partial updates, pause/resume, and deletion', () => {
    it('paginates and filters monitors strictly for the authenticated user', async () => {
      const ownerA = await registerAndGetAuth('a@example.com', 'User A');
      const ownerB = await registerAndGetAuth('b@example.com', 'User B');

      for (const name of ['Alpha', 'Beta', 'Gamma']) {
        await request(app)
          .post('/api/monitors')
          .set('Authorization', `Bearer ${ownerA.token}`)
          .send({ name, url: `https://api.example.com/${name.toLowerCase()}` });
      }
      await request(app)
        .post('/api/monitors')
        .set('Authorization', `Bearer ${ownerB.token}`)
        .send({ name: 'Other User API', url: 'https://other.example.com/health' });

      const page1 = await request(app)
        .get('/api/monitors?page=1&limit=2&sortBy=name&sortOrder=asc')
        .set('Authorization', `Bearer ${ownerA.token}`);

      expect(page1.status).toBe(200);
      expect(page1.body.data.monitors).toHaveLength(2);
      expect(page1.body.data.monitors.map((m) => m.name)).toEqual(['Alpha', 'Beta']);
      expect(page1.body.data.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
        hasNextPage: true,
        hasPrevPage: false
      });

      const page2 = await request(app)
        .get('/api/monitors?page=2&limit=2&sortBy=name&sortOrder=asc')
        .set('Authorization', `Bearer ${ownerA.token}`);
      expect(page2.body.data.monitors.map((m) => m.name)).toEqual(['Gamma']);
      expect(page2.body.data.pagination.hasNextPage).toBe(false);
      expect(page2.body.data.pagination.hasPrevPage).toBe(true);
    });

    it('enforces ownership isolation (404) on get, update, pause, resume, and delete', async () => {
      const ownerA = await registerAndGetAuth('ownera@example.com', 'Owner A');
      const ownerB = await registerAndGetAuth('ownerb@example.com', 'Owner B');

      const createRes = await request(app)
        .post('/api/monitors')
        .set('Authorization', `Bearer ${ownerA.token}`)
        .send({ name: 'Private API', url: 'https://api.example.com/v1' });
      const monitorId = createRes.body.data.monitor._id;

      const missingId = new mongoose.Types.ObjectId().toString();
      for (const reqPromise of [
        request(app)
          .get(`/api/monitors/${monitorId}`)
          .set('Authorization', `Bearer ${ownerB.token}`),
        request(app)
          .get(`/api/monitors/${missingId}`)
          .set('Authorization', `Bearer ${ownerA.token}`),
        request(app)
          .patch(`/api/monitors/${monitorId}`)
          .set('Authorization', `Bearer ${ownerB.token}`)
          .send({ name: 'Hacked' }),
        request(app)
          .patch(`/api/monitors/${monitorId}/pause`)
          .set('Authorization', `Bearer ${ownerB.token}`),
        request(app)
          .patch(`/api/monitors/${monitorId}/resume`)
          .set('Authorization', `Bearer ${ownerB.token}`),
        request(app)
          .delete(`/api/monitors/${monitorId}`)
          .set('Authorization', `Bearer ${ownerB.token}`)
      ]) {
        const res = await reqPromise;
        expect(res.status).toBe(404);
      }
    });

    it('preserves omitted fields on update, revalidates changed URL, supports pause/resume, and applies deletion policy', async () => {
      const owner = await registerAndGetAuth('lifecycle@example.com');

      const createRes = await request(app)
        .post('/api/monitors')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          name: 'Billing API',
          url: 'https://billing.example.com/health',
          method: 'POST',
          expectedStatusCodes: [200, 201],
          intervalMinutes: 10,
          timeoutMs: 8000
        });
      const monitorId = createRes.body.data.monitor._id;

      // Partial update: only change name -> all other fields preserved
      const patchRes = await request(app)
        .patch(`/api/monitors/${monitorId}`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Billing API v2' });

      expect(patchRes.status).toBe(200);
      expect(patchRes.body.data.monitor.name).toBe('Billing API v2');
      expect(patchRes.body.data.monitor.method).toBe('POST');
      expect(patchRes.body.data.monitor.expectedStatusCodes).toEqual([200, 201]);
      expect(patchRes.body.data.monitor.intervalMinutes).toBe(10);
      expect(patchRes.body.data.monitor.timeoutMs).toBe(8000);

      // URL update re-runs SSRF validation
      const ssrfUpdateRes = await request(app)
        .patch(`/api/monitors/${monitorId}`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ url: 'http://127.0.0.1:8080/internal' });
      expect(ssrfUpdateRes.status).toBe(400);

      // Pause & resume
      const pauseRes = await request(app)
        .patch(`/api/monitors/${monitorId}/pause`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(pauseRes.status).toBe(200);
      expect(pauseRes.body.data.monitor.isActive).toBe(false);

      const resumeRes = await request(app)
        .patch(`/api/monitors/${monitorId}/resume`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(resumeRes.status).toBe(200);
      expect(resumeRes.body.data.monitor.isActive).toBe(true);

      // Seed an Incident to verify deletion removes CheckResults while preserving Incident history
      await Incident.create({
        monitorId,
        userId: owner.user._id,
        status: 'RESOLVED',
        startedAt: new Date(Date.now() - 120000),
        resolvedAt: new Date(Date.now() - 60000),
        failureCount: 2
      });

      const deleteRes = await request(app)
        .delete(`/api/monitors/${monitorId}`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.data.deletedCheckResultsCount).toBe(1);

      expect(await Monitor.findById(monitorId)).toBeNull();
      expect(await CheckResult.countDocuments({ monitorId })).toBe(0);
      expect(await Incident.countDocuments({ monitorId })).toBe(1);
    });
  });
});
