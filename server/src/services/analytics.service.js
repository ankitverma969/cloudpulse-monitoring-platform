import mongoose from 'mongoose';
import {
  CHECK_RESULT_RETENTION_SECONDS,
  INCIDENT_STATUSES,
  MONITOR_STATUSES
} from '../models/constants.js';
import { CheckResult, Incident, Monitor } from '../models/index.js';
import { ApiError } from '../utils/apiError.js';

export const CHECK_RESULT_RETENTION_DAYS = Math.floor(CHECK_RESULT_RETENTION_SECONDS / 86400);

export const ANALYTICS_RANGE_MS = Object.freeze({
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000
});

const DEFAULT_RECENT_INCIDENTS_LIMIT = 10;
const MAX_RECENT_INCIDENTS_LIMIT = 50;
const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toObjectId(value, fieldName) {
  if (value instanceof mongoose.Types.ObjectId) {
    return value;
  }
  if (typeof value === 'string' && mongoose.Types.ObjectId.isValid(value)) {
    return new mongoose.Types.ObjectId(value);
  }
  throw ApiError.badRequest(`Invalid ${fieldName}`, [{ field: fieldName, message: 'Invalid ID' }]);
}

function roundToTwoDecimals(value) {
  return Math.round(value * 100) / 100;
}

/**
 * Resolve a half-open [from, to) UTC date window.
 * Supports explicit `from`/`to` dates or `range` ('24h', '7d', '30d', default '24h').
 */
export function resolveDateWindow({ from, to, range = '24h', now = new Date() } = {}) {
  const referenceNow = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(referenceNow.getTime())) {
    throw ApiError.badRequest('Invalid reference timestamp');
  }

  let windowTo;
  if (to !== undefined && to !== null && to !== '') {
    windowTo = to instanceof Date ? new Date(to.getTime()) : new Date(to);
    if (Number.isNaN(windowTo.getTime())) {
      throw ApiError.badRequest('Invalid "to" date');
    }
  } else {
    windowTo = new Date(referenceNow.getTime());
  }

  let windowFrom;
  if (from !== undefined && from !== null && from !== '') {
    windowFrom = from instanceof Date ? new Date(from.getTime()) : new Date(from);
    if (Number.isNaN(windowFrom.getTime())) {
      throw ApiError.badRequest('Invalid "from" date');
    }
  } else {
    const durationMs = ANALYTICS_RANGE_MS[range];
    if (!durationMs) {
      throw ApiError.badRequest(`Unsupported analytics range "${range}". Use 24h, 7d, or 30d`);
    }
    windowFrom = new Date(windowTo.getTime() - durationMs);
  }

  if (windowFrom.getTime() >= windowTo.getTime()) {
    throw ApiError.badRequest('"from" must be strictly earlier than "to"');
  }

  const retentionCutoff = new Date(referenceNow.getTime() - CHECK_RESULT_RETENTION_SECONDS * 1000);

  return {
    from: windowFrom,
    to: windowTo,
    retentionDays: CHECK_RESULT_RETENTION_DAYS,
    historyTruncatedByRetention: windowFrom.getTime() < retentionCutoff.getTime()
  };
}

function resolveBucketUnit(window, requestedBucket) {
  if (requestedBucket === 'hour' || requestedBucket === 'day') {
    return requestedBucket;
  }
  if (requestedBucket !== undefined && requestedBucket !== null && requestedBucket !== '') {
    throw ApiError.badRequest('Bucket unit must be "hour" or "day"');
  }
  const spanMs = window.to.getTime() - window.from.getTime();
  return spanMs <= 48 * MS_PER_HOUR ? 'hour' : 'day';
}

function truncateUtcDate(date, unit) {
  if (unit === 'day') {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  }
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours())
  );
}

function buildBucketTimestamps(from, to, unit) {
  const stepMs = unit === 'day' ? MS_PER_DAY : MS_PER_HOUR;
  const startMs = truncateUtcDate(from, unit).getTime();
  // Half-open [from, to): last included instant is to - 1ms
  const endBucketMs = truncateUtcDate(new Date(to.getTime() - 1), unit).getTime();

  const timestamps = [];
  for (let cursor = startMs; cursor <= endBucketMs; cursor += stepMs) {
    timestamps.push(new Date(cursor));
  }
  return timestamps;
}

function buildCheckMatch(userObjectId, window, monitorId) {
  const match = {
    userId: userObjectId,
    checkedAt: {
      $gte: window.from,
      $lt: window.to
    }
  };

  if (monitorId !== undefined && monitorId !== null && monitorId !== '') {
    match.monitorId = toObjectId(monitorId, 'monitorId');
  }

  return match;
}

/**
 * Compute monitor inventory counts, check-based uptime percentage, and average response time
 * over [from, to) for the authenticated user.
 *
 * Uptime formula: (upChecks / totalChecks) * 100 when totalChecks > 0, otherwise null.
 */
export async function getMonitorOverview(userId, options = {}) {
  const userObjectId = toObjectId(userId, 'userId');
  const window = resolveDateWindow(options);
  const monitorObjectId =
    options.monitorId !== undefined && options.monitorId !== null && options.monitorId !== ''
      ? toObjectId(options.monitorId, 'monitorId')
      : null;

  const monitorMatch = monitorObjectId
    ? { userId: userObjectId, _id: monitorObjectId }
    : { userId: userObjectId };
  const checkMatch = buildCheckMatch(userObjectId, window, monitorObjectId);

  const [monitorStats, checkStats] = await Promise.all([
    Monitor.aggregate([
      { $match: monitorMatch },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          up: {
            $sum: { $cond: [{ $eq: ['$lastStatus', MONITOR_STATUSES.UP] }, 1, 0] }
          },
          down: {
            $sum: { $cond: [{ $eq: ['$lastStatus', MONITOR_STATUSES.DOWN] }, 1, 0] }
          },
          pending: {
            $sum: { $cond: [{ $eq: ['$lastStatus', null] }, 1, 0] }
          },
          active: {
            $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] }
          },
          paused: {
            $sum: { $cond: [{ $eq: ['$isActive', false] }, 1, 0] }
          }
        }
      }
    ]),
    CheckResult.aggregate([
      { $match: checkMatch },
      {
        $group: {
          _id: null,
          totalChecks: { $sum: 1 },
          upChecks: {
            $sum: { $cond: [{ $eq: ['$status', MONITOR_STATUSES.UP] }, 1, 0] }
          },
          downChecks: {
            $sum: { $cond: [{ $eq: ['$status', MONITOR_STATUSES.DOWN] }, 1, 0] }
          },
          avgResponseTimeMs: {
            $avg: {
              $cond: [
                {
                  $and: [{ $ne: ['$responseTimeMs', null] }, { $gte: ['$responseTimeMs', 0] }]
                },
                '$responseTimeMs',
                null
              ]
            }
          }
        }
      }
    ])
  ]);

  const m = monitorStats[0] || {
    total: 0,
    up: 0,
    down: 0,
    pending: 0,
    active: 0,
    paused: 0
  };
  const c = checkStats[0] || {
    totalChecks: 0,
    upChecks: 0,
    downChecks: 0,
    avgResponseTimeMs: null
  };

  const uptimePercentage =
    c.totalChecks > 0 ? roundToTwoDecimals((c.upChecks / c.totalChecks) * 100) : null;
  const avgResponseTimeMs =
    typeof c.avgResponseTimeMs === 'number' ? roundToTwoDecimals(c.avgResponseTimeMs) : null;

  return {
    monitors: {
      total: m.total,
      up: m.up,
      down: m.down,
      pending: m.pending,
      active: m.active,
      paused: m.paused
    },
    checks: {
      total: c.totalChecks,
      up: c.upChecks,
      down: c.downChecks
    },
    uptimePercentage,
    avgResponseTimeMs,
    window
  };
}

/**
 * Compute UTC time-bucketed uptime percentages over [from, to).
 * Empty buckets preserve uptimePercentage: null rather than defaulting to 100%.
 */
export async function getUptimeTrends(userId, options = {}) {
  const userObjectId = toObjectId(userId, 'userId');
  const window = resolveDateWindow(options);
  const bucketUnit = resolveBucketUnit(window, options.bucket);
  const checkMatch = buildCheckMatch(userObjectId, window, options.monitorId);

  const rows = await CheckResult.aggregate([
    { $match: checkMatch },
    {
      $group: {
        _id: {
          $dateTrunc: {
            date: '$checkedAt',
            unit: bucketUnit,
            timezone: 'UTC'
          }
        },
        totalChecks: { $sum: 1 },
        upChecks: {
          $sum: { $cond: [{ $eq: ['$status', MONITOR_STATUSES.UP] }, 1, 0] }
        }
      }
    },
    { $sort: { _id: 1 } }
  ]);

  const byBucketMs = new Map(rows.map((row) => [new Date(row._id).getTime(), row]));
  const points = buildBucketTimestamps(window.from, window.to, bucketUnit).map((bucketDate) => {
    const row = byBucketMs.get(bucketDate.getTime());
    if (!row || row.totalChecks === 0) {
      return {
        timestamp: bucketDate.toISOString(),
        totalChecks: 0,
        upChecks: 0,
        downChecks: 0,
        uptimePercentage: null
      };
    }

    return {
      timestamp: bucketDate.toISOString(),
      totalChecks: row.totalChecks,
      upChecks: row.upChecks,
      downChecks: row.totalChecks - row.upChecks,
      uptimePercentage: roundToTwoDecimals((row.upChecks / row.totalChecks) * 100)
    };
  });

  return {
    bucketUnit,
    window,
    points
  };
}

/**
 * Compute UTC time-bucketed average response times over [from, to), ignoring null/invalid values.
 * Empty buckets preserve avgResponseTimeMs: null.
 */
export async function getResponseTimeTrends(userId, options = {}) {
  const userObjectId = toObjectId(userId, 'userId');
  const window = resolveDateWindow(options);
  const bucketUnit = resolveBucketUnit(window, options.bucket);
  const checkMatch = buildCheckMatch(userObjectId, window, options.monitorId);

  const rows = await CheckResult.aggregate([
    { $match: checkMatch },
    {
      $group: {
        _id: {
          $dateTrunc: {
            date: '$checkedAt',
            unit: bucketUnit,
            timezone: 'UTC'
          }
        },
        sampleCount: {
          $sum: {
            $cond: [
              {
                $and: [{ $ne: ['$responseTimeMs', null] }, { $gte: ['$responseTimeMs', 0] }]
              },
              1,
              0
            ]
          }
        },
        avgResponseTimeMs: {
          $avg: {
            $cond: [
              {
                $and: [{ $ne: ['$responseTimeMs', null] }, { $gte: ['$responseTimeMs', 0] }]
              },
              '$responseTimeMs',
              null
            ]
          }
        }
      }
    },
    { $sort: { _id: 1 } }
  ]);

  const byBucketMs = new Map(rows.map((row) => [new Date(row._id).getTime(), row]));
  const points = buildBucketTimestamps(window.from, window.to, bucketUnit).map((bucketDate) => {
    const row = byBucketMs.get(bucketDate.getTime());
    if (!row || row.sampleCount === 0 || typeof row.avgResponseTimeMs !== 'number') {
      return {
        timestamp: bucketDate.toISOString(),
        sampleCount: 0,
        avgResponseTimeMs: null
      };
    }

    return {
      timestamp: bucketDate.toISOString(),
      sampleCount: row.sampleCount,
      avgResponseTimeMs: roundToTwoDecimals(row.avgResponseTimeMs)
    };
  });

  return {
    bucketUnit,
    window,
    points
  };
}

/**
 * Summarize OPEN and RESOLVED incidents for the authenticated user, including recent incidents
 * ordered newest first with derived durationMs.
 */
export async function getIncidentSummary(userId, options = {}) {
  const userObjectId = toObjectId(userId, 'userId');
  const requestedLimit = Number(options.limit ?? DEFAULT_RECENT_INCIDENTS_LIMIT);
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(MAX_RECENT_INCIDENTS_LIMIT, Math.max(1, Math.trunc(requestedLimit)))
    : DEFAULT_RECENT_INCIDENTS_LIMIT;

  const referenceNow =
    options.now instanceof Date ? options.now : new Date(options.now ?? Date.now());
  if (Number.isNaN(referenceNow.getTime())) {
    throw ApiError.badRequest('Invalid reference timestamp');
  }

  const filter = { userId: userObjectId };
  if (options.monitorId !== undefined && options.monitorId !== null && options.monitorId !== '') {
    filter.monitorId = toObjectId(options.monitorId, 'monitorId');
  }

  if (options.from !== undefined || options.to !== undefined) {
    const window = resolveDateWindow({
      from: options.from,
      to: options.to,
      now: referenceNow
    });
    filter.startedAt = { $gte: window.from, $lt: window.to };
  }

  const [statusCounts, recentDocs] = await Promise.all([
    Incident.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]),
    Incident.find(filter)
      .sort({ startedAt: -1, _id: -1 })
      .limit(limit)
      .populate('monitorId', 'name url')
      .lean()
  ]);

  let openCount = 0;
  let resolvedCount = 0;
  for (const entry of statusCounts) {
    if (entry._id === INCIDENT_STATUSES.OPEN) {
      openCount = entry.count;
    } else if (entry._id === INCIDENT_STATUSES.RESOLVED) {
      resolvedCount = entry.count;
    }
  }

  const recentIncidents = recentDocs.map((doc) => {
    const startedMs = new Date(doc.startedAt).getTime();
    const endMs = doc.resolvedAt ? new Date(doc.resolvedAt).getTime() : referenceNow.getTime();
    const durationMs = Math.max(0, endMs - startedMs);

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
      startedAt: doc.startedAt,
      resolvedAt: doc.resolvedAt,
      durationMs,
      failureCount: doc.failureCount,
      failureReason: doc.failureReason,
      lastFailureStatusCode: doc.lastFailureStatusCode,
      recoveryStatusCode: doc.recoveryStatusCode
    };
  });

  return {
    openCount,
    resolvedCount,
    totalCount: openCount + resolvedCount,
    recentIncidents
  };
}
