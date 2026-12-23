import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHUTDOWN_TIMEOUT_MS } from './config/constants.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { monitorScheduler } from './jobs/monitor.scheduler.js';
import { logger } from './utils/logger.js';

export function createServerLifecycle({
  config = env,
  connectDb = connectDatabase,
  disconnectDb = disconnectDatabase,
  appFactory = createApp,
  scheduler = monitorScheduler,
  exit = process.exit,
  shutdownTimeoutMs = SHUTDOWN_TIMEOUT_MS
} = {}) {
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
      exit(1);
    }, shutdownTimeoutMs);
    forceExitTimer.unref?.();

    try {
      if (httpServer) {
        await new Promise((resolveClose, rejectClose) => {
          httpServer.close((err) => {
            if (err) {
              rejectClose(err);
              return;
            }
            resolveClose();
          });
        });
      }

      await scheduler.stop({ waitForInFlight: true, timeoutMs: shutdownTimeoutMs });
      await disconnectDb();
      clearTimeout(forceExitTimer);
      exit(exitCode);
    } catch (err) {
      logger.error('Error during shutdown', { message: err?.message });
      clearTimeout(forceExitTimer);
      exit(1);
    }
  }

  async function start() {
    await connectDb(config.mongodbUri);

    const app = appFactory(config);
    let listeningServer;
    await new Promise((resolveListen) => {
      listeningServer = app.listen(config.port, () => {
        logger.info('CloudPulse server listening', {
          port: config.port,
          environment: config.nodeEnv
        });
        resolveListen();
      });
    });
    httpServer = listeningServer;

    scheduler.start();
    return httpServer;
  }

  return { start, shutdown };
}

const isMainModule =
  Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const lifecycle = createServerLifecycle();

  process.on('SIGTERM', () => {
    void lifecycle.shutdown('SIGTERM', 0);
  });
  process.on('SIGINT', () => {
    void lifecycle.shutdown('SIGINT', 0);
  });
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', {
      message: reason instanceof Error ? reason.message : String(reason)
    });
    void lifecycle.shutdown('unhandledRejection', 1);
  });
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', { message: err?.message });
    void lifecycle.shutdown('uncaughtException', 1);
  });

  lifecycle.start().catch((err) => {
    logger.error('Failed to start server', { message: err?.message });
    process.exit(1);
  });
}
