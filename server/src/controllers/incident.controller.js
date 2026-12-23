import { HTTP_STATUS } from '../config/constants.js';
import { getAuthenticatedUserId } from '../middleware/auth.js';
import * as incidentService from '../services/incident.service.js';

export function createIncidentController() {
  return {
    async list(req, res) {
      const userId = getAuthenticatedUserId(req);
      const query = req.validated?.query || req.query;
      const result = await incidentService.listIncidents(userId, query);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: result
      });
    },

    async getById(req, res) {
      const userId = getAuthenticatedUserId(req);
      const { id } = req.validated?.params || req.params;
      const incident = await incidentService.getIncidentById(userId, id);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { incident }
      });
    }
  };
}
