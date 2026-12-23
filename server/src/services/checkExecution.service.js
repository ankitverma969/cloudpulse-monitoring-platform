import { performance } from 'node:perf_hooks';
import {
  CHECK_ERROR_CATEGORIES,
  DEFAULT_EXPECTED_STATUS_CODES,
  DEFAULT_MONITOR_TIMEOUT_MS,
  MONITOR_STATUSES
} from '../models/constants.js';
import { CheckResult, Monitor } from '../models/index.js';
import { logger } from '../utils/logger.js';
import { executeSafeHttpRequest, SsrfError } from '../utils/ssrf.js';
import { processCheckIncident } from './incident.service.js';

// Process-local concurrency lock preventing overlapping checks for the same monitor.
// Limitation: single-process only; distributed locking is not implemented in V1.
const inFlightMonitorChecks = new Set();

function normalizeHeadersObject(headers) {
  if (!headers) {
    return {};
  }
  if (headers instanceof Map) {
    return Object.fromEntries(headers.entries());
  }
  return { ...headers };
}

function resolveMonitorId(monitorOrId) {
  if (!monitorOrId) {
    return null;
  }
  if (typeof monitorOrId === 'string') {
    return monitorOrId;
  }
  if (monitorOrId._id) {
    return String(monitorOrId._id);
  }
  return String(monitorOrId);
}

export function isMonitorCheckInFlight(monitorId) {
  return inFlightMonitorChecks.has(String(monitorId));
}

/**
 * Execute an SSRF-safe health check for an active monitor, persist one CheckResult,
 * and update the monitor's latest status and consecutiveFailures counter.
 *
 * - Network/SSRF/timeout errors are caught and recorded as DOWN CheckResults.
 * - Unexpected database errors are NOT swallowed as network failures and propagate to the caller.
 * - Incident creation/resolution is intentionally out of scope (handled in Task 9).
 *
 * @param {import('mongoose').Document | string} monitorOrId
 * @param {{ httpClientOptions?: object }} [options]
 */
export async function executeMonitorCheck(monitorOrId, options = {}) {
  const monitorId = resolveMonitorId(monitorOrId);
  if (!monitorId) {
    throw new TypeError('monitorOrId is required to execute a monitor check');
  }

  if (inFlightMonitorChecks.has(monitorId)) {
    return {
      executed: false,
      skipped: true,
      reason: 'IN_FLIGHT',
      monitor: null,
      checkResult: null
    };
  }

  inFlightMonitorChecks.add(monitorId);

  try {
    const monitor = await Monitor.findById(monitorId);
    if (!monitor) {
      return {
        executed: false,
        skipped: true,
        reason: 'DELETED',
        monitor: null,
        checkResult: null
      };
    }

    if (!monitor.isActive) {
      return {
        executed: false,
        skipped: true,
        reason: 'PAUSED',
        monitor,
        checkResult: null
      };
    }

    const startedAt = performance.now();
    const checkedAt = new Date();
    const expectedCodes =
      Array.isArray(monitor.expectedStatusCodes) && monitor.expectedStatusCodes.length > 0
        ? monitor.expectedStatusCodes
        : [...DEFAULT_EXPECTED_STATUS_CODES];

    let status = MONITOR_STATUSES.DOWN;
    let statusCode = null;
    let responseTimeMs = 0;
    let errorCategory = null;
    let errorMessage = null;

    try {
      const response = await executeSafeHttpRequest({
        ...(options.httpClientOptions || {}),
        url: monitor.url,
        method: monitor.method || 'GET',
        headers: normalizeHeadersObject(monitor.headers),
        body: monitor.body,
        timeoutMs: monitor.timeoutMs ?? DEFAULT_MONITOR_TIMEOUT_MS
      });

      statusCode = response.statusCode;
      responseTimeMs = response.responseTimeMs;

      if (expectedCodes.includes(statusCode)) {
        status = MONITOR_STATUSES.UP;
      } else {
        status = MONITOR_STATUSES.DOWN;
        errorCategory = CHECK_ERROR_CATEGORIES.HTTP_STATUS_MISMATCH;
        errorMessage = `Expected status [${expectedCodes.join(', ')}] but received ${statusCode}`;
      }
    } catch (err) {
      status = MONITOR_STATUSES.DOWN;
      statusCode = null;
      responseTimeMs = Math.max(0, Math.round(performance.now() - startedAt));
      errorCategory =
        err instanceof SsrfError ? err.category : CHECK_ERROR_CATEGORIES.UNKNOWN_ERROR;
      errorMessage = String(err?.message || 'Health check failed').slice(0, 500);

      logger.warn('Monitor health check failed', {
        monitorId,
        errorCategory
      });
    }

    const monitorUpdate =
      status === MONITOR_STATUSES.UP
        ? {
            $set: {
              lastStatus: status,
              lastCheckAt: checkedAt,
              lastResponseTimeMs: responseTimeMs,
              lastStatusCode: statusCode,
              consecutiveFailures: 0
            }
          }
        : {
            $set: {
              lastStatus: status,
              lastCheckAt: checkedAt,
              lastResponseTimeMs: responseTimeMs,
              lastStatusCode: statusCode
            },
            $inc: { consecutiveFailures: 1 }
          };

    const updatedMonitor = await Monitor.findOneAndUpdate(
      { _id: monitor._id, userId: monitor.userId },
      monitorUpdate,
      { returnDocument: 'after' }
    );

    // If the monitor was deleted while the HTTP request was in flight, avoid leaving an orphaned CheckResult
    if (!updatedMonitor) {
      return {
        executed: false,
        skipped: true,
        reason: 'DELETED',
        monitor: null,
        checkResult: null
      };
    }

    const checkResult = await CheckResult.create({
      monitorId: updatedMonitor._id,
      userId: updatedMonitor.userId,
      status,
      statusCode,
      responseTimeMs,
      errorCategory,
      errorMessage,
      checkedAt
    });

    const incidentResult = await processCheckIncident({
      monitor: updatedMonitor,
      checkResult
    });

    return {
      executed: true,
      skipped: false,
      reason: null,
      monitor: updatedMonitor,
      checkResult,
      incident: incidentResult.incident,
      incidentAction: incidentResult.action
    };
  } finally {
    inFlightMonitorChecks.delete(monitorId);
  }
}
