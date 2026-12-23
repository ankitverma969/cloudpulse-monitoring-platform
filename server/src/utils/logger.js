/* eslint-disable no-console */
function shouldLog() {
  return process.env.NODE_ENV !== 'test' || process.env.LOG_IN_TESTS === 'true';
}

function formatPayload(level, message, meta) {
  const timestamp = new Date().toISOString();
  if (meta !== undefined) {
    return `[${timestamp}] ${level.toUpperCase()}: ${message} ${JSON.stringify(meta)}`;
  }
  return `[${timestamp}] ${level.toUpperCase()}: ${message}`;
}

export const logger = Object.freeze({
  info(message, meta) {
    if (shouldLog()) {
      console.info(formatPayload('info', message, meta));
    }
  },
  warn(message, meta) {
    if (shouldLog()) {
      console.warn(formatPayload('warn', message, meta));
    }
  },
  error(message, meta) {
    if (shouldLog()) {
      console.error(formatPayload('error', message, meta));
    }
  }
});
