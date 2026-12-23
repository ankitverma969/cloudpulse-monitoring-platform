import cron from 'node-cron';
import { SHUTDOWN_TIMEOUT_MS } from '../config/constants.js';
import { DEFAULT_MONITOR_INTERVAL_MINUTES } from '../models/constants.js';
import { Monitor } from '../models/index.js';
import { logger } from '../utils/logger.js';
import { executeMonitorCheck } from '../services/checkExecution.service.js';

export const DEFAULT_SCHEDULER_CRON = '* * * * *';
export const DEFAULT_BATCH_SIZE = 100;
export const DEFAULT_CHECK_CONCURRENCY = 10;
export const SCHEDULE_JITTER_TOLERANCE_MS = 10000;

export function isMonitorDue(monitor, now = new Date()) {
  if (!monitor || !monitor.isActive) {
    return false;
  }

  if (!monitor.lastCheckAt) {
    return true;
  }

  const lastCheckMs = new Date(monitor.lastCheckAt).getTime();
  if (Number.isNaN(lastCheckMs)) {
    return true;
  }

  const intervalMinutes = monitor.intervalMinutes || DEFAULT_MONITOR_INTERVAL_MINUTES;
  const intervalMs = intervalMinutes * 60 * 1000;
  const toleranceMs = Math.min(SCHEDULE_JITTER_TOLERANCE_MS, Math.floor(intervalMs * 0.1));

  return now.getTime() - lastCheckMs >= intervalMs - toleranceMs;
}

async function runWithConcurrency(items, concurrency, worker) {
  const safeConcurrency = Math.max(1, concurrency);
  let index = 0;

  const runners = Array.from({ length: Math.min(safeConcurrency, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index];
      index += 1;
      await worker(current);
    }
  });

  await Promise.allSettled(runners);
}

/**
 * Create a single-process node-cron scheduler that discovers active monitors in bounded batches
 * and delegates execution to executeMonitorCheck().
 *
 * Limitation: single-process only; running multiple Node instances concurrently will run
 * independent scheduler loops without distributed coordination.
 */
export function createMonitorScheduler(options = {}) {
  const cronLib = options.cron || cron;
  const cronExpression = options.cronExpression || DEFAULT_SCHEDULER_CRON;
  const batchSize = Math.max(1, options.batchSize || DEFAULT_BATCH_SIZE);
  const concurrency = Math.max(1, options.concurrency || DEFAULT_CHECK_CONCURRENCY);
  const executeCheck = options.executeCheck || executeMonitorCheck;
  const fetchMonitorBatch =
    options.fetchMonitorBatch ||
    (async (lastId, limit) => {
      const filter = lastId ? { isActive: true, _id: { $gt: lastId } } : { isActive: true };
      return Monitor.find(filter, {
        _id: 1,
        intervalMinutes: 1,
        lastCheckAt: 1,
        isActive: 1
      })
        .sort({ _id: 1 })
        .limit(limit)
        .lean();
    });

  let cronTask = null;
  let isTickRunning = false;
  let isStopping = false;
  const inFlightExecutions = new Set();

  function trackExecution(promise) {
    inFlightExecutions.add(promise);
    promise.finally(() => {
      inFlightExecutions.delete(promise);
    });
    return promise;
  }

  async function runSingleMonitor(monitor) {
    if (isStopping) {
      return;
    }

    const executionPromise = (async () => {
      try {
        await executeCheck(monitor._id);
      } catch (err) {
        logger.error('Scheduled monitor check failed', {
          monitorId: String(monitor._id),
          message: err?.message || 'Unknown check error'
        });
      }
    })();

    await trackExecution(executionPromise);
  }

  async function runTick(now = new Date()) {
    if (isTickRunning || isStopping) {
      return {
        skipped: true,
        reason: isStopping ? 'STOPPING' : 'TICK_IN_PROGRESS',
        checkedCount: 0
      };
    }

    isTickRunning = true;
    let checkedCount = 0;
    let lastId = null;

    try {
      while (!isStopping) {
        const batch = await fetchMonitorBatch(lastId, batchSize);
        if (!Array.isArray(batch) || batch.length === 0) {
          break;
        }

        lastId = batch[batch.length - 1]._id;
        const dueMonitors = batch.filter((monitor) => isMonitorDue(monitor, now));

        if (dueMonitors.length > 0 && !isStopping) {
          await runWithConcurrency(dueMonitors, concurrency, async (monitor) => {
            await runSingleMonitor(monitor);
            checkedCount += 1;
          });
        }

        if (batch.length < batchSize) {
          break;
        }
      }

      return {
        skipped: false,
        reason: null,
        checkedCount
      };
    } catch (err) {
      logger.error('Monitor scheduler tick failed', {
        message: err?.message || 'Unknown scheduler error'
      });
      return {
        skipped: false,
        reason: 'ERROR',
        checkedCount
      };
    } finally {
      isTickRunning = false;
    }
  }

  function start() {
    if (cronTask) {
      return false;
    }

    isStopping = false;
    cronTask = cronLib.schedule(
      cronExpression,
      () => {
        void runTick();
      },
      { scheduled: true }
    );
    cronTask.unref?.();

    logger.info('Monitor scheduler started', {
      cronExpression,
      batchSize,
      concurrency
    });
    return true;
  }

  async function stop({ waitForInFlight = true, timeoutMs = SHUTDOWN_TIMEOUT_MS } = {}) {
    isStopping = true;

    if (cronTask) {
      cronTask.stop?.();
      cronTask.destroy?.();
      cronTask = null;
    }

    if (waitForInFlight && inFlightExecutions.size > 0) {
      let timerId;
      const timeoutPromise = new Promise((resolve) => {
        timerId = setTimeout(resolve, timeoutMs);
        timerId.unref?.();
      });

      try {
        await Promise.race([Promise.allSettled([...inFlightExecutions]), timeoutPromise]);
      } finally {
        clearTimeout(timerId);
      }
    }

    const remainingInFlight = inFlightExecutions.size;
    isStopping = false;
    logger.info('Monitor scheduler stopped', { remainingInFlight });

    return {
      stopped: true,
      remainingInFlight
    };
  }

  function getStatus() {
    return {
      isRunning: Boolean(cronTask),
      isTickRunning,
      inFlightCount: inFlightExecutions.size
    };
  }

  return {
    start,
    stop,
    runTick,
    getStatus
  };
}

export const monitorScheduler = createMonitorScheduler();
