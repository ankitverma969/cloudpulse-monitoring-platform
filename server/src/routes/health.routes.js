import { Router } from 'express';
import { createHealthController } from '../controllers/health.controller.js';

export function createHealthRouter(config) {
  const router = Router();
  const controller = createHealthController(config);

  router.get('/', controller.getHealth);

  return router;
}
