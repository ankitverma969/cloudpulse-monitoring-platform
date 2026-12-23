import { Router } from 'express';
import { createHistoryController } from '../controllers/history.controller.js';
import { authenticateToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { checkHistoryQuerySchema } from '../validators/analytics.validator.js';

export function createCheckRouter(config) {
  const router = Router();
  const controller = createHistoryController();
  const requireAuth = authenticateToken(config);

  router.use(requireAuth);
  router.get('/', validateRequest({ query: checkHistoryQuerySchema }), controller.listChecks);

  return router;
}
