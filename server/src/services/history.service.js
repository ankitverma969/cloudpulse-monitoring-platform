import { CHECK_RESULT_RETENTION_SECONDS } from '../models/constants.js';
import { CheckResult, Monitor } from '../models/index.js';
import { ApiError } from '../utils/apiError.js';
import { buildPaginationMeta, getPaginationParams } from '../utils/pagination.js';
import { CHECK_RESULT_RETENTION_DAYS, resolveDateWindow } from './analytics.service.js';

export async function assertOwnedMonitorIfProvided(userId, monitorId) {
  if (!monitorId) {
    return;
  }
  const exists = await Monitor.exists({ _id: monitorId, userId });
  if (!exists) {
    throw ApiError.notFound('Monitor not found');
  }
}

/**
 * List paginated check history scoped to the authenticated user, ordered newest first
 * with deterministic _id tie-breaker.
 */
export async function listCheckHistory(userId, query = {}) {
  await assertOwnedMonitorIfProvided(userId, query.monitorId);

  const { page, limit, skip } = getPaginationParams({
    page: query.page,
    limit: query.limit
  });

  const referenceNow = new Date();
  const filter = { userId };

  if (query.monitorId) {
    filter.monitorId = query.monitorId;
  }
  if (query.status) {
    filter.status = query.status;
  }

  let retention = {
    retentionDays: CHECK_RESULT_RETENTION_DAYS,
    historyTruncatedByRetention: false
  };

  if (query.from !== undefined || query.to !== undefined || query.range !== undefined) {
    const window = resolveDateWindow({
      from: query.from,
      to: query.to,
      range: query.range || '24h',
      now: referenceNow
    });
    filter.checkedAt = { $gte: window.from, $lt: window.to };
    retention = {
      retentionDays: window.retentionDays,
      historyTruncatedByRetention: window.historyTruncatedByRetention
    };
  } else {
    const cutoff = new Date(referenceNow.getTime() - CHECK_RESULT_RETENTION_SECONDS * 1000);
    filter.checkedAt = { $gte: cutoff };
  }

  const [checks, total] = await Promise.all([
    CheckResult.find(filter)
      .sort({ checkedAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .populate('monitorId', 'name url')
      .lean(),
    CheckResult.countDocuments(filter)
  ]);

  const items = checks.map((doc) => {
    const monitorInfo =
      doc.monitorId && typeof doc.monitorId === 'object' && doc.monitorId._id
        ? {
            id: String(doc.monitorId._id),
            name: doc.monitorId.name,
            url: doc.monitorId.url
          }
        : {
            id: String(doc.monitorId),
            name: null,
            url: null
          };

    return {
      id: String(doc._id),
      monitor: monitorInfo,
      status: doc.status,
      statusCode: doc.statusCode,
      responseTimeMs: doc.responseTimeMs,
      errorCategory: doc.errorCategory,
      errorMessage: doc.errorMessage,
      checkedAt: doc.checkedAt
    };
  });

  return {
    checks: items,
    pagination: buildPaginationMeta({ page, limit, total }),
    retention
  };
}
