import { INCIDENT_STATUSES, MONITOR_STATUSES } from '../models/constants.js';
import { Incident } from '../models/index.js';
import { ApiError } from '../utils/apiError.js';
import { buildPaginationMeta, getPaginationParams } from '../utils/pagination.js';
import { resolveDateWindow } from './analytics.service.js';
import { assertOwnedMonitorIfProvided } from './history.service.js';

export const INCIDENT_FAILURE_THRESHOLD = 2;

export function getIncidentDurationMs(incident) {
  if (!incident?.startedAt) {
    return 0;
  }
  const endTime = incident.resolvedAt ? incident.resolvedAt.getTime() : Date.now();
  return Math.max(0, endTime - incident.startedAt.getTime());
}

/**
 * Idempotently open or update the single OPEN incident for a monitor once consecutive failures
 * reach INCIDENT_FAILURE_THRESHOLD. Handles concurrent E11000 races on the partial unique index.
 */
export async function openOrUpdateIncident({ monitor, checkResult }) {
  if (!monitor || !checkResult) {
    throw new TypeError('monitor and checkResult are required');
  }

  if ((monitor.consecutiveFailures || 0) < INCIDENT_FAILURE_THRESHOLD) {
    return { action: 'NONE', incident: null };
  }

  const failureReason = checkResult.errorMessage
    ? String(checkResult.errorMessage).slice(0, 500)
    : null;
  const lastFailureStatusCode = checkResult.statusCode ?? null;
  const startedAt = checkResult.checkedAt || new Date();

  try {
    const result = await Incident.findOneAndUpdate(
      {
        monitorId: monitor._id,
        status: INCIDENT_STATUSES.OPEN
      },
      {
        $setOnInsert: {
          monitorId: monitor._id,
          userId: monitor.userId,
          status: INCIDENT_STATUSES.OPEN,
          startedAt,
          resolvedAt: null
        },
        $set: {
          failureReason,
          lastFailureStatusCode
        },
        $max: {
          failureCount: monitor.consecutiveFailures
        }
      },
      {
        upsert: true,
        returnDocument: 'after',
        runValidators: true,
        includeResultMetadata: true
      }
    );

    const incident = result?.value || result;
    const existed = Boolean(result?.lastErrorObject?.updatedExisting);

    return {
      action: existed ? 'UPDATED' : 'OPENED',
      incident
    };
  } catch (err) {
    if (err?.code === 11000) {
      const existing = await Incident.findOneAndUpdate(
        {
          monitorId: monitor._id,
          status: INCIDENT_STATUSES.OPEN
        },
        {
          $max: {
            failureCount: monitor.consecutiveFailures
          },
          $set: {
            failureReason,
            lastFailureStatusCode
          }
        },
        {
          returnDocument: 'after',
          runValidators: true
        }
      );

      if (existing) {
        return {
          action: 'UPDATED',
          incident: existing
        };
      }
    }

    throw err;
  }
}

/**
 * Resolve an existing OPEN incident for a monitor upon a successful UP check.
 * Idempotent when no OPEN incident exists.
 */
export async function resolveOpenIncident({ monitor, checkResult }) {
  if (!monitor || !checkResult) {
    throw new TypeError('monitor and checkResult are required');
  }

  const resolvedAt = checkResult.checkedAt || new Date();

  const resolvedIncident = await Incident.findOneAndUpdate(
    {
      monitorId: monitor._id,
      userId: monitor.userId,
      status: INCIDENT_STATUSES.OPEN
    },
    {
      $set: {
        status: INCIDENT_STATUSES.RESOLVED,
        resolvedAt,
        recoveryStatusCode: checkResult.statusCode ?? null,
        resolutionNote: 'Recovered after successful health check'
      }
    },
    {
      returnDocument: 'after',
      runValidators: true
    }
  );

  if (!resolvedIncident) {
    return { action: 'NONE', incident: null };
  }

  return {
    action: 'RESOLVED',
    incident: resolvedIncident
  };
}

/**
 * Consume the completed check result and updated monitor consecutiveFailures count
 * to open, update, or resolve an incident without double-incrementing failure counts.
 */
export async function processCheckIncident({ monitor, checkResult }) {
  if (!monitor || !checkResult) {
    return { action: 'NONE', incident: null };
  }

  if (checkResult.status === MONITOR_STATUSES.DOWN) {
    return openOrUpdateIncident({ monitor, checkResult });
  }

  if (checkResult.status === MONITOR_STATUSES.UP) {
    return resolveOpenIncident({ monitor, checkResult });
  }

  return { action: 'NONE', incident: null };
}

function formatIncidentRecord(doc) {
  const monitorInfo =
    doc.monitorId && typeof doc.monitorId === 'object' && doc.monitorId._id
      ? {
          id: String(doc.monitorId._id),
          name: doc.monitorId.name,
          url: doc.monitorId.url,
          method: doc.monitorId.method,
          isActive: doc.monitorId.isActive
        }
      : {
          id: String(doc.monitorId),
          name: null,
          url: null,
          method: null,
          isActive: null
        };

  return {
    id: String(doc._id),
    monitor: monitorInfo,
    status: doc.status,
    startedAt: doc.startedAt,
    resolvedAt: doc.resolvedAt,
    durationMs: getIncidentDurationMs(doc),
    failureCount: doc.failureCount,
    failureReason: doc.failureReason,
    lastFailureStatusCode: doc.lastFailureStatusCode,
    recoveryStatusCode: doc.recoveryStatusCode,
    resolutionNote: doc.resolutionNote,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt
  };
}

/**
 * List paginated incidents scoped to the authenticated user, ordered newest first
 * with deterministic _id tie-breaker.
 */
export async function listIncidents(userId, query = {}) {
  await assertOwnedMonitorIfProvided(userId, query.monitorId);

  const { page, limit, skip } = getPaginationParams({
    page: query.page,
    limit: query.limit
  });

  const filter = { userId };
  if (query.status) {
    filter.status = query.status;
  }
  if (query.monitorId) {
    filter.monitorId = query.monitorId;
  }
  if (query.from !== undefined || query.to !== undefined) {
    const window = resolveDateWindow({
      from: query.from,
      to: query.to
    });
    filter.startedAt = { $gte: window.from, $lt: window.to };
  }

  const [incidents, total] = await Promise.all([
    Incident.find(filter)
      .sort({ startedAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .populate('monitorId', 'name url method isActive')
      .lean(),
    Incident.countDocuments(filter)
  ]);

  return {
    incidents: incidents.map(formatIncidentRecord),
    pagination: buildPaginationMeta({ page, limit, total })
  };
}

/**
 * Fetch a single incident by ID scoped to the authenticated user.
 */
export async function getIncidentById(userId, incidentId) {
  const incident = await Incident.findOne({ _id: incidentId, userId })
    .populate('monitorId', 'name url method isActive')
    .lean();

  if (!incident) {
    throw ApiError.notFound('Incident not found');
  }

  return formatIncidentRecord(incident);
}
