# CloudPulse — Complete API Endpoint Inventory

**Branch:** `code0/qa/api-endpoint-15min-validation`
**Base Path:** `/api` (mounted in `server/src/app.js` via `createApiRouter`)
**Total Discovered Endpoints:** `18`

---

## Global Middleware & Security Pipeline (`server/src/app.js`)

1. `app.disable('x-powered-by')`
2. `app.set('trust proxy', 1)` (production only)
3. `helmet()` security headers
4. `cors({ origin, credentials: true, methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'], allowedHeaders: ['Content-Type','Authorization','X-CSRF-Token','X-Requested-With'] })`
5. `cookieParser()`
6. `express.json({ limit: '100kb' })` and `express.urlencoded({ extended: false, limit: '100kb' })`
7. Route-specific rate limiting, CSRF verification, JWT Bearer auth, and Zod validation
8. `notFoundHandler` (`404 NOT_FOUND`) and centralized `errorHandler`

---

## Endpoint Inventory

### 1. Health (`server/src/routes/health.routes.js`)

| #   | Method | Full Path     | Auth   | Middleware / Validation | Supported Extras                                     |
| --- | ------ | ------------- | ------ | ----------------------- | ---------------------------------------------------- |
| 1   | `GET`  | `/api/health` | Public | None                    | `HEAD` (Express default for `GET`), `OPTIONS` (CORS) |

### 2. Authentication (`server/src/routes/auth.routes.js`)

| #   | Method | Full Path            | Auth                                         | Middleware / Validation                                                              |
| --- | ------ | -------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------ |
| 2   | `POST` | `/api/auth/register` | Public                                       | `registerLimiter`, `validateRequest({ body: registerSchema })`                       |
| 3   | `POST` | `/api/auth/login`    | Public                                       | `loginLimiter`, `validateRequest({ body: loginSchema })`                             |
| 4   | `POST` | `/api/auth/refresh`  | `cloudpulse_refresh_token` cookie            | `refreshLimiter`, `verifyCsrfProtection`, `validateRequest({ body: refreshSchema })` |
| 5   | `POST` | `/api/auth/logout`   | `cloudpulse_refresh_token` cookie (optional) | `verifyCsrfProtection`, `validateRequest({ body: logoutSchema })`                    |
| 6   | `GET`  | `/api/auth/me`       | Bearer JWT (`authenticateToken`)             | `HEAD` (Express default for `GET`)                                                   |

### 3. Monitors (`server/src/routes/monitor.routes.js`)

All monitor routes enforce `router.use(authenticateToken(config))` and scope queries to `req.user.id`.

| #   | Method   | Full Path                  | Validation                                                         | Purpose                                                                                          |
| --- | -------- | -------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| 7   | `POST`   | `/api/monitors`            | `createMonitorSchema` (body)                                       | Create monitor + run immediate SSRF-safe check                                                   |
| 8   | `GET`    | `/api/monitors`            | `listMonitorsQuerySchema` (query)                                  | Paginated list (`page`, `limit`, `isActive`, `status`, `search`, `sortBy`, `sortOrder`) + `HEAD` |
| 9   | `GET`    | `/api/monitors/:id/checks` | `monitorIdParamSchema` (params), `checkHistoryQuerySchema` (query) | Paginated check history for a single owned monitor + `HEAD`                                      |
| 10  | `GET`    | `/api/monitors/:id`        | `monitorIdParamSchema` (params)                                    | Fetch single owned monitor + `HEAD`                                                              |
| 11  | `PATCH`  | `/api/monitors/:id`        | `monitorIdParamSchema` (params), `updateMonitorSchema` (body)      | Partial update of owned monitor (re-validates URL/headers if changed)                            |
| 12  | `PATCH`  | `/api/monitors/:id/pause`  | `monitorIdParamSchema` (params)                                    | Set `isActive: false`                                                                            |
| 13  | `PATCH`  | `/api/monitors/:id/resume` | `monitorIdParamSchema` (params)                                    | Set `isActive: true`                                                                             |
| 14  | `DELETE` | `/api/monitors/:id`        | `monitorIdParamSchema` (params)                                    | Delete owned monitor + its `CheckResult` history (preserves `Incident` audit trail)              |

### 4. Dashboard (`server/src/routes/dashboard.routes.js`)

| #   | Method | Full Path        | Auth                                   | Validation                                                                                                                  |
| --- | ------ | ---------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 15  | `GET`  | `/api/dashboard` | Bearer JWT (`router.use(requireAuth)`) | `dashboardQuerySchema` (`range`, `from`, `to`, `bucket`, `monitorId`, `recentIncidentsLimit`, `recentChecksLimit`) + `HEAD` |

### 5. Check History (`server/src/routes/check.routes.js`)

| #   | Method | Full Path     | Auth                                   | Validation                                                                                         |
| --- | ------ | ------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 16  | `GET`  | `/api/checks` | Bearer JWT (`router.use(requireAuth)`) | `checkHistoryQuerySchema` (`page`, `limit`, `monitorId`, `status`, `range`, `from`, `to`) + `HEAD` |

### 6. Incidents (`server/src/routes/incident.routes.js`)

| #   | Method | Full Path            | Auth                                   | Validation                                                                                 |
| --- | ------ | -------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------ |
| 17  | `GET`  | `/api/incidents`     | Bearer JWT (`router.use(requireAuth)`) | `listIncidentsQuerySchema` (`page`, `limit`, `status`, `monitorId`, `from`, `to`) + `HEAD` |
| 18  | `GET`  | `/api/incidents/:id` | Bearer JWT (`router.use(requireAuth)`) | `incidentIdParamSchema` (`id`) + `HEAD`                                                    |
