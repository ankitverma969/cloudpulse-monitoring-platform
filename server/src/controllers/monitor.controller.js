import { HTTP_STATUS } from '../config/constants.js';
import { getAuthenticatedUserId } from '../middleware/auth.js';
import * as monitorService from '../services/monitor.service.js';

export function createMonitorController(monitorOptions = {}) {
  return {
    async create(req, res) {
      const userId = getAuthenticatedUserId(req);
      const result = await monitorService.createMonitor(userId, req.body, monitorOptions);

      res.status(HTTP_STATUS.CREATED).json({
        success: true,
        data: result
      });
    },

    async list(req, res) {
      const userId = getAuthenticatedUserId(req);
      const query = req.validated?.query || req.query;
      const result = await monitorService.listMonitors(userId, query);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: result
      });
    },

    async getById(req, res) {
      const userId = getAuthenticatedUserId(req);
      const { id } = req.validated?.params || req.params;
      const monitor = await monitorService.getMonitorById(userId, id);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { monitor }
      });
    },

    async update(req, res) {
      const userId = getAuthenticatedUserId(req);
      const { id } = req.validated?.params || req.params;
      const monitor = await monitorService.updateMonitor(userId, id, req.body, monitorOptions);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { monitor }
      });
    },

    async pause(req, res) {
      const userId = getAuthenticatedUserId(req);
      const { id } = req.validated?.params || req.params;
      const monitor = await monitorService.pauseMonitor(userId, id);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { monitor }
      });
    },

    async resume(req, res) {
      const userId = getAuthenticatedUserId(req);
      const { id } = req.validated?.params || req.params;
      const monitor = await monitorService.resumeMonitor(userId, id);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { monitor }
      });
    },

    async remove(req, res) {
      const userId = getAuthenticatedUserId(req);
      const { id } = req.validated?.params || req.params;
      const result = await monitorService.deleteMonitor(userId, id);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Monitor deleted successfully',
        data: result
      });
    }
  };
}
