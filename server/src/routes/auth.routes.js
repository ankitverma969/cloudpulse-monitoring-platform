import { Router } from 'express';
import { createAuthController } from '../controllers/auth.controller.js';
import { authenticateToken } from '../middleware/auth.js';
import { verifyCsrfProtection } from '../middleware/csrf.js';
import { createAuthRateLimiters } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';
import {
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema
} from '../validators/auth.validator.js';

export function createAuthRouter(config) {
  const router = Router();
  const controller = createAuthController(config);
  const { registerLimiter, loginLimiter, refreshLimiter } = createAuthRateLimiters(config);
  const csrfProtection = verifyCsrfProtection(config);
  const requireAuth = authenticateToken(config);

  router.post(
    '/register',
    registerLimiter,
    validateRequest({ body: registerSchema }),
    controller.register
  );
  router.post('/login', loginLimiter, validateRequest({ body: loginSchema }), controller.login);
  router.post(
    '/refresh',
    refreshLimiter,
    csrfProtection,
    validateRequest({ body: refreshSchema }),
    controller.refresh
  );
  router.post(
    '/logout',
    csrfProtection,
    validateRequest({ body: logoutSchema }),
    controller.logout
  );
  router.get('/me', requireAuth, controller.me);

  return router;
}
