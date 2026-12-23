import {
  getIncidentSummary,
  getMonitorOverview,
  getResponseTimeTrends,
  getUptimeTrends
} from './analytics.service.js';
import { assertOwnedMonitorIfProvided, listCheckHistory } from './history.service.js';

/**
 * Aggregate dashboard overview, uptime/response-time trends, incident summary,
 * and recent check activity for the authenticated user.
 */
export async function getDashboardData(userId, query = {}) {
  await assertOwnedMonitorIfProvided(userId, query.monitorId);

  const analyticsOptions = {
    range: query.range || '24h',
    from: query.from,
    to: query.to,
    bucket: query.bucket,
    monitorId: query.monitorId
  };

  const [overview, uptimeTrends, responseTimeTrends, incidentSummary, recentHistory] =
    await Promise.all([
      getMonitorOverview(userId, analyticsOptions),
      getUptimeTrends(userId, analyticsOptions),
      getResponseTimeTrends(userId, analyticsOptions),
      getIncidentSummary(userId, {
        monitorId: query.monitorId,
        limit: query.recentIncidentsLimit ?? 5
      }),
      listCheckHistory(userId, {
        monitorId: query.monitorId,
        page: 1,
        limit: query.recentChecksLimit ?? 5
      })
    ]);

  return {
    overview,
    uptimeTrends,
    responseTimeTrends,
    incidentSummary,
    recentChecks: recentHistory.checks,
    recentChecksPagination: recentHistory.pagination
  };
}
