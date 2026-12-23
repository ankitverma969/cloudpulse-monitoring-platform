import { HTTP_STATUS } from '../config/constants.js';
import { getAuthenticatedUserId } from '../middleware/auth.js';
import * as historyService from '../services/history.service.js';

export function createHistoryController() {
  return {
    async listChecks(req, res) {
      const userId = getAuthenticatedUserId(req);
      const query = req.validated?.query || req.query;
      const result = await historyService.listCheckHistory(userId, query);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: result
      });
    },

    async listMonitorChecks(req, res) {
      const userId = getAuthenticatedUserId(req);
      const { id } = req.validated?.params || req.params;
      const query = req.validated?.query || req.query;
      const result = await historyService.listCheckHistory(userId, {
        ...query,
        monitorId: id
      });

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: result
      });
    }
  };
}
