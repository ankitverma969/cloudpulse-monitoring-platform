# CloudPulse Implementation Report

## 1. Initial Repository State and Branch

- **Current branch:** `code0/c-users-ankitverma-code0-plans-cloudpulse-v1-implementation` (branched off `main` at commit `8c4d7ad Initial commit`).
- **Branches & remotes:**
  - Local branches: `code0/c-users-ankitverma-code0-plans-cloudpulse-v1-implementation`, `main`
  - Remote: `origin` -> `https://github.com/ankitverma969/cloudpulse-monitoring-platform.git` (`origin/main`)
- **Committed files at start:** `.gitignore` and `README.md`.
- **Untracked files present at start:** `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`, `.env.example`, `.prettierrc.json`, `docker-compose.yml`, `eslint.config.js`, `package.json`, `package-lock.json` (plus `node_modules/` ignored via `.gitignore`).
- **Missing directories/code at start:** Neither `server/` nor `client/` existed yet; no `.env` file existed.
- **Initial verification failures observed before edits:**
  - `npm run lint` exited `1` with `ERR_MODULE_NOT_FOUND: Cannot find package 'eslint-plugin-prettier'`.
  - `npx prettier --check .` exited `1` with formatting warnings on `docker-compose.yml`, `eslint.config.js`, and `README.md`.
  - `npm run test` and `npm run build` exited `1` with `npm error No workspaces found: --workspace=server`.

## 2. Approved Plan / Task File Discovered

- **Repository task file:** `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` (Plan ID `6b2b9e499fdaa47ee654b2b5`, listing 19 ordered tasks, all `[ ]` unchecked initially).
- **Referenced full approved plan:** `C:\Users\AnkitVerma\.code0\plans\cloudpulse-v1-implementation.md` (_CloudPulse V1 Implementation Plan (Strict JavaScript MERN Stack)_, covering Decisions, Phases 1–11, Risks, Verification, and Milestones M1–M7).

## 3. Tasks Already Completed Before This Work

- **None fully completed.**
- Task 1 (`Scaffold root workspace, scripts, ESLint/Prettier JS config, .env.example`, corresponding to Plan Task 1.1) was **partially started** with initial root files in the working tree, but remained unchecked in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` and failed both ESLint and Prettier verification.
- Tasks 2–19 had not been started.

## 4. Exact Task Implemented in This Session

- **Task 1:** `Scaffold root workspace, scripts, ESLint/Prettier JS config, .env.example` (Plan **Task 1.1**).
- Completed and repaired the root workspace tooling so that root ESLint (`.js`/`.jsx` flat config), Prettier formatting checks, `.env.example`, and optional `docker-compose.yml` documentation are clean and verified.

## 5. Files Created, Modified, and Their Purpose

- **Modified:**
  - `package.json`: Added `"eslint-plugin-prettier": "^5.5.7"` to `devDependencies` (via `npm install -D eslint-plugin-prettier`) and added `"format:check": "prettier --check ."` to `scripts`. Preserved `workspaces` (`server`, `client`), `dev`, `lint`, `test`, `build`, `format`, and `"type": "module"`, with no `typecheck` command or TypeScript dependencies.
  - `package-lock.json`: Updated lockfile entries from installing `eslint-plugin-prettier`.
  - `eslint.config.js`: Fixed broken ESLint 9 flat config:
    - Narrowed linted files from `**/*.{js,jsx,json}` to `**/*.{js,jsx}` so JSON files are not passed to the JS parser (Prettier checks JSON/YAML/Markdown).
    - Integrated `eslint-config-prettier` rules alongside `eslint-plugin-prettier` (`'prettier/prettier': 'error'`).
    - Added `ecmaVersion: 'latest'`, JSX support (`parserOptions.ecmaFeatures.jsx: true`), `globals.es2024`, Node globals for root/`server/**/*.js`/`client/*.config.js`, Browser globals for `client/**/*.{js,jsx}`, and Vitest globals for test files.
    - Configured `'no-unused-vars'` to allow `_`-prefixed parameters/variables and expanded workspace ignore globs (`**/node_modules/**`, `**/dist/**`, `**/build/**`, `**/coverage/**`, `**/.vite/**`, `**/.cache/**`).
  - `.env.example`: Clarified in comments that MongoDB Atlas (`MONGODB_URI` with `mongodb+srv://...` example placeholder) is primary while local MongoDB is optional; retained placeholder secrets only.
  - `docker-compose.yml`: Added comment clarifying that the container is optional for local development only (MongoDB Atlas is primary) and formatted port mapping with single quotes to satisfy Prettier.
  - `README.md`: Formatted to Prettier rules and added a concise database note clarifying that MongoDB Atlas is primary and `docker-compose.yml` is strictly optional (full documentation remains scoped to Task 18).
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Checked off Task 1 (`- [x] Scaffold root workspace, scripts, ESLint/Prettier JS config, .env.example`).
- **Created:**
  - `docs/implementation-report.md`: Mandatory implementation and verification report for this session.

## 6. Important Architectural and Technical Decisions

- **Preserved existing branch:** Stayed on `code0/c-users-ankitverma-code0-plans-cloudpulse-v1-implementation` without creating, switching, committing, or rewriting branches.
- **Root ESLint + Prettier split:** Kept ESLint responsible strictly for `.js` and `.jsx` files (`eslint .`) while Prettier (`prettier --check .` / `prettier --write .`) handles formatting across JS/JSX/JSON/YAML/Markdown. Enforced `'prettier/prettier': 'error'` inside ESLint with `eslint-config-prettier` so rule conflicts cannot occur.
- **Environment-scoped globals in root flat config:** Prepared the shared root `eslint.config.js` with separate overrides for Node (`server/` and config files), Browser/JSX (`client/`), and Vitest (`*.test.*`, `*.spec.*`, `tests/`), matching the plan's workspace inheritance requirement.
- **Strict JavaScript-only adherence:** No `.ts`, `.tsx`, `tsconfig.json`, `typecheck` script, or TypeScript dependencies were introduced.
- **Scope boundary:** Left `server/` and `client/` workspace creation to Tasks 2 and 3 rather than creating empty placeholder packages prematurely.

## 7. API Endpoints or UI Workflows Added/Changed

- None in this task (root foundation/tooling only; backend and frontend packages are Tasks 2–17).

## 8. Security and Validation Measures Implemented

- Verified `.gitignore` ignores `.env` and `.env.*` while preserving `!.env.example`.
- Verified `.env.example` contains only placeholder values (`replace-with-random-secret`, `replace-with-another-random-secret`) and zero real credentials.
- Audited `npm install -D eslint-plugin-prettier` output (`0 vulnerabilities` reported).

## 9. Tests Executed, Exact Commands and Actual Results

- `npm run test` (`npm run test --workspace server && npm run test --workspace client`):
  - **Result:** Exited with code `1` (`npm error No workspaces found: --workspace=server`).
  - **Reason:** Expected at this milestone because `server/` (Task 2) and `client/` (Task 3) have not been scaffolded yet. No test suite files exist yet in the repository.

## 10. Lint and Build Results

- `npm run lint` (`eslint .`): **Passed** (exit code `0`, 0 errors, 0 warnings).
- `npm run format:check` (`prettier --check .`): **Passed** (exit code `0`, `All matched files use Prettier code style!`).
- `npx eslint --print-config client/src/App.jsx` & `npx eslint --print-config server/tests/unit/ssrf.test.js`: Verified JSX `ecmaFeatures.jsx: true`, `window` (browser globals), `process` (node globals), `describe`/`expect` (vitest globals), and `prettier/prettier` rules resolve as intended.
- `npm run build` (`npm run build --workspace server && npm run build --workspace client`):
  - **Result:** Exited with code `1` (`npm error No workspaces found: --workspace=server`).
  - **Reason:** Expected until `server/` (Task 2) and `client/` (Task 3) workspaces exist.

## 11. Known Limitations, Unresolved Bugs and Pending Tasks

- **Known limitations at current stage:**
  - `npm run dev`, `npm run test`, and `npm run build` cannot succeed yet because the `server/` and `client/` workspace packages are scheduled for Tasks 2 and 3.
  - Note: Once React `.jsx` files are added in Task 3, `client/` may require `eslint-plugin-react` / `eslint-plugin-react-hooks` (or explicit React rules) so ESLint core's `no-unused-vars` recognizes JSX component references.
- **Pending tasks (`.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`):**
  - Task 2: Backend scaffold: src layout, config module, app factory, server entry
  - Task 3: Frontend scaffold: Vite React app, global CSS variables, routing shell
  - Task 4: User, Monitor, CheckResult, Incident models with indexes
  - Task 5: Auth utils, middleware, routes/controllers, validation, rate limiting, cookie design
  - Task 6: SSRF protection utility with unit tests
  - Task 7: Monitor service, routes, controllers, validation, ownership, immediate check
  - Task 8: Check execution service + CheckResult persistence
  - Task 9: Incident lifecycle service (idempotent create/resolve, consumes count)
  - Task 10: node-cron scheduler with per-monitor lock, startup, graceful shutdown
  - Task 11: Scheduler + incident integration tests
  - Task 12: Analytics service (stats, trends, incident summary) with tests
  - Task 13: Dashboard, history, incident routes with pagination
  - Task 14: Auth context, axios interceptors (401 refresh, withCredentials), auth pages
  - Task 15: Monitor pages (list, create/edit, detail)
  - Task 16: Dashboard page with SVG charts + incident pages
  - Task 17: Frontend tests (Vitest + RTL)
  - Task 18: README, API.md, ARCHITECTURE.md, SECURITY.md, deployment notes
  - Task 19: GitHub Actions CI (lint, test, build — no typecheck)

## 12. Next Recommended Task from the Approved Plan

- **Task 2:** `Backend scaffold: src layout, config module, app factory, server entry` (Plan **Task 1.2**), establishing `server/` (`"type": "module"`, Express app factory, centralized config module, error/not-found middleware, health endpoint, Vitest setup, and `server/package.json` scripts).

## 13. Git Status and Commit State

- **Branch:** `code0/c-users-ankitverma-code0-plans-cloudpulse-v1-implementation`
- **Committed:** No changes were committed or pushed (`README.md` is modified in the working tree; `.code0/`, `.env.example`, `.prettierrc.json`, `docker-compose.yml`, `docs/`, `eslint.config.js`, `package-lock.json`, and `package.json` are untracked).

---

## Task 2 Session — Backend Scaffold (Plan Task 1.2)

### 1. Task Implemented

- **Task 2:** `Backend scaffold: src layout, config module, app factory, server entry` (Plan **Task 1.2**).

### 2. Files Created and Modified

- **Created in `server/`:**
  - `server/package.json`: Workspace package `@cloudpulse/server` (`"type": "module"`), scripts (`dev`, `start`, `lint`, `test`, `test:watch`, `build`), runtime dependencies (`cors`, `dotenv`, `express`, `helmet`, `mongoose`, `zod`), and devDependencies (`supertest`, `vitest`).
  - `server/eslint.config.js`: Extends root `../eslint.config.js` and adds Node globals for workspace-scoped linting (`npm run lint --workspace server`).
  - `server/.prettierrc.json`: Matches root Prettier formatting rules.
  - `server/.env.example`: Environment variable template with placeholder values only (Atlas primary, local optional).
  - `server/vitest.config.js`: Vitest Node environment config loading `./tests/setup.js`.
  - `server/src/config/constants.js`: `ENVIRONMENTS`, `DEFAULT_PORT`, `DEFAULT_REQUEST_BODY_LIMIT`, `SHUTDOWN_TIMEOUT_MS`, `HTTP_STATUS`.
  - `server/src/config/env.js`: Loads `.env` from `server/.env` or repo root `.env` (outside `test`), validates startup configuration via Zod (`parseEnv`), enforces production secret/CORS rules, and exports frozen `env`.
  - `server/src/config/database.js`: Mongoose `connectDatabase`, `disconnectDatabase`, and `getDatabaseStatus` helpers (sanitizing URI logs to omit credentials).
  - `server/src/utils/apiError.js`: `ApiError` class with status-code factory helpers.
  - `server/src/utils/logger.js`: Dependency-free structured logger suppressing noisy logs in `NODE_ENV === 'test'`.
  - `server/src/middleware/notFoundHandler.js`: Converts unmatched routes into `404 ApiError`.
  - `server/src/middleware/errorHandler.js`: Normalizes `ApiError`, malformed JSON `SyntaxError`, Mongoose `ValidationError`/`CastError`/duplicate key `11000`, and unexpected errors into `{ success: false, error: { code, message, details? } }` without exposing stack traces.
  - `server/src/controllers/health.controller.js`: `createHealthController(config)` returning `200` health metadata and current database ready state.
  - `server/src/routes/health.routes.js` & `server/src/routes/index.js`: Mounts `GET /api/health`.
  - `server/src/app.js`: Pure `createApp(config = env)` Express factory disabling `x-powered-by`, enabling `trust proxy` in production, configuring `helmet`, credentialed `cors` with explicit origin allowlist (`CORS_ORIGIN`), `100kb` JSON/urlencoded body limits, `/api` router, `notFoundHandler`, and `errorHandler`.
  - `server/src/server.js`: Entry point separated from `app.js` that connects MongoDB, binds HTTP port, and handles `SIGTERM`, `SIGINT`, `unhandledRejection`, and `uncaughtException` with bounded graceful shutdown.
  - `server/src/models/.gitkeep`, `server/src/services/.gitkeep`, `server/src/jobs/.gitkeep`: Placeholder markers preserving the planned `src/` folder layout without premature code.
  - `server/tests/setup.js`, `server/tests/unit/env.test.js`, `server/tests/unit/apiError.test.js`, `server/tests/integration/health.test.js`, `server/tests/integration/errorHandling.test.js`: Initial unit and Supertest integration tests (14 tests across 4 files).
- **Modified:**
  - `package-lock.json`: Updated workspace and `server` dependency entries.
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 2 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 2 session details.

### 3. Architecture Decisions

- **App factory vs. server entry:** Separated `createApp(config)` in `server/src/app.js` from network/DB bootstrap and signal handling in `server/src/server.js` so Supertest integration tests run without binding TCP ports or requiring a live database.
- **Zod startup validation:** Reused `zod` (already specified in the approved plan for API validation) in `parseEnv()` instead of adding another env-validation library; rejects wildcard `CORS_ORIGIN=*` when credentialed CORS is active, validates origin URLs, and enforces stronger production JWT secret length/distinctness/non-placeholder checks.
- **Workspace ESLint inheritance:** Because ESLint 9 evaluates `files` globs relative to `cwd`, `server/eslint.config.js` extends root `../eslint.config.js` with `**/*.js` Node globals so both root `npm run lint` and `npm run lint --workspace server` succeed identically.
- **Cross-platform ESM build script:** `server/package.json` `build` script recursively verifies ESM syntax (`node --check`) across all `.js` files under `server/src/` without relying on POSIX shell globbing.

### 4. Commands Executed and Actual Results

- `npm run test --workspace server` (`vitest run`): **Passed** (`4` test files, `14` tests passed).
- `npm run build --workspace server`: **Passed** (exit code `0`; `node --check` passed on all files under `server/src/`).
- `npm run lint` (root `eslint .`) and `npm run lint --workspace server`: **Passed** (exit code `0`, `0` errors, `0` warnings).
- `npm run format:check` (`prettier --check .`): **Passed** (exit code `0`, `All matched files use Prettier code style!`).
- Startup validation probe (`node server/src/server.js` with `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` unset): **Passed** (exited `1` immediately with `Error: Invalid environment configuration: MONGODB_URI: MONGODB_URI is required; JWT_ACCESS_SECRET: JWT_ACCESS_SECRET is required; JWT_REFRESH_SECRET: JWT_REFRESH_SECRET is required`).
- Live HTTP health check (`createApp()` bound to ephemeral loopback port `127.0.0.1` + `fetch('/api/health')`): **Passed** (`HTTP 200`, `{"success":true,"status":"ok","service":"cloudpulse-api","environment":"test",...,"database":"disconnected"}`).
- Root `npm run test` and root `npm run build`: Server workspace steps pass; root commands still exit `1` on `--workspace=client` because `client/` belongs to Task 3.

### 5. Known Limitations

- `client/` workspace does not exist yet (Task 3), so root `npm run test`, `npm run build`, and `npm run dev` cannot complete end-to-end until Task 3 is implemented.
- Database connection (`connectDatabase`) and graceful `server.js` live MongoDB connection were verified up to startup validation, syntax/import checks, and standalone `GET /api/health` (`database: "disconnected"`), not against a live MongoDB Atlas or local MongoDB daemon in this session.
- `server/src/models/`, `server/src/services/`, and `server/src/jobs/` intentionally contain `.gitkeep` only until Tasks 4–10.

### 6. Remaining Tasks

- Tasks **3–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.

### 7. Exact Next Recommended Task

- **Task 3:** `Frontend scaffold: Vite React app, global CSS variables, routing shell` (Plan **Task 1.3**).

---

## Task 3 Session — Frontend Scaffold (Plan Task 1.3)

### 1. Task Implemented

- **Task 3:** `Frontend scaffold: Vite React app, global CSS variables, routing shell` (Plan **Task 1.3**).

### 2. Files Created and Modified

- **Created in `client/`:**
  - `client/package.json`: Workspace package `@cloudpulse/client` (`"type": "module"`), scripts (`dev`, `build`, `preview`, `lint`, `test`, `test:watch`), runtime dependencies (`react`, `react-dom`, `react-router-dom`), and devDependencies (`@testing-library/jest-dom`, `@testing-library/react`, `@testing-library/user-event`, `@vitejs/plugin-react`, `jsdom`, `vite`, `vitest`).
  - `client/eslint.config.js`: Extends root `../eslint.config.js` with `clientReactConfig`, Browser/Vitest globals, and Node globals for Vite/Vitest config files.
  - `client/.prettierrc.json`: Matches root Prettier formatting rules.
  - `client/.env.example`: Optional `VITE_API_BASE_URL` placeholder.
  - `client/vite.config.js`: Vite React plugin, port `5173`, and `/api` dev proxy targeting `http://localhost:3000`.
  - `client/vitest.config.js`: Vitest `jsdom` environment with React plugin and `./tests/setup.js`.
  - `client/index.html`: Semantic HTML5 entry document with inline SVG favicon and `#root` mount.
  - `client/styles/global.css`: Global CSS variables (`--color-primary`, `--color-success`, `--color-warning`, `--color-danger`, sidebar theme colors, typography scale, spacing scale, radii, shadows, focus ring) and shared utility classes (`.skip-link`, `.card`, `.btn`, `.pill`, `.mono-text`, `.sr-only`).
  - `client/src/main.jsx` & `client/src/App.jsx`: Entry point and React Router routing shell (`/` -> `/dashboard`, `/dashboard`, `/monitors`, `/monitors/:id`, `/incidents`, `/login`, `/register`, `*` -> 404). Exports `AppRoutes` separately for router tests.
  - `client/src/components/layout/AppLayout.jsx` & `AppLayout.css`: Accessible SaaS app shell with skip link, responsive off-canvas sidebar toggle (`aria-expanded`, `aria-controls`, Escape-key dismissal), backdrop overlay, top bar, and `<main id="main-content">`.
  - `client/src/components/layout/Sidebar.jsx` & `Sidebar.css`: Navigation rail with inline SVG icons and `NavLink` active indicators across monitoring and account sections.
  - `client/src/components/layout/PageHeader.jsx` & `PageHeader.css`: Consistent page heading and action bar layout.
  - `client/src/components/ui/PlaceholderCard.jsx` & `PlaceholderCard.css`: Reusable Task 3 shell section card.
  - `client/src/pages/DashboardPage.jsx` & `DashboardPage.css`, `MonitorsPage.jsx` & `MonitorsPage.css`, `MonitorDetailPage.jsx` & `MonitorDetailPage.css`, `IncidentsPage.jsx` & `IncidentsPage.css`, `LoginPage.jsx`, `RegisterPage.jsx`, `AuthPages.css`, `NotFoundPage.jsx` & `NotFoundPage.css`: Placeholder shell pages for all planned V1 sections without fake data, auth logic, or API integration.
  - `client/src/hooks/.gitkeep`, `client/src/services/.gitkeep`, `client/src/context/.gitkeep`, `client/src/utils/.gitkeep`: Folder placeholders preserving the planned `src/` structure for Tasks 14–16.
  - `client/tests/setup.js`, `client/tests/AppRouting.test.jsx`, `client/tests/AppLayout.test.jsx`: Vitest + React Testing Library test setup and initial routing/accessibility tests (`7` tests across `2` files).
- **Modified:**
  - `package.json` & `package-lock.json`: Added `eslint-plugin-react` and `eslint-plugin-react-hooks` at root `devDependencies` and updated workspace dependencies for `@cloudpulse/client`.
  - `eslint.config.js`: Added exported `clientReactConfig` applying `eslint-plugin-react` (`recommended` + `jsx-runtime`) and `eslint-plugin-react-hooks` rules to `client/**/*.{js,jsx}`.
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 3 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 3 session details.

### 3. Architecture Decisions

- **Plain custom CSS + colocated stylesheets:** Defined shared design tokens and utility classes once in `client/styles/global.css` and colocated component/page `.css` files with zero Tailwind or CSS framework dependencies.
- **Root + workspace ESLint React inheritance:** Installed `eslint-plugin-react` and `eslint-plugin-react-hooks` at root and exported `clientReactConfig` from `eslint.config.js` so both `npm run lint` and `npm run lint --workspace client` validate JSX component references and React hook rules consistently.
- **Testable `AppRoutes` separation:** Exported `AppRoutes` separately from `BrowserRouter`-wrapped `App` so Vitest + React Testing Library tests mount routes cleanly inside `MemoryRouter`.
- **Deferral discipline:** Left `hooks/`, `services/`, `context/`, and `utils/` as `.gitkeep` folders until AuthContext/Axios (Task 14), Monitor UI (Task 15), and Dashboard SVG charts (Task 16).

### 4. Commands Executed and Actual Results

- `npm run test --workspace client` (`vitest run`): **Passed** (`2` test files, `7` tests passed).
- `npm run build --workspace client` (`vite build`): **Passed** (`44` modules transformed, emitted `dist/index.html`, CSS, and JS bundle).
- `npm run lint` (root `eslint .`) and `npm run lint --workspace client`: **Passed** (exit code `0`, `0` errors, `0` warnings).
- `npm run format:check` (`prettier --check .`): **Passed** (exit code `0`, `All matched files use Prettier code style!`).
- `npm test` (root workspace tests): **Passed** (server: `4` files / `14` tests; client: `2` files / `7` tests; total `21` tests passed).
- `npm run build` (root workspace build): **Passed** (server ESM syntax checks + client `vite build` both exited `0`).
- Local Vite dev server check (`npm run dev --workspace client -- --port 5173 --strictPort`): Started cleanly (`VITE v8.4.5 ready in 267 ms`) and served HTTP `200` on `/`, `/dashboard`, `/monitors`, `/src/main.jsx`, `/src/App.jsx`, and `/styles/global.css`; stopped cleanly after verification.

### 5. Known Limitations

- Live Chrome visual verification via the browser subagent could not execute because Chrome remote debugging (`DevToolsActivePort`) was unavailable on the host (`ENOENT` on `C:\Users\AnkitVerma\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`); rendering and navigation were verified via Vitest + `jsdom` + React Testing Library and live Vite HTTP module serving instead.
- All frontend views are structural routing shells only; authentication, API calls, Axios/React Query wiring, monitor CRUD forms, and SVG analytics charts belong to Tasks 14–16.

### 6. Remaining Tasks

- Tasks **4–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.

### 7. Exact Next Recommended Task

- **Task 4:** `User, Monitor, CheckResult, Incident models with indexes` (Plan **Phase 2**).

---

## Task 4 Session — MongoDB Models & Indexes (Plan Phase 2 + RefreshSession)

### 1. Task Implemented

- **Task 4:** `User, Monitor, CheckResult, Incident models with indexes` (plus `RefreshSession` per the planned authentication session-revocation/rotation design).

### 2. Files Created and Modified

- **Created in `server/src/models/`:**
  - `server/src/models/constants.js`: Shared domain constants (`MONITOR_METHODS`, `MONITOR_STATUSES`, `INCIDENT_STATUSES`, `CHECK_ERROR_CATEGORIES`, interval/timeout bounds, `DEFAULT_EXPECTED_STATUS_CODES`, `BLOCKED_MONITOR_HEADERS`, and 30-day `CHECK_RESULT_RETENTION_SECONDS`).
  - `server/src/models/User.js`: `User` Mongoose model (`name`, trimmed/lowercased `email`, `passwordHash` with `select: false`, `timestamps: true`, `toJSON`/`toObject` sanitization).
  - `server/src/models/Monitor.js`: `Monitor` Mongoose model (`userId`, `name`, `url`, `method`, `expectedStatusCodes`, `intervalMinutes` default `5`, `timeoutMs` default `10000`, `headers` Map blocking `Authorization`/`Cookie`, `body`, `isActive`, `lastStatus`, `lastCheckAt`, `lastResponseTimeMs`, `lastStatusCode`, `consecutiveFailures`, `timestamps: true`).
  - `server/src/models/CheckResult.js`: `CheckResult` Mongoose model (`monitorId`, `userId`, `status`, `statusCode`, `responseTimeMs`, `errorCategory`, `errorMessage`, `checkedAt`, `timestamps: false`).
  - `server/src/models/Incident.js`: `Incident` Mongoose model (`monitorId`, `userId`, `status` `OPEN`/`RESOLVED`, `startedAt`, `resolvedAt` cross-field validated, `failureCount`, `failureReason`, `lastFailureStatusCode`, `recoveryStatusCode`, `resolutionNote`, `timestamps: true`).
  - `server/src/models/RefreshSession.js`: `RefreshSession` Mongoose model (`userId`, `tokenHash`, `expiresAt`, `revokedAt`, `replacedByTokenHash`, `timestamps: true`, `toJSON`/`toObject` hash sanitization).
  - `server/src/models/index.js`: Centralized model and constant exports.
- **Removed:**
  - `server/src/models/.gitkeep` (replaced by concrete model files).
- **Created in `server/tests/unit/`:**
  - `server/tests/unit/user.model.test.js`
  - `server/tests/unit/monitor.model.test.js`
  - `server/tests/unit/checkResult.model.test.js`
  - `server/tests/unit/incident.model.test.js`
  - `server/tests/unit/refreshSession.model.test.js`
- **Modified:**
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 4 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 4 session details.

### 3. Model Fields and Design Decisions

- **No redundant derived fields:** Incident duration is computed dynamically from `startedAt` and `resolvedAt` rather than persisted separately, and Monitor stores current snapshot fields (`lastStatus`, `lastCheckAt`, `lastResponseTimeMs`, `lastStatusCode`, `consecutiveFailures`) rather than mutable lifetime uptime percentages.
- **Guard against Mongoose `OverwriteModelError`:** Every model registers via `mongoose.models.<Name> || mongoose.model('<Name>', schema)`.
- **Zero changes to Tasks 1–3:** Placed shared model constants in `server/src/models/constants.js` instead of altering Task 2's `server/src/config/constants.js`.
- **Retention policy alignment:** `CheckResult` defines a 30-day TTL index (`expireAfterSeconds: 2592000`) matching the explicit retention policy in the approved V1 plan.
- **Query-safe `Incident.resolvedAt` validation:** Cross-field `resolvedAt` validation handles both Mongoose document validation (`doc.validate()`) and future query-update validators (`typeof this?.getUpdate === 'function'`).

### 4. Indexes and Purpose

- **`User`:**
  - `{ email: 1 }` (`unique: true`) — fast login lookup and duplicate-account prevention on normalized email (no redundant field-level index).
- **`Monitor`:**
  - `{ userId: 1, isActive: 1 }` — ownership-scoped filtering by active/paused state.
  - `{ userId: 1, name: 1 }` — ownership-scoped listing sorted by monitor name.
  - `{ isActive: 1 }` — scheduler startup query across all active monitors.
- **`CheckResult`:**
  - `{ monitorId: 1, checkedAt: -1 }` — paginated check history ordered newest first.
  - `{ userId: 1, checkedAt: -1 }` — ownership-scoped dashboard analytics aggregations without `$lookup` joins.
  - `{ checkedAt: 1 }` (`expireAfterSeconds: 2592000`) — 30-day TTL retention per approved V1 plan.
- **`Incident`:**
  - `{ monitorId: 1, status: 1 }` (`unique: true`, `partialFilterExpression: { status: 'OPEN' }`) — database-level guarantee of at most one `OPEN` incident per monitor while permitting multiple `RESOLVED` historical incidents.
  - `{ userId: 1, status: 1 }` — ownership-scoped filtering of open vs. resolved incidents.
  - `{ userId: 1, startedAt: -1 }` — ownership-scoped incident history ordered newest first.
- **`RefreshSession`:**
  - `{ tokenHash: 1 }` (`unique: true`) — O(1) hashed refresh-token lookup and uniqueness guarantee.
  - `{ userId: 1, revokedAt: 1 }` — user session revocation and reuse-detection queries.
  - `{ expiresAt: 1 }` (`expireAfterSeconds: 0`) — asynchronous MongoDB cleanup after token expiration.

### 5. Security Considerations

- **Credential protection (`User`):** `passwordHash` uses `select: false` and is stripped in both `toJSON` and `toObject` transforms so accidental serialization never leaks password hashes.
- **Session token protection (`RefreshSession`):** Stores only cryptographic token hashes (`tokenHash`, `replacedByTokenHash`), enforces minimum hash length (`32`), strips hash fields in `toJSON`/`toObject`, and explicitly relies on application-level `expiresAt` + `revokedAt` checks because MongoDB TTL cleanup is asynchronous.
- **Monitor input hardening (`Monitor`):** Schema rejects non-HTTP(S) schemes, rejects embedded URL userinfo (`username`/`password`), and blocks `Authorization` and `Cookie` headers (case-insensitively). Schema URL validation is syntactic only and does **not** replace Task 6 SSRF DNS/IP-pinning protection.

### 6. Tests Executed and Exact Outcomes

- `npm exec --workspace server -- vitest run tests/unit/user.model.test.js tests/unit/monitor.model.test.js tests/unit/checkResult.model.test.js tests/unit/incident.model.test.js tests/unit/refreshSession.model.test.js`: **Passed** (`5` files, `19` tests passed).
- `npm run test --workspace server`: **Passed** (`9` files, `33` tests passed).
- `npm run build --workspace server`: **Passed** (exit code `0`).
- `npm run lint` and `npm run lint --workspace server`: **Passed** (exit code `0`, `0` errors, `0` warnings).
- `npm run format:check`: **Passed** (`All matched files use Prettier code style!`).
- `npm test`: **Passed** (server `33` tests + client `7` tests = `40` tests passed).
- `npm run build`: **Passed** (exit code `0`).

### 7. Unverified Database-Level Behavior & Known Limitations

- **Live MongoDB index & TTL verification not executed:** No live MongoDB daemon or `mongodb-memory-server` instance was run in Task 4. Uniqueness enforcement (including duplicate email `11000`, `RefreshSession.tokenHash` uniqueness, and the `Incident` partial unique index preventing concurrent `OPEN` incidents) and TTL document expiration were verified at the Mongoose schema and index-definition metadata level (`schema.indexes()`), not against a running MongoDB server.
- **Remaining tasks:** Tasks **5–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Next recommended task:** **Task 5** — `Auth utils, middleware, routes/controllers, validation, rate limiting, cookie design` (Plan **Phase 3**).

---

## Task 5 Session — Authentication, Authorization & Secure Sessions (Plan Phase 3)

### 1. Task Implemented

- **Task 5:** `Auth utils, middleware, routes/controllers, validation, rate limiting, cookie design` (Plan **Phase 3**).

### 2. Files Created and Modified

- **Created:**
  - `server/src/utils/password.js`: `hashPassword` and `verifyPassword` using `bcryptjs`.
  - `server/src/utils/jwt.js`: `generateAccessToken` (15m), `generateRefreshToken` (7d with 256-bit `jti`), `verifyAccessToken`, `verifyRefreshToken`, `hashToken` (SHA-256), `generateCsrfToken`, and `parseDurationToMs`.
  - `server/src/utils/cookies.js`: `REFRESH_COOKIE_NAME`, `CSRF_COOKIE_NAME`, `getRefreshCookieOptions`, `getCsrfCookieOptions`, `setAuthCookies`, `clearAuthCookies`.
  - `server/src/validators/auth.validator.js`: Zod schemas (`registerSchema`, `loginSchema`, `refreshSchema`, `logoutSchema`).
  - `server/src/middleware/validate.js`: `validateRequest` formatting Zod errors into `400 VALIDATION_ERROR`.
  - `server/src/middleware/auth.js`: `authenticateToken`, `optionalAuth`, `getAuthenticatedUserId`, `isOwner`, and `assertResourceOwnership` ownership-ready helpers.
  - `server/src/middleware/csrf.js`: `verifyCsrfProtection` (Origin/Referer allowlist + double-submit `X-CSRF-Token` / custom `X-Requested-With` header verification).
  - `server/src/middleware/rateLimit.js`: `createAuthRateLimiters` using `express-rate-limit` process-local memory stores.
  - `server/src/services/auth.service.js`: `registerUser`, `loginUser`, `refreshAuthSession` (atomic conditional rotation + reuse chain revocation), `logoutSession`, `getCurrentUser`.
  - `server/src/controllers/auth.controller.js`: `createAuthController(config)` for register, login, refresh, logout, and me.
  - `server/src/routes/auth.routes.js`: Mounts `/register`, `/login`, `/refresh`, `/logout`, `/me` with rate limiters, CSRF checks, Zod validation, and auth middleware.
  - `server/tests/unit/auth.utils.test.js`: Unit tests for password hashing, JWT generation/verification, cookie builders, ownership helpers, and direct CSRF middleware checks (`7` tests).
  - `server/tests/integration/auth.test.js`: MongoDB-backed integration tests using `mongodb-memory-server` (`13` tests).
- **Removed:**
  - `server/src/services/.gitkeep` (replaced by concrete service module).
- **Modified:**
  - `server/package.json` & `package-lock.json`: Added `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `express-rate-limit`, and devDependency `mongodb-memory-server`.
  - `server/src/config/env.js`: Added validated auth, cookie, and rate-limit configuration (`JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `JWT_ISSUER`, `JWT_AUDIENCE`, `BCRYPT_ROUNDS`, `COOKIE_SAME_SITE`, `COOKIE_SECURE`, `COOKIE_DOMAIN`, `COOKIE_PATH`, `AUTH_RATE_LIMIT_*`), production weak-secret/entropy checks, and `SameSite=none` requires `Secure=true` enforcement.
  - `.env.example` & `server/.env.example`: Documented auth, cookie, and rate-limit variables with placeholders only.
  - `server/src/app.js`: Added `cookieParser()` and `X-CSRF-Token` / `X-Requested-With` to CORS `allowedHeaders`.
  - `server/src/routes/index.js`: Mounted `/auth` router under `/api`.
  - `server/tests/setup.js` & `server/tests/unit/env.test.js`: Set `BCRYPT_ROUNDS=4` in test setup and expanded `parseEnv` coverage.
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 5 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 5 documentation.

### 3. API Endpoints Implemented

- `POST /api/auth/register` — Rate-limited (`registerLimiter`), Zod-validated (`name`, `email`, `password`). Creates `User` + hashed `RefreshSession`, sets `HttpOnly` refresh cookie + CSRF cookie, returns `201` `{ success: true, data: { user, accessToken, csrfToken } }`.
- `POST /api/auth/login` — Rate-limited (`loginLimiter`), Zod-validated (`email`, `password`). Normalizes email, compares bcrypt hash (including dummy hash on unknown emails), returns generic `401 INVALID_CREDENTIALS`, creates `RefreshSession`, sets cookies, returns `200` `{ success: true, data: { user, accessToken, csrfToken } }`.
- `POST /api/auth/refresh` — Rate-limited (`refreshLimiter`), CSRF-protected (`verifyCsrfProtection`). Verifies refresh JWT + atomically rotates `RefreshSession` in MongoDB, revokes successor chain on token reuse, clears cookies on failure, returns `200` `{ success: true, data: { user, accessToken, csrfToken } }`.
- `POST /api/auth/logout` — CSRF-protected (`verifyCsrfProtection`). Revokes active `RefreshSession` by SHA-256 hash if present, clears refresh and CSRF cookies, returns `200` `{ success: true, message: 'Logged out successfully' }`.
- `GET /api/auth/me` — Protected by `authenticateToken`. Loads authenticated user strictly from verified JWT `sub` (`req.user.id`), ignoring any body/query `userId`.

### 4. Security Architecture (JWT, Sessions, Cookies, CSRF, Rate Limiting)

- **Password & JWT lifecycle:** `bcryptjs` (`BCRYPT_ROUNDS=12` default; `>=10` enforced in production). Access JWT (`15m`) and refresh JWT (`7d`) use separate secrets, `HS256`, `iss` (`cloudpulse-api`), `aud` (`cloudpulse-client`), and explicit `tokenType` (`'access'` vs `'refresh'`) plus minimal payload (`sub` + `jti` on refresh).
- **Session rotation & reuse detection:** Raw refresh tokens are never persisted; MongoDB stores `SHA-256(refreshToken)`. `refreshAuthSession` atomically claims the unrevoked, unexpired session via `findOneAndUpdate({ tokenHash, userId, revokedAt: null, expiresAt: { $gt: now } })`. Concurrent refresh requests cannot produce two active successors; replay of a revoked token triggers bounded `replacedByTokenHash` chain revocation (with tombstone upsert for in-flight races) and returns `401 REFRESH_TOKEN_REUSED`. Server explicitly enforces `expiresAt > now` without relying on MongoDB TTL cleanup.
- **Cookie & CSRF design (dev vs. prod):**
  - `cloudpulse_refresh_token` is `HttpOnly`, `path: '/api/auth'`, `sameSite: 'lax'` & `secure: false` in local HTTP dev (`COOKIE_SAME_SITE=none` & `COOKIE_SECURE=true` enforced for cross-origin HTTPS production, optional shared parent `COOKIE_DOMAIN`).
  - `verifyCsrfProtection` checks `Origin` (or `Referer` fallback) against `config.corsOrigins` AND requires either a double-submit `X-CSRF-Token` matching `cloudpulse_csrf_token` or a non-simple `X-Requested-With` header (blocking cross-site HTML forms and `no-cors` fetches).
  - **Limitation:** In cross-origin deployments where frontend JS cannot read `cloudpulse_csrf_token` on a cold reload, `POST /api/auth/refresh` relies on browser-enforced `Origin` + `X-Requested-With` CORS preflight rather than the readable cookie; browser/proxy environments that strip `Origin` and `Referer` require a same-origin readable CSRF cookie.
- **Rate limiting:** Process-local in-memory `express-rate-limit` limiters (`AUTH_RATE_LIMIT_WINDOW_MS=900000`, `AUTH_RATE_LIMIT_MAX=10`, `AUTH_RATE_LIMIT_REFRESH_MAX=30`), returning `429 RATE_LIMIT_EXCEEDED`. **Limitation:** Counters are per-process and not shared across horizontally scaled instances (Redis out of scope for V1).

### 5. Tests Executed and Database-Backed vs. Mocked Coverage

- **Unit tests (`server/tests/unit/auth.utils.test.js`, `7` tests):** Verified bcrypt password hashing/comparison, JWT lifetimes/claims/cross-type rejection/expiration, cookie options, direct CSRF middleware rejection of bad/null origins, and `authenticateToken`/`optionalAuth`/`assertResourceOwnership` (using a mocked `findUserById` callback).
- **MongoDB-backed integration tests (`server/tests/integration/auth.test.js`, `13` tests):** Executed against live ephemeral MongoDB (`mongodb-memory-server` `8.0.17`, Mongoose connected, indexes synced). Verified real persistence, duplicate email `11000` conflict handling, password hashing, `RefreshSession` SHA-256 storage, `Set-Cookie` attributes (`HttpOnly`, `SameSite`, `Path`, `Secure` in production), refresh rotation, reuse detection + successor chain revocation, concurrent `Promise.all` refresh safety, server-side `expiresAt` & `revokedAt` rejection, CSRF Origin/Referer/header validation, logout revocation & cookie clearing, `429` rate limiting on register/login/refresh, and immunity of `/api/auth/me` to spoofed `userId` query/body params.
- **Verification commands (actual results):**
  - `npm exec --workspace server -- vitest run tests/unit/auth.utils.test.js tests/integration/auth.test.js`: **Passed** (`2` files, `20` tests passed).
  - `npm run test --workspace server`: **Passed** (`11` files, `53` tests passed).
  - `npm run build --workspace server`: **Passed** (exit code `0`).
  - `npm run lint` & `npm run lint --workspace server`: **Passed** (exit code `0`, `0` errors, `0` warnings).
  - `npm run format:check`: **Passed** (`All matched files use Prettier code style!`).
  - `npm test`: **Passed** (`53` server + `7` client = `60` tests passed).
  - `npm run build`: **Passed** (exit code `0`).

### 6. Known Limitations & Next Task

- **Known limitations:** In-memory rate limiters are process-local (no Redis in V1); `mongodb-memory-server` npm postinstall was bypassed with `MONGOMS_DISABLE_POSTINSTALL=1` due to a pre-existing stale external cache lockfile (`8.2.6.lock`) in the user cache directory, and integration tests ran explicitly against cached binary version `8.0.17`.
- **Remaining tasks:** Tasks **6–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Exact next recommended task:** **Task 6** — `SSRF protection utility with unit tests` (Plan **Phase 4**).

---

## Task 6 Session — SSRF Protection Utility (Plan Phase 4)

### 1. Task Implemented

- **Task 6:** `SSRF protection utility with unit tests` (Plan **Phase 4**).

### 2. Files Created and Modified

- **Created in `server/src/utils/`:**
  - `server/src/utils/ssrf/errors.js`: `SsrfError` (extending `ApiError` with `CHECK_ERROR_CATEGORIES` `.category`), `redactUrl()`, and `mapNetworkError()` (sanitized error mapping omitting internal network/query details).
  - `server/src/utils/ssrf/ipClassifier.js`: CIDR classification using `node:net` `BlockList`, `normalizeIpAddress()`, `extractEmbeddedIpv4()` (for `::ffff:0:0/96`, `::ffff:0:0:0/96`, `64:ff9b::/96`), `isBlockedIpv4()`, `isBlockedIpv6()`, `isBlockedIp()`, and `assertPublicIp()`.
  - `server/src/utils/ssrf/urlValidator.js`: `validateTargetUrl()`, `sanitizeRequestHeaders()`, `normalizeHostname()`, `isBlockedHostname()`, and policy constants (`BLOCKED_HOSTNAMES`, `BLOCKED_HOSTNAME_SUFFIXES`, `BLOCKED_PORTS`, `BLOCKED_OUTBOUND_HEADERS`).
  - `server/src/utils/ssrf/dnsResolver.js`: `resolveAndValidateHost()` (resolves all A/AAAA records via `dns.promises.lookup(..., { all: true, verbatim: true })` under timeout and rejects if any address is blocked) and `createPinnedLookup()` (supports both single-record and Node Happy Eyeballs `{ all: true }` callbacks).
  - `server/src/utils/ssrf/safeHttpClient.js`: `executeSafeHttpRequest()` using Node native `node:http` / `node:https` with pinned `lookup`, `agent: false`, `rejectUnauthorized: true`, explicit `Host` header + TLS `servername` SNI preservation, manual redirect loop (`maxRedirects: 2`), loop detection, cross-origin custom-header stripping, deadline timeout budget, response byte caps (`Content-Length` + stream counter), and socket `connect` `remoteAddress` check.
  - `server/src/utils/ssrf.js`: Public facade exporting all SSRF utilities plus `validateResolvedTarget()`.
  - `server/tests/unit/ssrf.test.js`: `15` comprehensive unit tests covering IPv4/IPv6/IPv4-mapped ranges, hostnames, protocols, credentials, ports, headers, DNS failures, mixed DNS answers, DNS rebinding pinning, socket remoteAddress guard, redirect security, timeouts, and response-size caps.
- **Modified:**
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 6 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 6 SSRF documentation.

### 3. Security Policy & Architecture

- **Blocked IP ranges (`ipClassifier.js`):**
  - **IPv4:** `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10` (CGNAT/shared, incl. `100.100.100.200`), `127.0.0.0/8` (loopback), `169.254.0.0/16` (link-local & AWS/cloud metadata `169.254.169.254` / `169.254.170.2`), `172.16.0.0/12`, `192.0.0.0/24`, `192.0.2.0/24`, `192.88.99.0/24`, `192.168.0.0/16`, `198.18.0.0/15`, `198.51.100.0/24`, `203.0.113.0/24`, `224.0.0.0/4` (multicast), and `240.0.0.0/4` (reserved/broadcast).
  - **IPv6:** `::/96` (`::`, `::1`, deprecated IPv4-compatible), `64:ff9b:1::/48`, `100::/64`, `2001::/32` (Teredo), `2001:2::/48`, `2001:db8::/32`, `2002::/16` (6to4), `fc00::/7` (ULA private incl. `fd00:ec2::254`), `fe80::/10` (link-local), `fec0::/10`, `ff00::/8` (multicast), zone IDs (`%`), and embedded IPv4 checks on `::ffff:0:0/96`, `::ffff:0:0:0/96`, and `64:ff9b::/96`.
- **URL, hostname, port & header rules (`urlValidator.js`):**
  - Strictly `http:` and `https:` schemes; rejects embedded `username`/`password`, control chars/backslashes, URLs > `2048` chars, and WHATWG-normalized loopback forms (`0x7f000001`, `2130706433`, `0177.0.0.1`).
  - Blocks `localhost`, `localhost.localdomain`, `ip6-localhost`, `ip6-loopback`, `metadata`, `metadata.google.internal`, `metadata.goog`, `metadata.azure.internal`, `instance-data`, and `.localhost`, `.local`, `.internal`, `.localdomain`, `.arpa` suffixes.
  - Blocks internal service ports (`21, 22, 23, 25, 53, 110, 111, 135, 137-139, 143, 389, 445, 465, 587, 636, 1433, 1521, 2049, 2375, 2376, 3306, 3389, 5432, 5900, 6379, 9200, 9300, 11211, 27017, 27018`), with optional `allowedPorts` policy override.
  - Rejects sensitive/proxy/hop-by-hop headers (`Authorization`, `Proxy-Authorization`, `Cookie`, `Set-Cookie`, `Host`, `Connection`, `Keep-Alive`, `Transfer-Encoding`, `TE`, `Trailer`, `Upgrade`, `Content-Length`, `Forwarded`, `Via`, `X-Forwarded-*`, `X-Real-IP`, `True-Client-IP`, `CF-Connecting-IP`) and CRLF/null bytes in header values.
- **DNS resolution, pinning & anti-rebinding (`dnsResolver.js`, `safeHttpClient.js`):**
  - Resolves all A and AAAA records with a `3000ms` DNS timeout and rejects the entire target if any single record is prohibited.
  - Passes a pinned `lookup` function and `agent: false` to `http.request`/`https.request` so no second OS DNS lookup occurs during connection establishment; preserves original `Host` header, TLS `servername` (SNI), and `rejectUnauthorized: true`.
  - Verifies `socket.remoteAddress` on `'connect'` before completing traffic.
- **Redirect, timeout & size policy (`safeHttpClient.js`):**
  - Auto-redirects disabled; follows `301/302/303/307/308` manually up to `maxRedirects = 2`, checks visited URLs for loops, clears user custom headers across cross-origin redirects, downgrades `POST` on `301/302/303`, and runs full URL + fresh DNS validation per hop.
  - Default request timeout `10000ms` shared across DNS + hops; default response cap `1 MiB` (`1048576` bytes) checked via `Content-Length` and chunk streaming.

### 4. Tests Executed and Actual Results

- `npm exec --workspace server -- vitest run tests/unit/ssrf.test.js`: **Passed** (`1` file, `15` tests passed — mocked DNS `lookup` and mocked Node HTTP/HTTPS transports).
- `npm run test --workspace server`: **Passed** (`12` files, `68` tests passed).
- `npm run build --workspace server`: **Passed** (exit code `0`).
- `npm run lint` & `npm run lint --workspace server`: **Passed** (exit code `0`, `0` errors, `0` warnings).
- `npm run format:check`: **Passed** (`All matched files use Prettier code style!`).
- `npm test`: **Passed** (`68` server + `7` client = `75` tests passed).
- `npm run build`: **Passed** (exit code `0`).

### 5. Known Limitations & Next Task

- **Mocked network transport in unit tests:** Unit tests in `server/tests/unit/ssrf.test.js` mock DNS `lookup` and Node `http.request`/`https.request` transports; live external network behavior (real OS DNS resolver behavior, external TLS handshakes, and live cloud metadata endpoints) is not tested in offline unit tests.
- **Platform/TOCTOU DNS limitations:** Node's `dns.lookup` relies on OS `getaddrinfo` (which does not return DNS record TTLs and can reflect host `/etc/hosts` or local resolver caching). Pinning the validated IP per hop mitigates Node-level rebinding between validation and socket connect; however, OS-level resolver poisoning or NAT-layer routing outside the Node process cannot be mitigated solely in application JS.
- **Remaining tasks:** Tasks **7–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Exact next recommended task:** **Task 7** — `Monitor service, routes, controllers, validation, ownership, immediate check` (Plan **Phase 4**).

---

## Task 7 Session — Monitor CRUD APIs & Immediate Check (Plan Phase 4)

### 1. Task Implemented

- **Task 7:** `Monitor service, routes, controllers, validation, ownership, immediate check` (Plan **Phase 4**).

### 2. Files Created and Modified

- **Created:**
  - `server/src/utils/pagination.js`: `getPaginationParams()` and `buildPaginationMeta()` helpers (`limit` capped at `100`).
  - `server/src/validators/monitor.validator.js`: Zod schemas (`monitorIdParamSchema`, `createMonitorSchema`, `updateMonitorSchema` requiring `>= 1` field, `listMonitorsQuerySchema`) reusing `sanitizeRequestHeaders` for header validation.
  - `server/src/services/immediateCheck.service.js`: `runImmediateCheck()` orchestrating one immediate SSRF-safe HTTP check on monitor creation via `executeSafeHttpRequest`, guarding against concurrent duplicate immediate checks via `inFlightImmediateChecks`, persisting `CheckResult`, and updating monitor snapshot fields (`lastStatus`, `lastCheckAt`, `lastResponseTimeMs`, `lastStatusCode`, `consecutiveFailures`).
  - `server/src/services/monitor.service.js`: Ownership-scoped `createMonitor`, `listMonitors`, `getMonitorById`, `updateMonitor`, `pauseMonitor`, `resumeMonitor`, and `deleteMonitor`.
  - `server/src/controllers/monitor.controller.js`: Thin REST controller `createMonitorController(monitorOptions)`.
  - `server/src/routes/monitor.routes.js`: Authenticated `/api/monitors` router.
  - `server/tests/unit/immediateCheck.service.test.js`: `2` MongoDB-backed service tests (concurrent duplicate immediate-check guard, status-code mismatch handling without incident creation).
  - `server/tests/integration/monitors.test.js`: `8` MongoDB-backed API integration tests covering auth, ObjectId/URL/SSRF/header validation, immediate check UP/DOWN/timeout/mismatch persistence, pagination, ownership isolation, partial updates, pause/resume, and deletion policy.
- **Modified:**
  - `server/src/routes/index.js` & `server/src/app.js`: Mounted `/monitors` under `/api` and passed optional `deps.monitorOptions` for transport/lookup injection in tests.
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 7 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 7 documentation.

### 3. API Routes, Ownership, Immediate Check & Deletion Policy

- **Authenticated endpoints (all require Bearer JWT via `authenticateToken`):**
  - `POST /api/monitors` (`201`): Validates payload with Zod + `validateResolvedTarget` (SSRF + DNS) + `sanitizeRequestHeaders`, creates `Monitor` owned by `req.user.id`, executes one immediate check via `runImmediateCheck`, returns `{ success: true, data: { monitor, immediateCheck } }`.
  - `GET /api/monitors` (`200`): Paginated (`page`, `limit <= 100`), filterable (`isActive`, `status`, `search`), sortable (`createdAt`, `updatedAt`, `name`, `lastCheckAt`, `lastStatus`) list scoped to `req.user.id`.
  - `GET /api/monitors/:id` (`200`): Ownership-scoped fetch returning `404` for nonexistent or other users' monitors and `400` for invalid ObjectIds.
  - `PATCH /api/monitors/:id` (`200`): Partial `$set` update preserving omitted fields; re-runs `validateResolvedTarget` when `url` changes and `sanitizeRequestHeaders` when `headers` change; returns `404` for non-owned/missing IDs.
  - `PATCH /api/monitors/:id/pause` & `PATCH /api/monitors/:id/resume` (`200`): Sets `isActive: false` / `isActive: true` scoped to `req.user.id`.
  - `DELETE /api/monitors/:id` (`200`): Ownership-scoped deletion.
- **Deletion policy:** Deleting a monitor removes the `Monitor` document and its associated `CheckResult` documents (`CheckResult.deleteMany({ monitorId, userId })`) while deliberately preserving `Incident` documents for historical outage and SLA auditability.

### 4. Tests Executed and Actual Results

- `npm exec --workspace server -- vitest run tests/unit/immediateCheck.service.test.js tests/integration/monitors.test.js`: **Passed** (`2` files, `10` tests passed; MongoDB-backed via `mongodb-memory-server` `8.0.17`, mocked DNS `lookup` and Node HTTP/HTTPS transports).
- `npm run test --workspace server`: **Passed** (`14` files, `78` tests passed).
- `npm run build --workspace server`: **Passed** (exit code `0`).
- `npm run lint` & `npm run lint --workspace server`: **Passed** (`0` errors, `0` warnings).
- `npm run format:check`: **Passed** (`All matched files use Prettier code style!`).
- `npm test`: **Passed** (`78` server + `7` client = `85` tests passed).
- `npm run build`: **Passed** (exit code `0`).

### 5. Known Limitations & Next Task

- **Mocked network transport in tests:** Integration and service tests inject mocked DNS `lookup` and HTTP/HTTPS transports into `validateResolvedTarget` and `executeSafeHttpRequest`; live external endpoints are not contacted during automated tests.
- **Scheduled checks & incidents deferred:** Monitors created/resumed with `isActive: true` are ready for Task 10 scheduling, and `consecutiveFailures` increments on failed immediate checks without creating `Incident` documents (Task 9).
- **Remaining tasks:** Tasks **8–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Exact next recommended task:** **Task 8** — `Check execution service + CheckResult persistence` (Plan **Phase 5**).

---

## Task 8 Session — Reusable Check Execution Service + CheckResult Persistence (Plan Phase 5)

### 1. Task Implemented

- **Task 8:** `Check execution service + CheckResult persistence` (Plan **Phase 5**).

### 2. Files Created and Modified

- **Created:**
  - `server/src/services/checkExecution.service.js`: Exports `executeMonitorCheck(monitorOrId, options)` and `isMonitorCheckInFlight(monitorId)`.
  - `server/tests/unit/checkExecution.service.test.js`: `6` MongoDB-backed tests covering successful checks, expected-status mismatches, timeouts, network errors, response-time persistence, consecutive failure increment & reset, paused/deleted/mid-flight-deleted monitor safety, concurrent execution prevention, database error propagation, and zero incident creation.
- **Modified:**
  - `server/src/services/immediateCheck.service.js`: Refactored `runImmediateCheck()` to delegate directly to `executeMonitorCheck()` while preserving Task 7's return contract (`{ monitor, checkResult }` or `null`).
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 8 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 8 documentation.

### 3. Service Design & Key Guarantees

- **Single reusable execution path:** Both Task 7 immediate checks and future Task 10 scheduled checks share `executeMonitorCheck(monitorOrId, options)` via `executeSafeHttpRequest` (SSRF-safe URL/DNS/IP-pinning/redirect/timeout/size pipeline).
- **Eligibility & race safety:** Fetches fresh `Monitor` state from MongoDB before executing HTTP requests; skips `DELETED` (`!monitor`) and `PAUSED` (`!monitor.isActive`) monitors without issuing HTTP calls or writing `CheckResult`s. Also verifies `Monitor.findOneAndUpdate(...)` succeeds after the HTTP call before creating `CheckResult`, preventing orphaned `CheckResult` documents if a monitor is deleted mid-flight.
- **Process-local concurrency lock:** Uses an in-memory `Set` (`inFlightMonitorChecks`) keyed by `monitorId` with `try / finally` release. Overlapping calls return `{ executed: false, skipped: true, reason: 'IN_FLIGHT' }`. **Limitation:** Single-process only; distributed locking across multiple server instances is not implemented in V1.
- **Atomic failure counter ownership:** `executeMonitorCheck` uniquely updates `consecutiveFailures` (`$set: { consecutiveFailures: 0 }` on `UP`; `$inc: { consecutiveFailures: 1 }` on `DOWN`) and leaves `Incident` creation/resolution to Task 9.
- **DB error separation:** Only HTTP/SSRF/DNS/timeout/network errors inside `executeSafeHttpRequest` are caught and classified as `DOWN` `CheckResult`s; unexpected Mongoose/MongoDB errors propagate directly rather than being masked as endpoint network failures.

### 4. Tests Executed and Actual Results

- Focused check-execution tests (`npm exec --workspace server -- vitest run tests/unit/checkExecution.service.test.js tests/unit/immediateCheck.service.test.js tests/integration/monitors.test.js`): **Passed** (`3` files, `16` tests passed).
- `npm run test --workspace server`: **Passed** (`15` files, `84` tests passed).
- `npm test`: **Passed** (`84` server + `7` client = `91` tests passed).
- `npm run lint` & `npm run lint --workspace server`: **Passed** (`0` errors, `0` warnings).
- `npm run format:check`: **Passed**.
- `npm run build`: **Passed** (server ESM syntax checks + client `vite build`).

### 5. Known Limitations & Next Task

- **Mocked network transport in tests:** Automated tests use live `mongodb-memory-server` (`8.0.17`) with mocked DNS `lookup` and Node HTTP/HTTPS transports; live external endpoints are not contacted.
- **Single-process locking:** `inFlightMonitorChecks` prevents overlapping checks within one Node process only.
- **Remaining tasks:** Tasks **9–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Exact next recommended task:** **Task 9** — `Incident lifecycle service (idempotent create/resolve, consumes count)` (Plan **Phase 5**).

---

## Task 9 Session — Incident Lifecycle Service (Plan Phase 5)

### 1. Task Implemented

- **Task 9:** `Incident lifecycle service (idempotent create/resolve, consumes count)` (Plan **Phase 5**).

### 2. Files Created and Modified

- **Created:**
  - `server/src/services/incident.service.js`: Exports `INCIDENT_FAILURE_THRESHOLD` (`2`), `getIncidentDurationMs(incident)`, `openOrUpdateIncident({ monitor, checkResult })`, `resolveOpenIncident({ monitor, checkResult })`, and `processCheckIncident({ monitor, checkResult })`.
  - `server/tests/unit/incident.service.test.js`: `4` MongoDB-backed tests (with `Incident.syncIndexes()` active) covering 1st-failure skip, 2nd-failure `OPEN`, 3rd/4th-failure idempotent update without duplicates, recovery `RESOLVED`, repeated `UP` no-op, new outage creating a new `OPEN` incident, concurrent `E11000` race protection, and DB error propagation.
- **Modified:**
  - `server/src/services/checkExecution.service.js`: Integrated `processCheckIncident({ monitor: updatedMonitor, checkResult })` after `Monitor.findOneAndUpdate` and `CheckResult.create`; returns `incident` and `incidentAction` in check results.
  - `server/tests/unit/checkExecution.service.test.js`: Updated the 2nd-failure/recovery test assertions to verify `incidentAction` (`OPENED` -> `RESOLVED`).
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 9 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 9 documentation.

### 3. Incident Lifecycle Behavior & Architecture

- **Single counter owner:** `executeMonitorCheck()` uniquely updates `Monitor.consecutiveFailures`; `incident.service.js` consumes `monitor.consecutiveFailures` without double-incrementing.
- **Threshold & idempotent opening:** `openOrUpdateIncident()` skips when `consecutiveFailures < 2`. Once `>= 2`, it performs an atomic `Incident.findOneAndUpdate({ monitorId, status: 'OPEN' }, { $setOnInsert: { ...startedAt, resolvedAt: null }, $set: { failureReason, lastFailureStatusCode }, $max: { failureCount } }, { upsert: true, includeResultMetadata: true })`, preserving `startedAt` across repeated outage failures. Concurrent `E11000` duplicate-key races on the partial unique index `{ monitorId: 1, status: 1 }` (`status: 'OPEN'`) fall back to updating the winning `OPEN` document.
- **Idempotent resolution:** `resolveOpenIncident()` atomically transitions `{ monitorId, userId, status: 'OPEN' }` to `RESOLVED` with `resolvedAt`, `recoveryStatusCode`, and `resolutionNote`, returning `action: 'NONE'` when no `OPEN` incident exists.
- **Deletion consistency & DB errors:** Because `checkExecution.service.js` exits early if `Monitor.findOneAndUpdate` returns `null` (mid-flight deletion), deleted monitors never create `CheckResult` or `Incident` records. Unexpected MongoDB errors propagate directly.

### 4. Tests Executed and Actual Results

- Focused incident & check-execution tests (`npm exec --workspace server -- vitest run tests/unit/incident.service.test.js tests/unit/checkExecution.service.test.js`): **Passed** (`2` files, `10` tests passed).
- `npm run test --workspace server`: **Passed** (`16` files, `88` tests passed).
- `npm test`: **Passed** (`88` server + `7` client = `95` tests passed).
- `npm run lint` & `npm run lint --workspace server`: **Passed** (`0` errors, `0` warnings).
- `npm run format:check`: **Passed**.
- `npm run build`: **Passed** (server ESM syntax checks + client `vite build`).

### 5. Known Limitations & Next Task

- **Mocked network transport in tests:** Automated tests use live `mongodb-memory-server` (`8.0.17`) with real `Incident` partial unique indexes and mocked DNS/HTTP transports.
- **Scheduler deferred:** Periodic scheduled execution (`node-cron`) belongs to **Task 10**.
- **Remaining tasks:** Tasks **10–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Exact next recommended task:** **Task 10** — `node-cron scheduler with per-monitor lock, startup, graceful shutdown` (Plan **Phase 5**).

---

## Task 10 Session — Monitoring Scheduler, Per-Monitor Lock, Startup & Graceful Shutdown (Plan Phase 5)

### 1. Task Implemented

- **Task 10:** `node-cron scheduler with per-monitor lock, startup, graceful shutdown` (Plan **Phase 5**).

### 2. Files Created and Modified

- **Created:**
  - `server/src/jobs/monitor.scheduler.js`: `createMonitorScheduler(options)`, `isMonitorDue(monitor, now)`, and singleton `monitorScheduler` using `node-cron` (`* * * * *`).
  - `server/tests/unit/monitor.scheduler.test.js`: `7` tests covering idempotent start/stop, `intervalMinutes` eligibility, bounded keyset-paginated batch discovery, tick & per-monitor overlap prevention, error isolation & DB error safety, mid-tick paused/deleted monitor skipping, and graceful shutdown + `createServerLifecycle` ordering.
- **Removed:**
  - `server/src/jobs/.gitkeep` (replaced by concrete scheduler module).
- **Modified:**
  - `server/package.json` & `package-lock.json`: Added `node-cron` (`^4.6.0`).
  - `server/src/server.js`: Extracted `createServerLifecycle()` (auto-executed only when run directly), starting `monitorScheduler.start()` strictly after `connectDatabase()` and HTTP server bind, and stopping `monitorScheduler.stop({ waitForInFlight: true, timeoutMs: SHUTDOWN_TIMEOUT_MS })` before `disconnectDatabase()` on `SIGTERM`/`SIGINT`/fatal errors.
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 10 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 10 documentation.

### 3. Scheduler Design & Deployment Limitations

- **1-minute `node-cron` master tick + bounded keyset batches:** Runs `* * * * *` and queries `{ isActive: true, _id: { $gt: lastId } }` in bounded batches (`DEFAULT_BATCH_SIZE = 100`) sorted by `_id`, evaluating `isMonitorDue(monitor, now)` against each monitor's `intervalMinutes` (with up to `10s` jitter tolerance, capped at `10%` of interval) and running due checks with bounded concurrency (`DEFAULT_CHECK_CONCURRENCY = 10`) via `executeMonitorCheck()`.
- **Overlap & error isolation:** `isTickRunning` prevents overlapping scheduler ticks; `executeMonitorCheck()` enforces the per-monitor `inFlightMonitorChecks` lock and skips paused/deleted monitors; `Promise.allSettled` + per-monitor `try/catch` ensures one monitor's failure never halts other monitors and logs only `monitorId` and `message` (never URLs, credentials, or query strings).
- **Graceful shutdown:** `monitorScheduler.stop()` stops/destroys the `node-cron` task immediately and awaits active `inFlightExecutions` up to `SHUTDOWN_TIMEOUT_MS` (`10000ms`) before closing MongoDB.
- **Single-process limitation:** Both `MonitorScheduler` and `inFlightMonitorChecks` are **process-local only**; distributed locking is not implemented. Running multiple backend instances concurrently against the same database will execute duplicate scheduled checks unless external leader election or a distributed queue is added in a future version.

### 4. Tests Executed and Actual Results

- Focused scheduler tests (`npm exec --workspace server -- vitest run tests/unit/monitor.scheduler.test.js`): **Passed** (`1` file, `7` tests passed).
- `npm run test --workspace server`: **Passed** (`17` files, `95` tests passed).
- `npm test`: **Passed** (`95` server + `7` client = `102` tests passed).
- `npm run lint` & `npm run lint --workspace server`: **Passed** (`0` errors, `0` warnings).
- `npm run format:check`: **Passed**.
- `npm run build`: **Passed** (server ESM syntax checks + client `vite build`).

### 5. Remaining Tasks & Next Recommended Task

- **Remaining tasks:** Tasks **11–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Exact next recommended task:** **Task 11** — `Scheduler + incident integration tests` (Plan **Phase 5/8**).

---

## Task 11 Session — Scheduler + Incident Integration Tests (Plan Phase 5/8)

### 1. Task Implemented

- **Task 11:** `Scheduler + incident integration tests` (Plan **Phase 5/8**).
- No production code changes were required; all scheduler, check execution, and incident lifecycle paths worked as designed.

### 2. Files Created and Modified

- **Created:**
  - `server/tests/integration/schedulerIncident.test.js`: `6` MongoDB-backed integration tests using `mongodb-memory-server` (`8.0.17`) with `Monitor.syncIndexes()`, `CheckResult.syncIndexes()`, and `Incident.syncIndexes()`, exercising `createMonitorScheduler()` + `executeMonitorCheck()` + `processCheckIncident()` end-to-end with mocked DNS/HTTPS transports.
- **Modified:**
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 11 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 11 documentation.

### 3. Integration Scenarios Covered

1. **Scheduled execution & persistence:** Due active monitor is discovered, checked, `CheckResult` is persisted, and `Monitor` (`lastStatus`, `lastCheckAt`, `lastResponseTimeMs`, `lastStatusCode`, `consecutiveFailures`) is updated.
2. **Incident lifecycle (creation, duplicate prevention, recovery, subsequent outage):** Multi-tick progression verifies: 1st failure leaves `0` incidents (`consecutiveFailures = 1`), 2nd failure creates `1` `OPEN` incident, 3rd failure updates the existing `OPEN` incident without duplicates, recovery resolves the `OPEN` incident with `resolvedAt` and `recoveryStatusCode`, and a subsequent 2-failure outage opens a new `OPEN` incident.
3. **Paused & deleted monitors:** Skipped without HTTP calls, `CheckResult`s, or `Incident`s.
4. **Failure isolation:** One monitor's `CONNECTION_ERROR` does not prevent other due monitors in the same tick from completing (`UP`).
5. **Tick overlap protection:** Concurrent `runTick()` calls skip the overlapping tick with `{ skipped: true, reason: 'TICK_IN_PROGRESS', checkedCount: 0 }`.
6. **Bounded pagination & concurrency:** `batchSize: 2` and `concurrency: 2` across `5` active due monitors processes all `5` monitors while capping concurrent HTTP requests at `<= 2`.

### 4. Tests Executed and Actual Results

- Focused integration tests (`npm exec --workspace server -- vitest run tests/integration/schedulerIncident.test.js`): **Passed** (`1` file, `6` tests passed).
- `npm run test --workspace server`: **Passed** (`18` files, `101` tests passed).
- `npm test`: **Passed** (`101` server + `7` client = `108` tests passed).
- `npm run lint` & `npm run lint --workspace server`: **Passed** (`0` errors, `0` warnings).
- `npm run format:check`: **Passed**.
- `npm run build`: **Passed** (server ESM syntax checks + client `vite build`).

### 5. Known Limitations & Next Recommended Task

- **Mocked network transport:** Tests mock DNS `lookup` and Node `httpsTransport` at the network boundary; live external endpoints are not contacted.
- **Deterministic tick timestamps:** Multi-tick interval tests pass advancing `Date` arguments to `scheduler.runTick(now)` rather than waiting real 5-minute intervals or overriding Mongoose/MongoDB driver timers.
- **Remaining tasks:** Tasks **12–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Exact next recommended task:** **Task 12** — `Analytics service (stats, trends, incident summary) with tests` (Plan **Phase 6**).

---

## Task 12 Session — Analytics Service (Plan Phase 6)

### 1. Task Implemented

- **Task 12:** `Analytics service (stats, trends, incident summary) with tests` (Plan **Phase 6**).
- Routes and controllers are intentionally deferred to **Task 13**.

### 2. Files Created and Modified

- **Created:**
  - `server/src/services/analytics.service.js`: Exports `CHECK_RESULT_RETENTION_DAYS`, `ANALYTICS_RANGE_MS`, `resolveDateWindow()`, `getMonitorOverview()`, `getUptimeTrends()`, `getResponseTimeTrends()`, and `getIncidentSummary()`.
  - `server/tests/unit/analytics.service.test.js`: `5` MongoDB-backed tests (`mongodb-memory-server` `8.0.17`) covering zero-monitor/zero-check behavior, user isolation, UP/DOWN/pending/active/paused counts, uptime & response-time formulas (including `null` response times), UTC bucket boundaries and empty buckets, incident summary ordering/duration, and date/retention/ObjectId validation.
- **Modified:**
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 12 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 12 documentation.

### 3. Formulas, Date Conventions & Retention Policy

- **Half-open UTC window `[from, to)`:** `checkedAt >= from && checkedAt < to` (and `startedAt` when filtering incidents by date). Supports explicit `from`/`to` or shorthand `range` (`24h`, `7d`, `30d`, default `24h`).
- **Uptime formula:** `(upChecks / totalChecks) * 100` rounded to 2 decimal places when `totalChecks > 0`, and `null` when `totalChecks === 0` (never silently defaults empty windows or buckets to `100%`).
- **Response-time average:** MongoDB `$avg` over valid numeric `responseTimeMs >= 0` (explicitly excluding `null` values); returns `null` when `sampleCount === 0`.
- **UTC trend buckets:** Uses MongoDB `$dateTrunc` (`timezone: 'UTC'`) with `unit` `'hour'` (auto-selected for spans `<= 48h`) or `'day'` (auto-selected for spans `> 48h`), filling missing buckets in the `[from, to)` range with `null` metrics.
- **30-day TTL retention:** `CheckResult` has a `2,592,000`-second (30-day) TTL index on `checkedAt`. `resolveDateWindow()` exposes `retentionDays: 30` and `historyTruncatedByRetention: true` when `from` predates the 30-day cutoff.

### 4. Tests Executed and Actual Results

- Focused analytics tests (`npm exec --workspace server -- vitest run tests/unit/analytics.service.test.js`): **Passed** (`1` file, `5` tests passed).
- `npm run test --workspace server`: **Passed** (`19` files, `106` tests passed).
- `npm test`: **Passed** (`106` server + `7` client = `113` tests passed).
- `npm run lint`: **Passed** (`0` errors, `0` warnings).
- `npm run format:check`: **Passed**.
- `npm run build`: **Passed** (server ESM syntax checks + client `vite build`).

### 5. Known Limitations & Next Recommended Task

- **30-day check history ceiling:** `CheckResult` documents older than 30 days are asynchronously removed by MongoDB TTL cleanup; long-range analytics beyond 30 days cannot reconstruct deleted check points.
- **UTC bucket alignment:** Trend buckets are aligned to UTC hours/days rather than per-user local timezones.
- **Remaining tasks:** Tasks **13–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Exact next recommended task:** **Task 13** — `Dashboard, history, incident routes with pagination` (Plan **Phase 6**).

---

## Task 13 Session — Dashboard, History & Incident APIs (Plan Phase 6)

### 1. Task Implemented

- **Task 13:** `Dashboard, history, incident routes with pagination` (Plan **Phase 6**).

### 2. Files Created and Modified

- **Created:**
  - `server/src/services/history.service.js`: Exports `assertOwnedMonitorIfProvided()` and `listCheckHistory(userId, query)`.
  - `server/src/services/dashboard.service.js`: Exports `getDashboardData(userId, query)`.
  - `server/src/validators/analytics.validator.js`: Zod schemas `dashboardQuerySchema`, `checkHistoryQuerySchema`, `listIncidentsQuerySchema`, and `incidentIdParamSchema`.
  - `server/src/controllers/dashboard.controller.js`, `server/src/controllers/history.controller.js`, `server/src/controllers/incident.controller.js`: Thin authenticated controllers delegating to services.
  - `server/src/routes/dashboard.routes.js`, `server/src/routes/check.routes.js`, `server/src/routes/incident.routes.js`.
  - `server/tests/integration/analyticsRoutes.test.js`: `5` Supertest + MongoDB-backed integration tests covering authentication, empty dashboard, populated dashboard + query validation + user isolation, paginated/filtered check history + 30-day TTL retention, and paginated/filtered incidents + detail lookup.
- **Modified:**
  - `server/src/services/incident.service.js`: Added `listIncidents(userId, query)` and `getIncidentById(userId, incidentId)`.
  - `server/src/routes/monitor.routes.js`: Added `GET /api/monitors/:id/checks`.
  - `server/src/routes/index.js`: Mounted `/dashboard`, `/checks`, and `/incidents`.
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 13 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 13 documentation.

### 3. API Endpoints & Conventions

- `GET /api/dashboard` — Query params: `range` (`24h` | `7d` | `30d`), `from`, `to`, `bucket` (`hour` | `day`), `monitorId`, `recentIncidentsLimit` (`1..50`), `recentChecksLimit` (`1..50`). Returns `{ success: true, data: { overview, uptimeTrends, responseTimeTrends, incidentSummary, recentChecks } }`.
- `GET /api/checks` & `GET /api/monitors/:id/checks` — Query params: `page` (`>= 1`), `limit` (`1..100`, default `20`), `monitorId`, `status` (`UP` | `DOWN`), `range`, `from`, `to`. Returns `{ success: true, data: { checks, pagination, retention } }` ordered by `{ checkedAt: -1, _id: -1 }`.
- `GET /api/incidents` — Query params: `page` (`>= 1`), `limit` (`1..100`, default `20`), `status` (`OPEN` | `RESOLVED`), `monitorId`, `from`, `to`. Returns `{ success: true, data: { incidents, pagination } }` ordered by `{ startedAt: -1, _id: -1 }`.
- `GET /api/incidents/:id` — Returns `{ success: true, data: { incident } }` with populated monitor context and `durationMs`.
- **Ownership & Validation:** All routes require `authenticateToken`. Invalid ObjectIds or invalid query parameters return `400 VALIDATION_ERROR`; nonexistent or non-owned monitors/incidents return `404`.

### 4. Tests Executed and Actual Results

- Focused API tests (`npm exec --workspace server -- vitest run tests/integration/analyticsRoutes.test.js`): **Passed** (`1` file, `5` tests passed).
- `npm run test --workspace server`: **Passed** (`20` files, `111` tests passed).
- `npm test`: **Passed** (`111` server + `7` client = `118` tests passed).
- `npm run lint`: **passed**.
- `npm run format:check`: **passed**.
- `npm run build`: **passed** (server ESM syntax checks + client `vite build`).

### 5. Known Limitations & Next Recommended Task

- **30-day check history ceiling:** `listCheckHistory` defaults to the 30-day TTL window and sets `retention.historyTruncatedByRetention: true` when an explicit `from` date predates the 30-day cutoff.
- **Remaining tasks:** Tasks **14–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Exact next recommended task:** **Task 14** — `Auth context, axios interceptors (401 refresh, withCredentials), auth pages` (Plan **Phase 7**).

---

## Task 14 Session — Frontend Authentication (Plan Phase 7)

### 1. Task Implemented

- **Task 14:** `Auth context, axios interceptors (401 refresh, withCredentials), auth pages` (Plan **Phase 7**).

### 2. Files Created and Modified

- **Created:**
  - `client/src/services/apiClient.js`: Reusable Axios instance (`baseURL: import.meta.env.VITE_API_BASE_URL || '/api'`, `withCredentials: true`, in-memory `accessToken`/`csrfToken` management, `X-Requested-With` & `X-CSRF-Token` headers, single-flight `401` refresh & retry interceptor, `extractApiErrorMessage`).
  - `client/src/services/authService.js`: `loginRequest`, `registerRequest`, `logoutRequest`, `getCurrentUserRequest`.
  - `client/src/context/AuthContext.jsx` & `client/src/hooks/useAuth.js`: `AuthProvider` and `useAuth()` managing `{ user, isLoading, isAuthenticated, login, register, logout, refreshUser }` with `StrictMode`-safe single initialization via `GET /api/auth/me`.
  - `client/src/components/auth/ProtectedRoute.jsx` & `client/src/components/auth/PublicOnlyRoute.jsx`: Route guards preserving intended `location.state.from` destination and rendering accessible loading states.
  - `client/src/tests/AuthFlow.test.jsx` -> `client/tests/AuthFlow.test.jsx` (`5` tests) & `client/tests/ApiClient.test.js` (`4` tests).
- **Modified:**
  - `client/package.json` & `package-lock.json`: Added `axios`.
  - `client/src/pages/LoginPage.jsx`, `client/src/pages/RegisterPage.jsx`, `client/src/pages/AuthPages.css`: Functional accessible forms with client-side validation, password visibility toggle, pending submission disablement, and sanitized server error banners.
  - `client/src/components/layout/Sidebar.jsx` & `Sidebar.css`: Displays authenticated user name/email and working `Sign Out` button.
  - `client/src/App.jsx`: Wrapped `AppRoutes` with `AuthProvider`, `ProtectedRoute`, and `PublicOnlyRoute`.
  - `client/tests/AppLayout.test.jsx` & `client/tests/AppRouting.test.jsx`: Updated to supply `AuthProvider` for authenticated shell vs. public auth route assertions.
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` & `docs/implementation-report.md`.

### 3. Auth Architecture & Token Handling

- **Zero browser storage:** Neither access tokens nor refresh tokens are stored in `localStorage` or `sessionStorage`. Refresh tokens remain in the backend's `HttpOnly` cookie, and access/CSRF tokens stay in module memory in `apiClient.js`.
- **Single-flight 401 refresh:** Concurrent `401` responses share one `POST /api/auth/refresh` promise and retry once via `_retry = true`. Auth endpoints (`/auth/login`, `/auth/register`, `/auth/refresh`, `/auth/logout`) bypass refresh. Refresh failure clears in-memory tokens and invokes `authFailureHandler` to clear `AuthContext` user state.

### 4. Tests Executed and Actual Results

- `npm run test --workspace client`: **Passed** (`4` files, `16` tests passed).
- `npm test`: **Passed** (`111` server + `16` client = `127` tests passed).
- `npm run lint`: **Passed**.
- `npm run format:check`: **Passed**.
- `npm run build`: **Passed** (server ESM syntax checks + client `vite build`).

### 5. Known Limitations & Next Recommended Task

- **Visual inspection:** Automated Vitest + RTL tests verified DOM behavior and accessibility attributes; live browser visual inspection at desktop/mobile viewports was not performed in this session.
- **Remaining tasks:** Tasks **15–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Exact next recommended task:** **Task 15** — `Monitor pages (list, create/edit, detail)` (Plan **Phase 7**).

---

## Task 15 Session — Monitor Management UI (Plan Phase 7)

### 1. Task Implemented

- **Task 15:** `Monitor pages (list, create/edit, detail)` (Plan **Phase 7**).

### 2. Files Created and Modified

- **Created:**
  - `client/src/services/monitorService.js`: Reusable API client functions for monitor CRUD, pause/resume, and paginated monitor check history (`/api/monitors`, `/api/monitors/:id/checks`).
  - `client/src/utils/formatters.js`: `getMonitorId`, `formatDateTime`, `formatResponseTime`.
  - `client/src/components/monitors/MonitorStatusBadges.jsx`: Distinct `HealthStatusBadge` (`UP`/`DOWN`/`Pending`) and `ActiveStateBadge` (`Active`/`Paused`).
  - `client/src/components/monitors/DeleteMonitorDialog.jsx`: Accessible confirmation modal with `Escape` key support and error display.
  - `client/src/components/monitors/MonitorForm.jsx` & `MonitorForm.css`: Shared controlled form for create and edit modes with schema-aligned validation, blocked-header security checks (`Authorization`, `Cookie`, `Host`, `Proxy-Authorization`), and duplicate-submission protection.
  - `client/src/pages/MonitorFormPage.jsx`: Route container handling `/monitors/new` and `/monitors/:id/edit`.
  - `client/tests/MonitorPages.test.jsx`: `6` Vitest + RTL tests covering protected routes, loading/empty/error/retry states, pause/resume & delete confirmation, create validation & submission, edit pre-fill & update, and detail check-history pagination + not-found handling.
- **Modified:**
  - `client/styles/global.css`: Added semantic status pill (`.pill-success`, `.pill-warning`, `.pill-danger`) and `.btn-danger` tokens.
  - `client/src/App.jsx`: Added protected routes `/monitors/new` and `/monitors/:id/edit`.
  - `client/src/pages/MonitorsPage.jsx` & `MonitorsPage.css`: Responsive monitor inventory with search, status/active filters, pagination, pause/resume, and delete modal.
  - `client/src/pages/MonitorDetailPage.jsx` & `MonitorDetailPage.css`: Monitor configuration, last check summary, edit/pause/resume/delete controls, and paginated check history table.
  - `client/tests/AppRouting.test.jsx`: Updated routing test to mock `monitorService`.
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` & `docs/implementation-report.md`.

### 3. Tests Executed and Actual Results

- `npm run test --workspace client`: **Passed** (`5` files, `22` tests passed).
- `npm test`: **Passed** (`111` server + `22` client = `133` tests passed).
- `npm run lint`: **Passed**.
- `npm run format:check`: **Passed**.
- `npm run build`: **Passed** (server ESM syntax checks + client `vite build`).

### 4. Known Limitations & Next Recommended Task

- **Mocked API boundary in UI tests:** Automated UI tests mock `monitorService.js` and do not run live browser sessions against a running Express + MongoDB backend.
- **Remaining tasks:** Tasks **16–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Exact next recommended task:** **Task 16** — `Dashboard page with SVG charts + incident pages` (Plan **Phase 7**).

---

## Task 16 Session — Dashboard, SVG Charts & Incident Pages (Plan Phase 7)

### 1. Task Implemented

- **Task 16:** `Dashboard page with SVG charts + incident pages` (Plan **Phase 7**).

### 2. Files Created and Modified

- **Created:**
  - `client/src/services/dashboardService.js`: `getDashboardRequest(params)` (`GET /api/dashboard`).
  - `client/src/services/incidentService.js`: `listIncidentsRequest(params)` (`GET /api/incidents`) and `getIncidentRequest(id)` (`GET /api/incidents/:id`).
  - `client/src/components/charts/TrendLineChart.jsx` & `TrendCharts.css`: Accessible native SVG line charts (`viewBox="0 0 600 220"`, `role="img"`, `<title>`, `<desc>`, tooltips) that split contiguous non-null segments so empty/null buckets never render false `100%` or `0ms` lines.
  - `client/src/pages/IncidentDetailPage.jsx`: Incident timeline, duration, failure count, last failure status/reason, and recovery details with not-found handling.
  - `client/tests/DashboardAndIncidents.test.jsx`: `4` Vitest + RTL tests covering protected routes, dashboard loading/error/retry/empty states, date-range refetching, SVG chart zero/one/gapped-null rendering, and incident list/filter/detail/not-found workflows.
- **Modified:**
  - `client/src/utils/formatters.js`: Added `formatPercentage` and `formatDuration`.
  - `client/src/pages/DashboardPage.jsx` & `DashboardPage.css`: Real-data KPIs, date-range selector (`24h`/`7d`/`30d`), native SVG charts, recent incidents, and recent check activity.
  - `client/src/pages/IncidentsPage.jsx` & `IncidentsPage.css`: Paginated incident table with `OPEN`/`RESOLVED` filtering.
  - `client/src/App.jsx`: Added protected route `/incidents/:id`.
  - `client/tests/AppRouting.test.jsx`: Added `dashboardService` and `incidentService` mocks.
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` & `docs/implementation-report.md`.

### 3. Tests Executed and Actual Results

- `npm run test --workspace client`: **Passed** (`6` files, `27` tests passed).
- `npm test`: **Passed** (`111` server + `27` client = `138` tests passed).
- `npm run lint`: **Passed**.
- `npm run format:check`: **Passed**.
- `npm run build`: **Passed** (server ESM syntax checks + client `vite build`).

### 4. Known Limitations & Next Recommended Task

- **Mocked API boundary in UI tests:** Automated UI tests mock `dashboardService.js` and `incidentService.js`; live browser visual inspection was not performed in this session.
- **Remaining tasks:** Tasks **17–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Exact next recommended task:** **Task 17** — `Frontend tests (Vitest + RTL)` (Plan **Phase 8**).

---

## Task 17 Session — Frontend Test Coverage Strengthening (Plan Phase 8)

### 1. Task Implemented

- **Task 17:** `Frontend tests (Vitest + RTL)` (Plan **Phase 8**).
- No production code changes were required; audit of Tasks 14–16 tests identified missing coverage for utility formatters, API error extraction, form validation edge cases, `DeleteMonitorDialog` keyboard/error handling, stale request protection, pagination, and optional/missing API fields.

### 2. Files Created and Modified

- **Created:**
  - `client/tests/UtilitiesAndForms.test.jsx`: `4` tests covering `formatDateTime`, `formatResponseTime`, `formatPercentage`, `formatDuration`, `getMonitorId`, `extractApiErrorMessage`, `MonitorForm` validation edge cases (invalid protocol, embedded credentials, status codes, interval, timeout, `POST` body, duplicate submit guard), and `DeleteMonitorDialog` `Escape` dismissal + error alert.
  - `client/tests/WorkflowEdgeCases.test.jsx`: `3` tests covering `MonitorsPage` filtering + pagination + stale-response protection, `IncidentsPage` error/retry + pagination + deleted-monitor fallback, and `DashboardPage` null/optional fields.
- **Modified:**
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 17 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 17 documentation.

### 3. Tests Executed and Actual Results

- Focused new tests (`npm exec --workspace client -- vitest run tests/UtilitiesAndForms.test.jsx tests/WorkflowEdgeCases.test.jsx`): **Passed** (`2` files, `7` tests passed).
- `npm run test --workspace client`: **Passed** (`8` files, `34` tests passed).
- `npm test`: **Passed** (`111` server + `34` client = `145` tests passed).
- `npm run lint`: **Passed**.
- `npm run format:check`: **Passed**.
- `npm run build`: **Passed** (server ESM syntax checks + client `vite build`).

### 4. Known Limitations & Next Recommended Task

- **Mocked network boundaries:** Frontend Vitest + RTL suites mock service modules / Axios adapters rather than running a real browser (Cypress/Playwright) against a live Express + MongoDB server.
- **Remaining tasks:** Tasks **18–19** in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remain `[ ]` pending.
- **Exact next recommended task:** **Task 18** — `README, API.md, ARCHITECTURE.md, SECURITY.md, deployment notes` (Plan **Phase 8**).

---

## Task 18 Session — Project Documentation (Plan Phase 8)

### 1. Task Implemented

- **Task 18:** `README, API.md, ARCHITECTURE.md, SECURITY.md, deployment notes` (Plan **Phase 8**).

### 2. Files Created and Modified

- **Created:**
  - `docs/API.md`: Complete REST API reference covering `/api/health`, `/api/auth/*`, `/api/monitors/*`, `/api/dashboard`, `/api/checks`, and `/api/incidents/*`.
  - `docs/ARCHITECTURE.md`: Frontend/backend architecture, Mermaid flow diagram, folder responsibilities, auth/check/scheduler/incident lifecycles, and MongoDB indexes/30-day TTL retention.
  - `docs/SECURITY.md`: Authentication, JWT/cookie rotation, CSRF protection, rate limiting, Zod validation, SSRF protection pipeline, secrets validation, and residual risks.
- **Modified:**
  - `README.md`: Comprehensive project overview, workspace scripts, setup, `.env.example` configuration, MongoDB Atlas + optional `docker-compose.yml`, deployment/operational notes, honest screenshots/demo status, and transparent Code0 vs. Antigravity attribution.
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 18 complete (`[x]`).
  - `docs/implementation-report.md`: Appended Task 18 documentation.

### 3. Tests Executed and Actual Results

- `npm test`: **Passed** (`111` server + `34` client = `145` tests passed).
- `npm run lint`: **Passed**.
- `npm run format:check`: **Passed**.
- `npm run build`: **Passed** (server ESM syntax checks + client `vite build`).

### 4. Known Limitations & Next Recommended Task

- **Documentation-only task:** No production code was modified; screenshots and live deployment URLs remain pending.
- **Remaining tasks:** Task **19** (`GitHub Actions CI (lint, test, build — no typecheck)`) in `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md` remains `[ ]` pending.
- **Exact next recommended task:** **Task 19** — `GitHub Actions CI (lint, test, build — no typecheck)` (Plan **Phase 8**).

---

## Task 19 Session — GitHub Actions CI (Plan Phase 8)

### 1. Task Implemented

- **Task 19:** `GitHub Actions CI (lint, test, build — no typecheck)` (Plan **Phase 8**).

### 2. Files Created and Modified

- **Created:**
  - `.github/workflows/ci.yml`: GitHub Actions CI workflow (`CloudPulse CI`).
- **Modified:**
  - `.code0/tasks/6b2b9e499fdaa47ee654b2b5.md`: Marked Task 19 complete (`[x]`) — all 19 tasks in the approved V1 plan are now complete.
  - `docs/implementation-report.md`: Appended Task 19 documentation.

### 3. Workflow Configuration & MongoDB Test Strategy

- **Triggers:** `push` and `pull_request` targeting `main` and `develop`.
- **Permissions & Concurrency:** `permissions: contents: read`; `concurrency` cancels in-progress runs per `${{ github.workflow }}-${{ github.ref }}`.
- **Environment:** `ubuntu-latest` with `actions/checkout@v4` and `actions/setup-node@v4` (`node-version: '24'`, npm cache keyed on `package-lock.json`).
- **Steps (in order):** `npm ci`, `npm run lint`, `npm run format:check`, `npm test`, `npm run build` (zero TypeScript/typecheck steps).
- **MongoDB tests:** Server integration/model/service tests use `mongodb-memory-server` (`8.0.17` default), which is self-contained and requires no external MongoDB Atlas credentials or service container.

### 4. Local Verification Results

- `npx prettier --check .github/workflows/ci.yml` & `npm run format:check`: **Passed** (also validates YAML formatting).
- `npm run lint`: **Passed**.
- `npm test`: **Passed** (`111` server + `34` client = `145` tests passed).
- `npm run build`: **Passed** (server ESM syntax checks + client `vite build`).

### 5. Pending GitHub-Side Verification

- Because changes are committed locally only and **not pushed** to GitHub, an actual GitHub Actions runner execution on GitHub remains pending until pushed.

---

## Final Technical Readiness Audit Session

### 1. Audit Findings & Fixes

- **Medium — CSRF Cookie Name Mismatch (`client/src/services/apiClient.js`):** `readCsrfCookie()` checked for `cloudpulse_csrf=` instead of the backend's actual `CSRF_COOKIE_NAME` (`cloudpulse_csrf_token`). Fixed `readCsrfCookie()` to read `cloudpulse_csrf_token=` so double-submit `X-CSRF-Token` headers work after full page reloads, and added a regression test in `client/tests/ApiClient.test.js`. Also aligned cookie names in `docs/API.md` and `docs/SECURITY.md`.
- **No Critical or High security/functional defects found:** SSRF (IPv4/IPv6 private/loopback/link-local/reserved/metadata blocking, multi-record DNS validation, IP pinning + socket `connect` check, manual redirect revalidation up to `2` hops, cross-origin header stripping, `BLOCKED_PORTS`, `1 MiB` response cap, timeouts), auth (`bcryptjs`, `15m` access / `7d` refresh rotation + reuse detection, `HttpOnly` cookies, CSRF, rate limiting), Zod validation, ownership isolation, production error masking, and secret strength checks all passed inspection.

### 2. End-to-End Express + MongoDB Integration Verification

- **Created:** `server/tests/integration/e2eWorkflow.test.js` (`1` comprehensive test against real `createApp()` + `MongoMemoryServer` `8.0.17` with all model indexes synced, mocking only external DNS/HTTPS transport).
- **Workflows verified:** Register & login -> cookie + CSRF refresh rotation -> monitor creation + immediate SSRF-safe check -> monitor status & check history -> pause/resume/edit -> scheduled ticks -> 2-failure incident opening -> recovery resolution -> dashboard analytics -> monitor deletion -> logout & post-logout refresh rejection (`401`).

### 3. Verification Results

- `npm test`: **Passed** (`21` server files / `112` tests + `8` client files / `35` tests = `147` tests passed).
- `npm run lint`: **Passed**.
- `npm run format:check`: **Passed**.
- `npm run build`: **Passed**.

---

## UI/UX Engineering Audit & Interface Redesign

### 1. Visual & Source Audit Findings

- **Chrome DevTools Blocker:** Live browser screenshot capture could not run in this environment because Chrome remote debugging (`DevToolsActivePort`) was unavailable; all findings and fixes were verified via source inspection, CSS token alignment, Vitest + React Testing Library (`jsdom`), ESLint, Prettier, and Vite production builds.
- **Topbar Placeholder Bug (`client/src/components/layout/AppLayout.jsx`):** The authenticated topbar still rendered a stale `Sign In` link (`/login`) and `5 min default interval` pill left over from the Task 3 shell. Replaced with the authenticated user status chip and a `New Monitor` (`/monitors/new`) primary action.
- **Missing Danger Tokens (`client/src/pages/AuthPages.css`):** `.auth-alert` referenced undefined `--color-danger-bg` and `--color-danger-border` variables. Added complete semantic surface/border tokens (`--color-danger-soft`, `--color-danger-border`, `--color-success-border`, `--color-warning-border`, `--control-height-*`, `tabular-nums`, and `prefers-reduced-motion`) in `client/styles/global.css`.
- **Unused Placeholder Files:** Removed obsolete `PlaceholderCard.jsx` and `PlaceholderCard.css`.
- **Mobile Table Overflow & Dialog Focus:** Added `.data-table-responsive` stacked mobile table presentation with `data-label` attributes on `MonitorDetailPage.jsx` and `IncidentsPage.jsx`, and auto-focused the safe `Cancel` button in `DeleteMonitorDialog.jsx`.

### 2. Verification Results

- `npm test`: **Passed** (`21` server files / `112` tests + `8` client files / `35` tests = `147` tests passed).
- `npm run lint`: **Passed**.
- `npm run format:check`: **Passed**.
- `npm run build`: **Passed** (server ESM syntax checks + client `vite build`).

---

## Final UI/UX Polish, Browser Verification & Assignment Readiness (`code0/ui-ux-work`)

### 1. Formatting & Line-Ending Standardization

- Added `.gitattributes` (`* text=auto eol=lf`) and `.editorconfig` (`end_of_line = lf`, `indent_style = space`, `indent_size = 2`) to eliminate Windows CRLF/LF Prettier mismatches.
- Ran `npm run format` across the workspace; `npm run lint` and `npm run format:check` both pass cleanly without disabling any ESLint or Prettier rules.

### 2. UI/UX Completion & Mobile Fix

- Completed the redesigned CloudPulse UI across `AppLayout`, `Sidebar`, `DashboardPage`, `TrendLineChart`, `MonitorsPage`, `MonitorForm`, `MonitorDetailPage`, `IncidentsPage`, `LoginPage`, `RegisterPage`, and `global.css` using custom CSS variables and responsive layouts.
- Fixed a mobile topbar breadcrumb overlap on 3-segment routes (`/monitors/:id` at `390x844`) in `client/src/components/layout/AppLayout.css` by keeping parent breadcrumb items `flex-shrink: 0` and truncating only `.topbar-crumb-item:last-child`.

### 3. Live Browser Visual Verification & Screenshots

- Verified live rendering in headless Chrome against the local Express + MongoDB + Vite dev servers across **desktop (`1280x800`)**, **tablet (`768x1024`)**, and **mobile (`390x844`)** viewports with zero horizontal overflow (`scrollWidth <= innerWidth` on all 21 captures).
- Saved genuine screenshots in `docs/screenshots/`:
  - `dashboard-{desktop,tablet,mobile}.png`
  - `monitors-{desktop,tablet,mobile}.png`
  - `monitor-create-{desktop,tablet,mobile}.png`
  - `monitor-detail-{desktop,tablet,mobile}.png`
  - `incidents-{desktop,tablet,mobile}.png`
  - `login-{desktop,tablet,mobile}.png`
  - `register-{desktop,tablet,mobile}.png`
- Linked screenshots in `README.md`.

### 4. Final Verification Results

- `npm run lint`: **Passed** (0 errors)
- `npm run format:check`: **Passed**
- `npm test`: **Passed** (`21` server files / `112` tests + `8` client files / `36` tests = `148` tests passed)
- `npm run build`: **Passed** (server ESM syntax checks + client `vite build`)
