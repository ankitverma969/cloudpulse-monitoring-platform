import { Router } from 'express';
import { createDashboardController } from '../controllers/dashboard.controller.js';
import { authenticateToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { dashboardQuerySchema } from '../validators/analytics.validator.js';

export function createDashboardRouter(config) {
  const router = Router();
  const controller = createDashboardController();
  const requireAuth = authenticateToken(config);

  router.use(requireAuth);
  router.get('/', validateRequest({ query: dashboardQuerySchema }), controller.getDashboard);

  return router;
}
