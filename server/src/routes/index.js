import { Router } from 'express';
import { createAuthRouter } from './auth.routes.js';
import { createHealthRouter } from './health.routes.js';
import { createMonitorRouter } from './monitor.routes.js';

export function createApiRouter(config, deps = {}) {
  const router = Router();

  router.use('/health', createHealthRouter(config));
  router.use('/auth', createAuthRouter(config));
  router.use('/monitors', createMonitorRouter(config, deps.monitorOptions));

  return router;
}
