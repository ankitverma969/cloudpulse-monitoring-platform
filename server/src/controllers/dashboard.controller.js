import { HTTP_STATUS } from '../config/constants.js';
import { getAuthenticatedUserId } from '../middleware/auth.js';
import * as dashboardService from '../services/dashboard.service.js';

export function createDashboardController() {
  return {
    async getDashboard(req, res) {
      const userId = getAuthenticatedUserId(req);
      const query = req.validated?.query || req.query;
      const data = await dashboardService.getDashboardData(userId, query);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data
      });
    }
  };
}
