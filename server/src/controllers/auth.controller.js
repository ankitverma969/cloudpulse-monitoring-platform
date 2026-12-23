import { HTTP_STATUS } from '../config/constants.js';
import { getAuthenticatedUserId } from '../middleware/auth.js';
import * as authService from '../services/auth.service.js';
import { REFRESH_COOKIE_NAME, clearAuthCookies, setAuthCookies } from '../utils/cookies.js';

export function createAuthController(config) {
  return {
    async register(req, res) {
      const result = await authService.registerUser(req.body, config);
      setAuthCookies(res, result.refreshToken, result.csrfToken, config);

      res.status(HTTP_STATUS.CREATED).json({
        success: true,
        data: {
          user: result.user,
          accessToken: result.accessToken,
          csrfToken: result.csrfToken
        }
      });
    },

    async login(req, res) {
      const result = await authService.loginUser(req.body, config);
      setAuthCookies(res, result.refreshToken, result.csrfToken, config);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: {
          user: result.user,
          accessToken: result.accessToken,
          csrfToken: result.csrfToken
        }
      });
    },

    async refresh(req, res) {
      const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
      try {
        const result = await authService.refreshAuthSession(rawRefreshToken, config);
        setAuthCookies(res, result.refreshToken, result.csrfToken, config);

        res.status(HTTP_STATUS.OK).json({
          success: true,
          data: {
            user: result.user,
            accessToken: result.accessToken,
            csrfToken: result.csrfToken
          }
        });
      } catch (err) {
        clearAuthCookies(res, config);
        throw err;
      }
    },

    async logout(req, res) {
      const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
      try {
        await authService.logoutSession(rawRefreshToken);
      } finally {
        clearAuthCookies(res, config);
      }

      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Logged out successfully'
      });
    },

    async me(req, res) {
      const userId = getAuthenticatedUserId(req);
      const user = await authService.getCurrentUser(userId);

      res.status(HTTP_STATUS.OK).json({
        success: true,
        data: { user }
      });
    }
  };
}
