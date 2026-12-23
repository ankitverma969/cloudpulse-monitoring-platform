import { HTTP_STATUS } from '../config/constants.js';
import { getDatabaseStatus } from '../config/database.js';

export function createHealthController(config) {
  return {
    getHealth(_req, res) {
      res.status(HTTP_STATUS.OK).json({
        success: true,
        status: 'ok',
        service: 'cloudpulse-api',
        environment: config.nodeEnv,
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        database: getDatabaseStatus()
      });
    }
  };
}
