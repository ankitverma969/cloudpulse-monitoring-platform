# CloudPulse API Reference

All API routes are mounted under `/api`.

## Response & Error Envelopes

### Success Response

```json
{
  "success": true,
  "data": {}
}
```

### Error Response

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [{ "field": "url", "message": "Target URL is required" }]
  }
}
```

Common HTTP status codes: `400` (`VALIDATION_ERROR` / `BAD_REQUEST`), `401` (`UNAUTHORIZED`), `403` (`CSRF_*` / `CORS_ORIGIN_DENIED`), `404` (`NOT_FOUND`), `409` (`CONFLICT`), `429` (`RATE_LIMIT_EXCEEDED`), `500` (`INTERNAL_ERROR`).

---

## 1. Health

### `GET /api/health`

- **Auth:** Public.
- **Response (`200`):**

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "environment": "development",
    "database": "connected",
    "timestamp": "2026-12-23T12:00:00.000Z"
  }
}
```

---

## 2. Authentication (`/api/auth`)

### `POST /api/auth/register`

- **Auth:** Public (rate-limited).
- **Body:** `{ "name": "Alice", "email": "alice@example.com", "password": "Password123!" }`
- **Response (`201`):** Sets `HttpOnly` refresh cookie (`cloudpulse_refresh_token`) and CSRF cookie (`cloudpulse_csrf_token`), and returns `{ "user": {...}, "accessToken": "...", "csrfToken": "..." }`.

### `POST /api/auth/login`

- **Auth:** Public (rate-limited).
- **Body:** `{ "email": "alice@example.com", "password": "Password123!" }`
- **Response (`200`):** Sets auth cookies and returns `{ "user": {...}, "accessToken": "...", "csrfToken": "..." }`.

### `POST /api/auth/refresh`

- **Auth:** `cloudpulse_refresh_token` cookie + CSRF validation (`Origin`/`Referer` allowlist + `X-CSRF-Token` double-submit or `X-Requested-With`), rate-limited.
- **Response (`200`):** Rotates refresh session, updates cookies, and returns `{ "user": {...}, "accessToken": "...", "csrfToken": "..." }`.

### `POST /api/auth/logout`

- **Auth:** `cloudpulse_refresh_token` cookie + CSRF validation.
- **Response (`200`):** Revokes refresh session, clears cookies, and returns `{ "success": true, "message": "Logged out successfully" }`.

### `GET /api/auth/me`

- **Auth:** `Authorization: Bearer <accessToken>`.
- **Response (`200`):** `{ "success": true, "data": { "user": { ... } } }`.

---

## 3. Monitors (`/api/monitors`)

All monitor endpoints require `Authorization: Bearer <accessToken>` and enforce ownership (`req.user.id`). Nonexistent or non-owned monitor IDs return `404`.

### `POST /api/monitors`

- **Body:**
  - `name` (string, `1..120`, required)
  - `url` (valid `http://` or `https://` URL without credentials, SSRF-validated, required)
  - `method` (`GET` | `POST` | `HEAD`, default `GET`)
  - `expectedStatusCodes` (int array `100..599`, `1..20` items, default `[200]`)
  - `intervalMinutes` (int `1..1440`, default `5`)
  - `timeoutMs` (int `1000..60000`, default `10000`)
  - `headers` (string map; `Authorization`, `Cookie`, `Host`, `Proxy-Authorization` blocked)
  - `body` (string <= `16384` chars or `null`)
  - `isActive` (boolean, default `true`)
- **Response (`201`):** Executes an immediate SSRF-safe check and returns `{ "monitor": {...}, "immediateCheck": {...} }`.

### `GET /api/monitors`

- **Query Params:** `page` (`>= 1`, default `1`), `limit` (`1..100`, default `20`), `isActive` (`true` | `false`), `status` (`UP` | `DOWN`), `search` (string <= `100`), `sortBy` (`createdAt` | `updatedAt` | `name` | `lastCheckAt` | `lastStatus`), `sortOrder` (`asc` | `desc`).
- **Response (`200`):** `{ "monitors": [...], "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1, "hasNextPage": false, "hasPrevPage": false } }`.

### `GET /api/monitors/:id`

- **Response (`200`):** `{ "monitor": { ... } }`.

### `PATCH /api/monitors/:id`

- **Body:** Partial monitor fields (at least one field required; changing `url` re-runs SSRF validation).
- **Response (`200`):** `{ "monitor": { ... } }`.

### `PATCH /api/monitors/:id/pause` & `PATCH /api/monitors/:id/resume`

- **Response (`200`):** `{ "monitor": { ... } }` with `isActive: false` or `true`.

### `DELETE /api/monitors/:id`

- **Response (`200`):** Deletes the monitor and its `CheckResult` documents (preserving `Incident` records), returning `{ "success": true, "message": "Monitor deleted successfully", "data": { "id": "...", "deletedCheckResultsCount": 12 } }`.

---

## 4. Dashboard & Check History

### `GET /api/dashboard`

- **Auth:** Required.
- **Query Params:** `range` (`24h` | `7d` | `30d`, default `24h`), `from` (ISO date), `to` (ISO date), `bucket` (`hour` | `day`), `monitorId` (ObjectId), `recentIncidentsLimit` (`1..50`, default `5`), `recentChecksLimit` (`1..50`, default `10`).
- **Response (`200`):**

```json
{
  "success": true,
  "data": {
    "overview": {
      "monitors": { "total": 3, "up": 2, "down": 1, "pending": 0, "active": 3, "paused": 0 },
      "checks": { "total": 20, "up": 18, "down": 2 },
      "uptimePercentage": 90,
      "avgResponseTimeMs": 185,
      "window": {
        "from": "...",
        "to": "...",
        "retentionDays": 30,
        "historyTruncatedByRetention": false
      }
    },
    "uptimeTrends": { "bucketUnit": "hour", "window": {}, "points": [] },
    "responseTimeTrends": { "bucketUnit": "hour", "window": {}, "points": [] },
    "incidentSummary": {
      "openCount": 1,
      "resolvedCount": 2,
      "totalCount": 3,
      "recentIncidents": []
    },
    "recentChecks": []
  }
}
```

### `GET /api/checks` & `GET /api/monitors/:id/checks`

- **Auth:** Required.
- **Query Params:** `page` (`>= 1`, default `1`), `limit` (`1..100`, default `20`), `monitorId` (on `/api/checks`), `status` (`UP` | `DOWN`), `range` (`24h` | `7d` | `30d`), `from`, `to`.
- **Response (`200`):** `{ "checks": [...], "pagination": {...}, "retention": { "retentionDays": 30, "historyTruncatedByRetention": false } }`. Ordered by `{ checkedAt: -1, _id: -1 }`.

---

## 5. Incidents (`/api/incidents`)

### `GET /api/incidents`

- **Auth:** Required.
- **Query Params:** `page` (`>= 1`, default `1`), `limit` (`1..100`, default `20`), `status` (`OPEN` | `RESOLVED`), `monitorId` (ObjectId), `from`, `to`.
- **Response (`200`):** `{ "incidents": [...], "pagination": {...} }` ordered by `{ startedAt: -1, _id: -1 }`.

### `GET /api/incidents/:id`

- **Auth:** Required.
- **Response (`200`):** `{ "incident": { "id": "...", "monitor": { "id": "...", "name": "...", "url": "..." }, "status": "OPEN", "startedAt": "...", "resolvedAt": null, "durationMs": 600000, "failureCount": 2, "failureReason": "...", "lastFailureStatusCode": 503, "recoveryStatusCode": null, "resolutionNote": null } }`.
