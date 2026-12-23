import { Router } from 'express';
import { createHistoryController } from '../controllers/history.controller.js';
import { createMonitorController } from '../controllers/monitor.controller.js';
import { authenticateToken } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { checkHistoryQuerySchema } from '../validators/analytics.validator.js';
import {
  createMonitorSchema,
  listMonitorsQuerySchema,
  monitorIdParamSchema,
  updateMonitorSchema
} from '../validators/monitor.validator.js';

export function createMonitorRouter(config, monitorOptions = {}) {
  const router = Router();
  const controller = createMonitorController(monitorOptions);
  const historyController = createHistoryController();
  const requireAuth = authenticateToken(config);

  router.use(requireAuth);

  router.post('/', validateRequest({ body: createMonitorSchema }), controller.create);
  router.get('/', validateRequest({ query: listMonitorsQuerySchema }), controller.list);
  router.get(
    '/:id/checks',
    validateRequest({ params: monitorIdParamSchema, query: checkHistoryQuerySchema }),
    historyController.listMonitorChecks
  );
  router.get('/:id', validateRequest({ params: monitorIdParamSchema }), controller.getById);
  router.patch(
    '/:id',
    validateRequest({ params: monitorIdParamSchema, body: updateMonitorSchema }),
    controller.update
  );
  router.patch('/:id/pause', validateRequest({ params: monitorIdParamSchema }), controller.pause);
  router.patch('/:id/resume', validateRequest({ params: monitorIdParamSchema }), controller.resume);
  router.delete('/:id', validateRequest({ params: monitorIdParamSchema }), controller.remove);

  return router;
}
