# CloudPulse — Cloud Infrastructure & API Reliability Monitoring Platform

CloudPulse is a full-stack **MERN** (MongoDB, Express.js, React, Node.js) API reliability and uptime monitoring platform built strictly with **JavaScript ES modules** (`.js` / `.jsx`) and **plain custom CSS**. It helps developers and teams monitor HTTP/HTTPS endpoints, inspect latency and uptime trends, and automatically track outages from detection through recovery.

---

## Key Features & Core Workflows

- **Authentication & Session Security:** User registration and login with `bcryptjs` password hashing, short-lived JWT access tokens (`15m`) kept in memory on the frontend, `HttpOnly` refresh cookies (`7d`) with server-side `RefreshSession` SHA-256 hashing, token rotation + reuse detection, CSRF protection, and in-memory auth rate limiting.
- **Monitor CRUD & Immediate Checks:** Create, list, filter, search, edit, pause, resume, and delete HTTP/HTTPS monitors with strict user-ownership isolation (`userId`). Creating a monitor executes an immediate SSRF-safe health check.
- **SSRF-Safe Health Checks:** Validates URLs, blocks localhost/metadata hostnames and non-HTTP administrative ports, resolves all `A`/`AAAA` records, blocks private/reserved IPv4 & IPv6 ranges (including IPv4-mapped IPv6), pins the validated IP to the socket while preserving `Host` and TLS SNI, manually revalidates up to `2` redirect hops, and enforces configurable timeouts and a `1 MiB` response-size limit.
- **Automated Scheduling & Concurrency Control:** Single-process `node-cron` scheduler (`* * * * *`) queries active monitors in bounded keyset-paginated batches (`100` per batch, `10` concurrent checks) and prevents overlapping ticks or per-monitor concurrent checks.
- **Incident Lifecycle:** Automatically opens an `OPEN` incident after **2 consecutive failed checks** (enforced by a MongoDB partial unique index preventing duplicate `OPEN` incidents per monitor) and automatically resolves it on the first `UP` check.
- **Dashboard, Native SVG Charts & History:** Aggregated uptime percentage, average response time, UTC-bucketed native SVG trend charts (preserving `null` gaps rather than fabricating `100%`), recent check activity, and paginated check/incident histories.

---

## Technology Stack

- **Backend:** Node.js (ES modules), Express.js, Mongoose, MongoDB Atlas (primary) / MongoDB, Zod, `node-cron`, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `cookie-parser`, `express-rate-limit`
- **Frontend:** React 19, Vite, React Router, Axios, plain custom CSS with CSS custom properties
- **Quality & Testing:** Vitest, Supertest, `mongodb-memory-server`, React Testing Library, ESLint, Prettier

---

## Project Structure

```text
cloudpulse-monitoring-platform/
├── client/                  # React + Vite frontend (@cloudpulse/client)
│   ├── src/
│   │   ├── components/      # Layout, auth route guards, monitor forms/dialogs, SVG charts
│   │   ├── context/         # AuthContext (in-memory session state)
│   │   ├── hooks/           # useAuth hook
│   │   ├── pages/           # Login, Register, Dashboard, Monitors, MonitorForm, Detail, Incidents
│   │   ├── services/        # Axios client (401 refresh interceptor) & API service modules
│   │   └── utils/           # Date, duration, percentage, and latency formatters
│   ├── styles/              # Global custom CSS variables & shared tokens
│   └── tests/               # Vitest + React Testing Library test suites
├── server/                  # Express + Mongoose backend (@cloudpulse/server)
│   ├── src/
│   │   ├── config/          # Constants, Zod-validated env config, Mongoose connection
│   │   ├── controllers/     # Thin HTTP request/response handlers
│   │   ├── jobs/            # node-cron monitor scheduler
│   │   ├── middleware/      # Auth, CSRF, rate limiting, Zod validation, error handling
│   │   ├── models/          # User, Monitor, CheckResult, Incident, RefreshSession
│   │   ├── routes/          # /api/health, /api/auth, /api/monitors, /api/dashboard, /api/checks, /api/incidents
│   │   ├── services/        # Auth, monitor, check execution, incident, analytics, history, dashboard
│   │   ├── utils/           # ApiError, cookies, jwt, logger, pagination, SSRF protection modules
│   │   └── validators/      # Zod request schemas
│   └── tests/               # Unit & Supertest/MongoMemoryServer integration tests
├── docs/                    # API, Architecture, Security, and Implementation Reports
├── .env.example             # Environment variable template (placeholders only)
├── docker-compose.yml       # Optional local MongoDB 7 convenience container
└── package.json             # Root npm workspace scripts
```

---

## Prerequisites & Local Setup

- **Node.js** `>= 20` and **npm** `>= 10`
- **MongoDB Atlas** cluster (primary target) or local MongoDB (`docker-compose.yml` is included as an optional convenience)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` (never commit `.env` to Git):

```bash
cp .env.example .env
```

Review [`.env.example`](.env.example) and set `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `CORS_ORIGIN`.

#### Optional Local MongoDB via Docker

If you are not connecting to MongoDB Atlas during local development:

```bash
docker compose up -d
```

### 3. Run Locally

Run both the Express backend (`http://localhost:3000`) and Vite frontend (`http://localhost:5173`, proxying `/api` to `http://localhost:3000`) concurrently:

```bash
npm run dev
```

Or run each workspace individually:

```bash
npm run dev --workspace server
npm run dev --workspace client
```

---

## Workspace Scripts

All commands below match the actual scripts defined in [`package.json`](package.json), [`server/package.json`](server/package.json), and [`client/package.json`](client/package.json):

| Command                           | Purpose                                                              |
| --------------------------------- | -------------------------------------------------------------------- |
| `npm run dev`                     | Start backend and frontend dev servers concurrently                  |
| `npm test`                        | Run all server (`vitest run`) and client (`vitest run`) tests        |
| `npm run test --workspace server` | Run backend unit & integration tests                                 |
| `npm run test --workspace client` | Run frontend Vitest + React Testing Library tests                    |
| `npm run lint`                    | Run ESLint across the entire repository                              |
| `npm run format:check`            | Verify Prettier formatting across the repository                     |
| `npm run format`                  | Auto-format repository files with Prettier                           |
| `npm run build`                   | Run server ESM syntax check (`node --check`) and client `vite build` |

---

## Troubleshooting Local Development

- **Missing or invalid `.env` variables:** Ensure `.env` exists at the repository root (copied from `.env.example`) with `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `CORS_ORIGIN=http://localhost:5173`.
- **MongoDB connection failure (`Failed to connect to MongoDB`):** Verify your MongoDB Atlas IP access list and credentials in `MONGODB_URI`, or start the optional local container with `docker compose up -d` when using `mongodb://127.0.0.1:27017/cloudpulse`.
- **CORS or CSRF errors in browser:** Confirm `CORS_ORIGIN` includes `http://localhost:5173` and `COOKIE_SECURE=false`, `COOKIE_SAME_SITE=lax` for local HTTP development.
- **Port already in use (`3000` or `5173`):** Stop any lingering Node/Vite processes or update `PORT` (and `client/vite.config.js` proxy target) accordingly.

---

## Documentation

- **API Reference:** [`docs/API.md`](docs/API.md) — Implemented endpoints, query/body schemas, response envelopes, pagination, and error formats.
- **System Architecture:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Request lifecycle, auth refresh flow, scheduler, incident detection/recovery, analytics, and MongoDB indexes/TTL.
- **Security Architecture:** [`docs/SECURITY.md`](docs/SECURITY.md) — Authentication, CSRF, SSRF protection pipeline, rate limiting, and residual risks.
- **Implementation Log:** [`docs/implementation-report.md`](docs/implementation-report.md) — Task-by-task implementation record, test counts, and verification outcomes.
- **Code0 Activity Evidence:** [`docs/CODE0-ACTIVITY-REPORT.md`](docs/CODE0-ACTIVITY-REPORT.md) — Verified Code0 planning/checklist attribution and limitations.

---

## Deployment & Operational Notes

1. **MongoDB Atlas:** Provision an Atlas cluster, create a least-privilege database user, configure network access, and set `MONGODB_URI` (`mongodb+srv://...`).
2. **Backend Service:**
   - Set `NODE_ENV=production`, `PORT`, `MONGODB_URI`, strong unique `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (minimum `32` characters, non-placeholder), and explicit `CORS_ORIGIN` (comma-separated allowlist, never `*`).
   - Start command: `npm start --workspace server` (`node src/server.js`).
3. **Frontend Static Build:**
   - Set `VITE_API_BASE_URL` to your deployed backend API URL (e.g., `https://api.yourdomain.com/api`; defaults to `/api` for same-origin/proxy setups).
   - Build command: `npm run build --workspace client` (outputs static assets to `client/dist/`).
4. **Cross-Origin Cookies & HTTPS:**
   - When frontend and backend are hosted on separate domains, HTTPS is mandatory: set `COOKIE_SAME_SITE=none` and `COOKIE_SECURE=true`.
   - `COOKIE_PATH` defaults to `/api/auth` for the `HttpOnly` refresh cookie (`cloudpulse_refresh_token`), while the double-submit CSRF cookie (`cloudpulse_csrf_token`) uses `Path=/` so the SPA can read it across all frontend routes.
5. **Operational Limitations:**
   - **Single-process scheduler:** `node-cron` and `inFlightMonitorChecks` locks are process-local. Do not run multiple backend replicas simultaneously against the same database without adding distributed locking/leader election, or duplicate checks will occur.
   - **Sleeping/free-tier hosting:** Free-tier hosts that sleep idle web services will pause `node-cron` scheduled checks while asleep.
   - **30-day check history TTL:** `CheckResult` documents expire automatically after `30` days (`2,592,000` seconds) via MongoDB TTL indexing.

---

## Known Limitations & V1 / V2 Scope

- **V1 Implemented Scope:** Auth + refresh rotation, monitor CRUD + immediate check, SSRF-safe HTTP/HTTPS checks, `node-cron` scheduler, 2-failure incident creation & auto-resolution, dashboard analytics/SVG charts, and paginated check/incident histories.
- **V2 / Deferred:** Email/webhook alerting, multi-instance distributed scheduler locks, real-time WebSocket updates, and long-term check-result rollups beyond 30 days.

---

## Screenshots & Demo

Genuine screenshots captured from the live local Vite + Express + MongoDB application (`docs/screenshots/`):

- **Monitoring Dashboard (Desktop):** ![CloudPulse Dashboard](docs/screenshots/dashboard-desktop.png)
- **Monitors List (Desktop):** ![CloudPulse Monitors](docs/screenshots/monitors-desktop.png)
- **Monitor Detail & Check History (Desktop):** ![CloudPulse Monitor Detail](docs/screenshots/monitor-detail-desktop.png)
- **Create Monitor (Desktop):** ![CloudPulse Create Monitor](docs/screenshots/monitor-create-desktop.png)
- **Incidents (Desktop):** ![CloudPulse Incidents](docs/screenshots/incidents-desktop.png)
- **Sign In (Desktop):** ![CloudPulse Login](docs/screenshots/login-desktop.png)
- **Mobile Responsive Views:** [Dashboard Mobile](docs/screenshots/dashboard-mobile.png), [Monitors Mobile](docs/screenshots/monitors-mobile.png), [Monitor Detail Mobile](docs/screenshots/monitor-detail-mobile.png)

---

## AI-Assisted Development & Verification Summary

- **Code0 (Planning & Task Structuring — 2 Verified Activities):**
  1. **V1 Architecture & Implementation Plan:** Authored the 260-line technical plan (`Plan ID: 6b2b9e499fdaa47ee654b2b5`) defining the strict JavaScript MERN stack, Mongoose schemas, JWT/cookie rotation, SSRF DNS/IP-pinning and redirect rules, 2-failure incident lifecycle, and `node-cron` scheduler.
  2. **19-Task Repository Checklist:** Generated [`.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`](.code0/tasks/6b2b9e499fdaa47ee654b2b5.md) to track all 19 V1 implementation tasks in the repository.
  - Because Code0 usage limits were exhausted after planning/checklist setup, only **2** genuine Code0 activities are evidenced (see [`docs/CODE0-ACTIVITY-REPORT.md`](docs/CODE0-ACTIVITY-REPORT.md) for full attribution and limitations).
- **Antigravity (Implementation, Testing & Security Audits):** Implemented Tasks 1–19, authored backend/frontend code and tests, conducted independent authentication/session and SSRF security audits, resolved the CSRF cookie `Path=/` and mobile topbar layout issues, and captured live browser screenshots.
- **Independent Verification:** Verified locally via `npm test` (`152` tests total: `116` server unit/integration tests across `21` files backed by `mongodb-memory-server` + `36` client Vitest/RTL tests across `8` files), `npm run lint`, `npm run format:check`, and `npm run build`.
- **Developer Understanding of Architecture:** CloudPulse separates thin Express controllers from domain services (`auth`, `monitor`, `checkExecution`, `incident`, `analytics`, `history`, `dashboard`), isolates all monitor probes behind the `ssrf` module (URL syntax, DNS resolution, IP pinning, manual redirect revalidation), keeps JWT access tokens strictly in frontend memory with single-flight `401` refresh over `HttpOnly` cookies, and relies on MongoDB's partial unique index (`status: 'OPEN'`) to guarantee at most one active incident per monitor.
