import { CheckResult, Monitor } from '../models/index.js';
import { ApiError } from '../utils/apiError.js';
import { buildPaginationMeta, getPaginationParams } from '../utils/pagination.js';
import { sanitizeRequestHeaders, validateResolvedTarget } from '../utils/ssrf.js';
import { runImmediateCheck } from './immediateCheck.service.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function createMonitor(userId, payload, options = {}) {
  await validateResolvedTarget(payload.url, options.ssrfOptions);
  const sanitizedHeaders = sanitizeRequestHeaders(payload.headers);

  const monitor = await Monitor.create({
    userId,
    name: payload.name,
    url: payload.url,
    method: payload.method,
    expectedStatusCodes: payload.expectedStatusCodes,
    intervalMinutes: payload.intervalMinutes,
    timeoutMs: payload.timeoutMs,
    headers: sanitizedHeaders,
    body: payload.body ?? null,
    isActive: payload.isActive ?? true
  });

  const immediateResult = await runImmediateCheck(monitor, {
    httpClientOptions: options.httpClientOptions
  });

  return {
    monitor: immediateResult ? immediateResult.monitor : monitor,
    immediateCheck: immediateResult ? immediateResult.checkResult : null
  };
}

export async function listMonitors(userId, query = {}) {
  const { page, limit, skip } = getPaginationParams({
    page: query.page,
    limit: query.limit
  });

  const filter = { userId };

  if (query.isActive !== undefined) {
    filter.isActive = query.isActive;
  }
  if (query.status !== undefined) {
    filter.lastStatus = query.status;
  }
  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: pattern }, { url: pattern }];
  }

  const sortField = query.sortBy || 'createdAt';
  const sortDirection = query.sortOrder === 'asc' ? 1 : -1;
  const sort = { [sortField]: sortDirection, _id: -1 };

  const [monitors, total] = await Promise.all([
    Monitor.find(filter).sort(sort).skip(skip).limit(limit),
    Monitor.countDocuments(filter)
  ]);

  return {
    monitors,
    pagination: buildPaginationMeta({ page, limit, total })
  };
}

export async function getMonitorById(userId, monitorId) {
  const monitor = await Monitor.findOne({ _id: monitorId, userId });
  if (!monitor) {
    throw ApiError.notFound('Monitor not found');
  }
  return monitor;
}

export async function updateMonitor(userId, monitorId, updates, options = {}) {
  const existing = await Monitor.findOne({ _id: monitorId, userId });
  if (!existing) {
    throw ApiError.notFound('Monitor not found');
  }

  const fieldsToUpdate = {};

  if (updates.url !== undefined) {
    await validateResolvedTarget(updates.url, options.ssrfOptions);
    fieldsToUpdate.url = updates.url;
  }
  if (updates.headers !== undefined) {
    fieldsToUpdate.headers = sanitizeRequestHeaders(updates.headers);
  }
  if (updates.name !== undefined) {
    fieldsToUpdate.name = updates.name;
  }
  if (updates.method !== undefined) {
    fieldsToUpdate.method = updates.method;
  }
  if (updates.expectedStatusCodes !== undefined) {
    fieldsToUpdate.expectedStatusCodes = updates.expectedStatusCodes;
  }
  if (updates.intervalMinutes !== undefined) {
    fieldsToUpdate.intervalMinutes = updates.intervalMinutes;
  }
  if (updates.timeoutMs !== undefined) {
    fieldsToUpdate.timeoutMs = updates.timeoutMs;
  }
  if (updates.body !== undefined) {
    fieldsToUpdate.body = updates.body;
  }
  if (updates.isActive !== undefined) {
    fieldsToUpdate.isActive = updates.isActive;
  }

  const updated = await Monitor.findOneAndUpdate(
    { _id: monitorId, userId },
    { $set: fieldsToUpdate },
    { returnDocument: 'after', runValidators: true }
  );

  if (!updated) {
    throw ApiError.notFound('Monitor not found');
  }

  return updated;
}

export async function pauseMonitor(userId, monitorId) {
  const monitor = await Monitor.findOneAndUpdate(
    { _id: monitorId, userId },
    { $set: { isActive: false } },
    { returnDocument: 'after' }
  );
  if (!monitor) {
    throw ApiError.notFound('Monitor not found');
  }
  return monitor;
}

export async function resumeMonitor(userId, monitorId) {
  const monitor = await Monitor.findOneAndUpdate(
    { _id: monitorId, userId },
    { $set: { isActive: true } },
    { returnDocument: 'after' }
  );
  if (!monitor) {
    throw ApiError.notFound('Monitor not found');
  }
  return monitor;
}

/**
 * Delete a user-owned monitor and remove its high-volume CheckResult history.
 * Deliberately preserves Incident documents for historical outage and SLA auditability.
 */
export async function deleteMonitor(userId, monitorId) {
  const deletedMonitor = await Monitor.findOneAndDelete({ _id: monitorId, userId });
  if (!deletedMonitor) {
    throw ApiError.notFound('Monitor not found');
  }

  const checkDeletion = await CheckResult.deleteMany({
    monitorId: deletedMonitor._id,
    userId
  });

  return {
    id: String(deletedMonitor._id),
    deletedCheckResultsCount: checkDeletion.deletedCount || 0
  };
}
