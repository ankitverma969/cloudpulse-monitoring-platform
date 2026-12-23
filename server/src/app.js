import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { DEFAULT_REQUEST_BODY_LIMIT } from './config/constants.js';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFoundHandler.js';
import { createApiRouter } from './routes/index.js';
import { ApiError } from './utils/apiError.js';

/**
 * Build and configure the Express application without binding a network port.
 * @param {typeof env} [config]
 * @param {{ monitorOptions?: object }} [deps]
 */
export function createApp(config = env, deps = {}) {
  const app = express();

  app.disable('x-powered-by');

  if (config.isProduction) {
    app.set('trust proxy', 1);
  }

  app.use(helmet());
  app.use(
    cors({
      origin(requestOrigin, callback) {
        if (!requestOrigin || config.corsOrigins.includes(requestOrigin)) {
          callback(null, true);
          return;
        }
        callback(ApiError.forbidden('Origin not allowed by CORS policy', 'CORS_ORIGIN_DENIED'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Requested-With']
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: DEFAULT_REQUEST_BODY_LIMIT }));
  app.use(express.urlencoded({ extended: false, limit: DEFAULT_REQUEST_BODY_LIMIT }));

  app.use('/api', createApiRouter(config, deps));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
