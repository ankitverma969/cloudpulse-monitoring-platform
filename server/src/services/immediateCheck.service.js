import { executeMonitorCheck } from './checkExecution.service.js';

/**
 * Execute one immediate SSRF-safe health check upon monitor creation by delegating
 * to the reusable checkExecution service while preserving the Task 7 return contract.
 *
 * @param {import('mongoose').Document} monitor
 * @param {{ httpClientOptions?: object }} [options]
 */
export async function runImmediateCheck(monitor, options = {}) {
  const result = await executeMonitorCheck(monitor, options);
  if (!result.executed) {
    return null;
  }

  return {
    monitor: result.monitor,
    checkResult: result.checkResult
  };
}
