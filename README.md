# CloudPulse — Website & API Uptime Monitoring Platform

**CloudPulse** is a full-stack **MERN** (MongoDB, Express.js, React, Node.js) web application that automatically checks whether your websites and APIs are online, measures how fast they respond, and records outages from start to recovery.

---

## What Problem Does CloudPulse Solve?

Imagine you run an **online store**. If your storefront or checkout API goes down at 2:00 AM, customers see errors and you lose sales — often before anyone on your team notices.

CloudPulse acts as an automated watchdog for your web services:

- **For Website & Business Owners:** Know whether your site is currently **UP** or **DOWN**, how fast it loads, and when outages occurred.
- **For Developers & DevOps Teams:** Track HTTP status codes, response latency trends, and multi-failure incidents across multiple endpoints in one dashboard.

---

## How CloudPulse Works (Step-by-Step)

CloudPulse separates **actions you take** from **work CloudPulse runs automatically in the background**:

1. **You sign up and log in** to your private CloudPulse workspace.
2. **You add a website or API URL** (for example, `https://api.yourshop.com/health`) and choose how often to check it (default: **every 5 minutes**).
3. **CloudPulse runs an immediate check** right when you create the monitor, then **automatically checks it on schedule** in the background.
4. **Each check records** whether the endpoint is **UP** or **DOWN**, the HTTP status code (such as `200 OK`), and the response time in milliseconds (`ms`).
5. **The dashboard visualizes** your live endpoint status, uptime percentage, response-time trends, and recent check history.
6. **If a check fails twice in a row**, CloudPulse automatically opens an **Incident** (avoiding false alarms from a single brief network hiccup).
7. **When the endpoint recovers** and passes a subsequent check, CloudPulse automatically marks the incident **Resolved**.

### End-to-End Workflow Diagram

```mermaid
flowchart LR
  U1["User: Register & Sign In"] --> U2["User: Add Website / API Monitor"]
  U2 --> A1["Auto: Immediate Health Check"]
  A1 --> A2["Auto: Save CheckResult & Update Status"]
  A2 --> S1["Auto: Scheduled Check Every 5m (node-cron)"]
  S1 --> A2
  A2 --> U3["User: View Dashboard, Trends & History"]
  A2 -->|"2 Consecutive Failures"| I1["Auto: Open Incident"]
  I1 -->|"First Successful Check"| I2["Auto: Resolve Incident"]
```

---

## Visual Walkthrough: Dashboard, Metrics & Screenshots

### Understanding Dashboard Metrics & Graphs

| Metric / Term          | Plain-English Meaning                                                                                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UP / DOWN**          | **UP** means the endpoint responded within the timeout with an expected HTTP status code (e.g., `200`). **DOWN** means it timed out, failed to connect, or returned an unexpected status (e.g., `500`). |
| **Pending / Paused**   | **Pending** means no check has completed yet. **Paused** means you temporarily turned off scheduled checks for that monitor.                                                                            |
| **Uptime (%)**         | The percentage of completed checks that succeeded (`UP`) in the selected window (`24h`, `7d`, or `30d`). Empty time buckets are kept blank rather than faked as `100%`.                                 |
| **Response Time (ms)** | How long the endpoint took to reply, in milliseconds (`1,000 ms = 1 second`). **Rising** lines indicate slowing performance; **falling** lines indicate faster responses.                               |
| **Check History**      | A paginated log of every individual check (status, HTTP code, latency, error category), automatically retained for **30 days**.                                                                         |
| **Incidents**          | Outage records opened automatically after **2 consecutive failures** and closed automatically when the endpoint recovers.                                                                               |

### Application Screenshots

All screenshots below were captured from the live local Vite + Express + MongoDB application (`docs/screenshots/`):

![CloudPulse Monitoring Dashboard](docs/screenshots/dashboard-desktop.png)
_Monitoring Dashboard (Desktop): Displays live UP/DOWN counts, 24h uptime percentage, average latency, open/resolved incident counts, UTC-bucketed Uptime & Response Time SVG charts, and paginated Latest Checks._

![CloudPulse Monitors List](docs/screenshots/monitors-desktop.png)
_Monitors Page (Desktop): Search and filter endpoints by health (`UP`/`DOWN`) or state (`Active`/`Paused`), inspect latest latency and check timestamps, or pause, edit, and delete monitors._

![CloudPulse Monitor Detail](docs/screenshots/monitor-detail-desktop.png)
_Monitor Detail & Check History (Desktop): Shows endpoint configuration (method, interval, timeout, expected status codes) alongside a paginated 30-day check execution log._

![CloudPulse Create Monitor](docs/screenshots/monitor-create-desktop.png)
_Create Monitor Form (Desktop): Configure target URL, HTTP method (`GET`/`POST`/`HEAD`), expected status codes, check interval, timeout, and non-sensitive custom headers._

![CloudPulse Incidents](docs/screenshots/incidents-desktop.png)
_Incidents Page (Desktop): Tracks automated outage records filtered by `OPEN` or `RESOLVED` status with failure counts and recovery timestamps._

![CloudPulse Login](docs/screenshots/login-desktop.png)
_Sign In Page (Desktop): Clean, focused authentication screen backed by in-memory JWT access tokens and `HttpOnly` refresh cookies._

- **Mobile Responsive Views (`390x844`):** [Dashboard Mobile](docs/screenshots/dashboard-mobile.png) · [Monitors Mobile](docs/screenshots/monitors-mobile.png) · [Monitor Detail Mobile](docs/screenshots/monitor-detail-mobile.png)

---

## System Architecture & Incident Lifecycle

### System Architecture

```mermaid
flowchart LR
  Browser["React + Vite Frontend (client/)"] -->|"Bearer Token (Memory) + HttpOnly Cookie"| API["Express.js API (/api/*)"]
  API --> MW["Auth, CSRF, Rate Limit & Zod Validation"]
  MW --> Services["Domain Services (monitor, checkExecution, incident, analytics)"]
  Services --> DB[("MongoDB Atlas / Mongoose")]
  Cron["node-cron Scheduler (* * * * *)"] -->|"Batches of 100, Concurrency 10"| Exec["executeMonitorCheck()"]
  Exec --> SSRF["SSRF-Safe HTTP Client (DNS Check + IP Pin + Redirect Validation)"]
  SSRF --> Targets["Monitored Websites & APIs"]
  Exec --> Services
```

### Incident Lifecycle

```mermaid
stateDiagram-v2
  [*] --> UP: Monitor Created (Immediate Check Passes)
  UP --> SingleFailure: 1st Failed Check (No Incident Created)
  SingleFailure --> UP: Next Check Passes (Failures Reset to 0)
  SingleFailure --> OpenIncident: 2nd Consecutive Failure (OPEN Incident Created)
  OpenIncident --> OpenIncident: Additional Failures (Same Incident Updated)
  OpenIncident --> ResolvedIncident: First Successful Check (RESOLVED + Timestamp)
  ResolvedIncident --> UP: Normal Monitoring Resumes
```

---

## Getting Started (Local Setup)

### 1. Prerequisites

Before running commands, make sure you have:

- **Node.js** `20+` and **npm** `10+`
- **MongoDB**: Either a free **MongoDB Atlas** cluster (primary target) **or** Docker Desktop if you want to run MongoDB locally via the included `docker-compose.yml`

### 2. Install Dependencies

Clone the repository and install all workspace dependencies from the project root:

```bash
npm install
```

### 3. Configure Environment Variables

Copy the template file [`.env.example`](.env.example) to `.env` in the repository root (never commit `.env` to Git):

```bash
cp .env.example .env
```

Open `.env` and set the required values:

| Variable             | What It Does                                              | Local Example / Notes                                                         |
| -------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `MONGODB_URI`        | Connection string to MongoDB Atlas or local MongoDB       | `mongodb://127.0.0.1:27017/cloudpulse` (local) or `mongodb+srv://...` (Atlas) |
| `JWT_ACCESS_SECRET`  | Secret key used to sign short-lived access tokens (`15m`) | Replace with a random string (`>= 32` chars in production)                    |
| `JWT_REFRESH_SECRET` | Separate secret key for refresh tokens (`7d`)             | Must differ from `JWT_ACCESS_SECRET` (`>= 32` chars in production)            |
| `CORS_ORIGIN`        | Allowed frontend origin(s) for credentialed requests      | `http://localhost:5173`                                                       |
| `COOKIE_SECURE`      | Require HTTPS for auth cookies                            | `false` for local HTTP, `true` in production HTTPS                            |
| `COOKIE_SAME_SITE`   | Cross-site cookie policy                                  | `lax` locally, `none` if frontend & backend are on separate HTTPS domains     |

**Optional local MongoDB via Docker:** If you are not using MongoDB Atlas locally, start MongoDB 7 with:

```bash
docker compose up -d
```

### 4. Run the Application

Start both the Express backend (`http://localhost:3000`) and the React + Vite frontend (`http://localhost:5173`) with one command:

```bash
npm run dev
```

Once running:

- **Open the app:** `http://localhost:5173`
- **Check backend health:** `http://localhost:3000/api/health`

Or run each workspace separately:

```bash
npm run dev --workspace server
npm run dev --workspace client
```

### Troubleshooting Local Setup

- **Missing env error on startup:** Ensure `.env` exists at the repository root with `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `CORS_ORIGIN=http://localhost:5173`.
- **MongoDB connection failure:** Verify your Atlas IP allowlist and credentials, or confirm `docker compose up -d` is running when using `mongodb://127.0.0.1:27017/cloudpulse`.
- **403 CSRF / CORS errors:** Confirm `CORS_ORIGIN` matches `http://localhost:5173`, `COOKIE_SECURE=false`, and `COOKIE_SAME_SITE=lax` for local HTTP development.

---

## Technical Reference

### Technology Stack

| Layer                 | Technology                                                                           | Role in CloudPulse                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| **Frontend**          | React 19, Vite, React Router, Axios, Plain Custom CSS                                | Single-page dashboard, protected routes, in-memory token refresh interceptor, native SVG charts, responsive layouts           |
| **Backend**           | Node.js (ES Modules), Express.js, Zod, `node-cron`                                   | REST APIs, request/env validation, centralized error handling, background health-check scheduling                             |
| **Database**          | MongoDB Atlas / MongoDB, Mongoose                                                    | Persistent storage for `User`, `Monitor`, `CheckResult` (30-day TTL), `Incident` (partial unique index), and `RefreshSession` |
| **Security**          | `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`, Node `net`/`dns` | Password hashing, rotated `HttpOnly` refresh sessions, double-submit CSRF, auth rate limiting, and SSRF protection            |
| **Testing & Quality** | Vitest, Supertest, `mongodb-memory-server`, React Testing Library, ESLint, Prettier  | Automated unit, integration, and UI workflow tests, plus strict JS/JSX linting and formatting                                 |

### Project Structure

```text
cloudpulse-monitoring-platform/
├── client/                  # React + Vite frontend (@cloudpulse/client)
│   ├── src/
│   │   ├── components/      # AppLayout, Sidebar, ProtectedRoute, MonitorForm, DeleteMonitorDialog, SVG TrendLineChart
│   │   ├── context/         # AuthContext (in-memory auth state)
│   │   ├── hooks/           # useAuth
│   │   ├── pages/           # Login, Register, Dashboard, Monitors, MonitorForm, MonitorDetail, Incidents, IncidentDetail
│   │   ├── services/        # apiClient (Axios + 401 refresh) & domain API modules
│   │   └── utils/           # Date, duration, uptime, and latency formatters
│   ├── styles/              # Global CSS custom properties & base styles
│   └── tests/               # Vitest + React Testing Library suites (36 tests)
├── server/                  # Express + Mongoose backend (@cloudpulse/server)
│   ├── src/
│   │   ├── config/          # Constants, Zod env validation, Mongoose connection
│   │   ├── controllers/     # Thin HTTP handlers
│   │   ├── jobs/            # node-cron monitor scheduler
│   │   ├── middleware/      # Auth, CSRF, rate limiting, Zod validation, error & 404 handlers
│   │   ├── models/          # User, Monitor, CheckResult, Incident, RefreshSession
│   │   ├── routes/          # /api/health, /api/auth, /api/monitors, /api/dashboard, /api/checks, /api/incidents
│   │   ├── services/        # Auth, monitor, immediateCheck, checkExecution, incident, analytics, history, dashboard
│   │   ├── utils/           # ApiError, cookies, jwt, logger, pagination, ssrf/*
│   │   └── validators/      # Zod schemas
│   └── tests/               # Unit & Supertest/MongoMemoryServer integration tests (117 tests)
├── docs/                    # API, Architecture, Security, Screenshots & Audit Reports
├── .env.example             # Safe environment variable template
├── docker-compose.yml       # Optional local MongoDB 7 convenience container
└── package.json             # Root npm workspace scripts
```

### API, Security & Documentation Index

- **API Reference ([`docs/API.md`](docs/API.md)):** Covers `/api/health`, `/api/auth/*`, `/api/monitors/*`, `/api/dashboard`, `/api/checks`, and `/api/incidents/*`.
- **Architecture Guide ([`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)):** Covers request lifecycles, single-flight token refresh, scheduler batching, and MongoDB indexes/TTL.
- **Security Architecture ([`docs/SECURITY.md`](docs/SECURITY.md)):**
  - **Authentication & Cookies:** `15m` JWT access tokens in frontend memory; `7d` `HttpOnly` refresh cookie (`cloudpulse_refresh_token`) scoped to `COOKIE_PATH=/api/auth` with SHA-256 server hashing, rotation, and reuse detection; double-submit CSRF cookie (`cloudpulse_csrf_token`) scoped to `Path=/` so the SPA can read it across all frontend routes.
  - **SSRF Protection:** HTTP/HTTPS-only validation, localhost/metadata/private IPv4 & IPv6 blocking (including IPv4-mapped, IPv4-translated, and NAT64 forms), multi-record DNS validation, IP pinning with preserved `Host`/TLS SNI, manual redirect revalidation (max `2` hops, stripping custom headers cross-origin), `1 MiB` response cap, blocked service ports, and header-injection checks.
- **Implementation & Audit Logs:** [`docs/implementation-report.md`](docs/implementation-report.md), [`docs/CODE0-ACTIVITY-REPORT.md`](docs/CODE0-ACTIVITY-REPORT.md), [`docs/ASSESSMENT-COMPLIANCE-REPORT.md`](docs/ASSESSMENT-COMPLIANCE-REPORT.md), [`docs/FINAL-ASSESSMENT-CHECKLIST.md`](docs/FINAL-ASSESSMENT-CHECKLIST.md), [`docs/API-ENDPOINT-INVENTORY.md`](docs/API-ENDPOINT-INVENTORY.md), [`docs/API-QA-REPORT.md`](docs/API-QA-REPORT.md), and [`docs/15-MINUTE-RUNTIME-REPORT.md`](docs/15-MINUTE-RUNTIME-REPORT.md).

### Workspace Scripts & Verified Test Totals

| Command                           | Purpose                                                                   |
| --------------------------------- | ------------------------------------------------------------------------- |
| `npm run dev`                     | Start backend and frontend dev servers concurrently                       |
| `npm test`                        | Run all server (`117`) and client (`36`) tests (**`153` tests total**)    |
| `npm run test --workspace server` | Run backend unit & integration tests (`21` files, `117` tests)            |
| `npm run test --workspace client` | Run frontend Vitest + React Testing Library tests (`8` files, `36` tests) |
| `npm run lint`                    | Run ESLint across the entire repository                                   |
| `npm run format:check`            | Verify Prettier formatting across the repository                          |
| `npm run build`                   | Run server ESM syntax check (`node --check`) and client `vite build`      |

### Known Limitations & Deployment Notes

- **Single-process scheduler & rate limiters:** `node-cron`, `inFlightMonitorChecks` locks, and `express-rate-limit` counters are process-local. Do not run multiple backend replicas against the same database without adding distributed locking/external rate-limit storage.
- **Free-tier host sleep:** Hosts that sleep idle web services pause `node-cron` checks while asleep.
- **30-day check history TTL:** `CheckResult` documents expire automatically after `30` days via MongoDB TTL indexing.
- **Production deployment:** Set `NODE_ENV=production`, `MONGODB_URI`, unique `>=32`-char `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET`, explicit `CORS_ORIGIN`, `VITE_API_BASE_URL` for the client build (`client/dist/`), and `COOKIE_SAME_SITE=none` + `COOKIE_SECURE=true` when frontend and backend are hosted on separate HTTPS domains.

---

## AI-Assisted Development Experience

- **Code0 (`frigga.code0-2.3.7` — 4 Verified Activities):**
  1. **V1 Architecture & 19-Task Plan:** Analyzed the initial repository stub, refined strict JS-only MERN/SSRF/auth constraints, and authored the 260-line V1 plan (`Plan ID: 6b2b9e499fdaa47ee654b2b5`) and [`.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`](.code0/tasks/6b2b9e499fdaa47ee654b2b5.md).
  2. **Phase 1 Root Workspace Scaffolding & Lint Diagnosis:** Executed initial root workspace setup (task `b22b6198`: `package.json`, ESLint/Prettier config, `.env.example`) and initial `npm run lint` diagnostics.
  3. **Read-Only Git Branch Audit & Safe Transition Plan:** Inspected `a44ccb2` vs `main` (`794b0db`) vs `origin/main` (`5705ade`) to prevent overwriting `main` commits before starting UI/UX work.
  4. **Frontend UI/UX & Accessibility Polish (`code0/ui-ux-work`):** Enhanced `AppLayout`, `Sidebar`, and `focus-visible` accessibility styles prior to hitting Code0 usage limits.
  - Full artifact paths and session log references are documented in [`docs/CODE0-ACTIVITY-REPORT.md`](docs/CODE0-ACTIVITY-REPORT.md).
- **Antigravity (Implementation, Testing, Security Audits & QA):** Implemented Tasks 2–19, authored backend/frontend modules and test suites, completed UI/UX formatting and mobile fixes, conducted authentication/session and SSRF security reviews (fixing the CSRF cookie `Path=/` scope and adding regression tests), captured live screenshots, and ran the 15-minute live runtime QA.
- **Independent Verification & Understanding:** Verified locally via `npm test` (**`153` tests**: `117` server + `36` client), `npm run lint`, `npm run format:check`, and `npm run build`. All core flows — thin controllers, service-layer ownership checks, in-memory JWT + rotated `HttpOnly` refresh sessions, SSRF DNS/IP pinning, and MongoDB partial unique index incident guarantees — have been independently inspected and validated.
