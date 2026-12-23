import { Router } from 'express';
import { createAuthRouter } from './auth.routes.js';
import { createCheckRouter } from './check.routes.js';
import { createDashboardRouter } from './dashboard.routes.js';
import { createHealthRouter } from './health.routes.js';
import { createIncidentRouter } from './incident.routes.js';
import { createMonitorRouter } from './monitor.routes.js';

export function createApiRouter(config, deps = {}) {
  const router = Router();

  router.use('/health', createHealthRouter(config));
  router.use('/auth', createAuthRouter(config));
  router.use('/monitors', createMonitorRouter(config, deps.monitorOptions));
  router.use('/dashboard', createDashboardRouter(config));
  router.use('/checks', createCheckRouter(config));
  router.use('/incidents', createIncidentRouter(config));

  return router;
}
