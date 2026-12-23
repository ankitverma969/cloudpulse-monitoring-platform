# CloudPulse System Architecture

CloudPulse is structured as an npm workspace monorepo (`server` + `client`) using strict ES module JavaScript.

## High-Level Architecture

```mermaid
flowchart LR
  User["Browser (React + Vite SPA)"] -->|"Bearer Access Token (Memory) + HttpOnly Refresh Cookie"| API["Express API (/api/*)"]
  API --> Auth["Auth & CSRF Middleware"]
  Auth --> Controllers["Thin Controllers + Zod Validators"]
  Controllers --> Services["Domain Services (monitor, checkExecution, incident, analytics)"]
  Services --> Mongo[("MongoDB Atlas / Mongoose")]
  Scheduler["node-cron Scheduler (* * * * *)"] -->|"Bounded Batches (100)"| CheckExec["executeMonitorCheck()"]
  CheckExec --> SSRF["SSRF-Safe HTTP Client (DNS Pin + Redirect Validation)"]
  SSRF --> Target["External HTTP/HTTPS Endpoints"]
  CheckExec --> Services
```

---

## Folder Responsibilities

### Backend (`server/src/`)

- **`config/`**: Centralized Zod environment validation (`env.js`), application constants (`constants.js`), and Mongoose connection lifecycle (`database.js`).
- **`models/`**: Mongoose schemas (`User`, `Monitor`, `CheckResult`, `Incident`, `RefreshSession`) and indexes.
- **`validators/`**: Zod schemas for request `params`, `query`, and `body`.
- **`middleware/`**: JWT authentication (`auth.js`), CSRF verification (`csrf.js`), auth rate limiting (`rateLimit.js`), Zod validation (`validate.js`), `notFoundHandler`, and centralized `errorHandler`.
- **`controllers/`**: Thin Express handlers extracting `req.user.id` and `req.validated` inputs and returning standard JSON envelopes.
- **`services/`**:
  - `auth.service.js`: Registration, login, refresh rotation + reuse detection, logout, current user.
  - `monitor.service.js`: Ownership-scoped monitor CRUD, pause/resume, and deletion policy.
  - `immediateCheck.service.js` & `checkExecution.service.js`: Reusable SSRF-safe check execution, `inFlightMonitorChecks` lock, `CheckResult` persistence, and `Monitor` status updates.
  - `incident.service.js`: Idempotent incident opening (`consecutiveFailures >= 2`), recovery resolution, and paginated incident queries.
  - `analytics.service.js`, `history.service.js`, `dashboard.service.js`: MongoDB aggregation pipelines for overview metrics, UTC trend buckets, check history, and dashboard composition.
- **`jobs/`**: `monitor.scheduler.js` (`node-cron` master tick, bounded keyset pagination, bounded worker concurrency, graceful stop).
- **`utils/`**: `ssrf/` pipeline (`urlValidator`, `ipClassifier`, `dnsResolver`, `safeHttpClient`, `errors`), `jwt.js`, `cookies.js`, `pagination.js`, `apiError.js`, `logger.js`.

### Frontend (`client/src/`)

- **`services/`**: `apiClient.js` (Axios with `withCredentials: true`, in-memory token storage, single-flight `401` refresh & retry), plus `authService`, `monitorService`, `dashboardService`, and `incidentService`.
- **`context/` & `hooks/`**: `AuthContext.jsx` and `useAuth.js`.
- **`components/`**: `AppLayout` + `Sidebar`, `ProtectedRoute` / `PublicOnlyRoute`, `MonitorForm`, `DeleteMonitorDialog`, `MonitorStatusBadges`, and native SVG `TrendLineChart`.
- **`pages/`**: `LoginPage`, `RegisterPage`, `DashboardPage`, `MonitorsPage`, `MonitorFormPage`, `MonitorDetailPage`, `IncidentsPage`, `IncidentDetailPage`, `NotFoundPage`.

---

## Core Lifecycles

### 1. Authentication & Single-Flight Refresh

1. On login/register, the server issues a `15m` JWT access token (JSON body) and sets `HttpOnly` `cloudpulse_refresh` (`7d`) + `cloudpulse_csrf` cookies.
2. The React SPA stores the access token only in `apiClient.js` module memory.
3. On any `401` response from a protected API route, `apiClient.js` queues concurrent callers onto a single `POST /api/auth/refresh` promise, rotates the refresh session server-side, updates in-memory tokens, and retries the original request once.

### 2. Monitor Creation & Scheduled Check Execution

1. `POST /api/monitors` validates inputs with Zod, checks target URL & DNS via `validateResolvedTarget()`, saves the `Monitor`, and runs `runImmediateCheck()` -> `executeMonitorCheck()`.
2. `monitorScheduler` runs every minute (`* * * * *`), fetches active monitors (`{ isActive: true, _id: { $gt: lastId } }`) in batches of `100`, checks `isMonitorDue(monitor, now)`, and runs due monitors with concurrency `10` via `executeMonitorCheck()`.
3. `executeMonitorCheck()` acquires the process-local `inFlightMonitorChecks` lock, reloads fresh `Monitor` state (skipping paused/deleted monitors), runs `executeSafeHttpRequest()`, atomically updates `Monitor` (`consecutiveFailures` reset to `0` on `UP`, `$inc: 1` on `DOWN`), creates one `CheckResult`, and invokes `processCheckIncident()`.

### 3. Incident Detection & Recovery

- `consecutiveFailures === 1`: No incident created.
- `consecutiveFailures >= 2`: `openOrUpdateIncident()` performs an atomic upsert keyed on `{ monitorId, status: 'OPEN' }` protected by MongoDB's partial unique index, handling `E11000` races safely.
- First `UP` check: `resolveOpenIncident()` atomically transitions the `OPEN` incident to `RESOLVED` with `resolvedAt`, `recoveryStatusCode`, and `resolutionNote`.

---

## MongoDB Relationships, Indexes & Retention

- **`User`**: Unique normalized `email` index.
- **`Monitor`**: `{ userId, isActive }`, `{ userId, name }`, `{ isActive }`.
- **`CheckResult`**: `{ monitorId, checkedAt: -1 }`, `{ userId, checkedAt: -1 }`, and a **30-day TTL index** `{ checkedAt: 1 }` (`expireAfterSeconds: 2592000`).
- **`Incident`**: Partial unique index `{ monitorId: 1, status: 1 }` where `status: 'OPEN'`; `{ userId, status }`; `{ userId, startedAt: -1 }`.
- **`RefreshSession`**: Unique `tokenHash`, `{ userId, revokedAt }`, and TTL index on `expiresAt`.
