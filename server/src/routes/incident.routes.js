import { Router } from 'express';
import { createIncidentController } from '../controllers/incident.controller.js';
import { authenticateToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  incidentIdParamSchema,
  listIncidentsQuerySchema
} from '../validators/analytics.validator.js';

export function createIncidentRouter(config) {
  const router = Router();
  const controller = createIncidentController();
  const requireAuth = authenticateToken(config);

  router.use(requireAuth);
  router.get('/', validateRequest({ query: listIncidentsQuerySchema }), controller.list);
  router.get('/:id', validateRequest({ params: incidentIdParamSchema }), controller.getById);

  return router;
}
