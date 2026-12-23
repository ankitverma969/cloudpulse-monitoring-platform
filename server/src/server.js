import { SHUTDOWN_TIMEOUT_MS } from './config/constants.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';

let httpServer = null;
let isShuttingDown = false;

async function shutdown(signal, exitCode = 0) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  logger.info('Shutting down server', { signal });

  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out; forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExitTimer.unref();

  try {
    if (httpServer) {
      await new Promise((resolve, reject) => {
        httpServer.close((err) => {
          if (err) {
            reject(err);
            return;
          }
          resolve();
        });
      });
    }
    await disconnectDatabase();
    clearTimeout(forceExitTimer);
    process.exit(exitCode);
  } catch (err) {
    logger.error('Error during shutdown', { message: err?.message });
    clearTimeout(forceExitTimer);
    process.exit(1);
  }
}

async function startServer() {
  await connectDatabase(env.mongodbUri);

  const app = createApp(env);
  httpServer = app.listen(env.port, () => {
    logger.info('CloudPulse server listening', {
      port: env.port,
      environment: env.nodeEnv
    });
  });

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM', 0);
  });
  process.on('SIGINT', () => {
    void shutdown('SIGINT', 0);
  });
}

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', {
    message: reason instanceof Error ? reason.message : String(reason)
  });
  void shutdown('unhandledRejection', 1);
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception', { message: err?.message });
  void shutdown('uncaughtException', 1);
});

startServer().catch((err) => {
  logger.error('Failed to start server', { message: err?.message });
  process.exit(1);
});
