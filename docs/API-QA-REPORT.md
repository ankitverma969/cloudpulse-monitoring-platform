# CloudPulse — Comprehensive API, Database & E2E QA Report

**Branch:** `code0/qa/api-endpoint-15min-validation` (branched from `origin/main` `215f4ab`)
**Test Account:** `hpvankitverma@gmail.com` (used exclusively against an isolated `MongoMemoryServer` `8.0.17` test database with an ephemeral runtime-only password; never printed or committed)
**Performed By:** Antigravity (independent QA execution; not attributed to Code0)
**Date:** 2026-12-24

---

## 1. Executive Summary

- **API & Database QA Suite (`run_api_qa.mjs`):** **`47 / 47` checks passed (`0` failed)** against real `createApp()` + `MongoMemoryServer` (`8.0.17`) + controlled local HTTP target server (DNS/loopback transport mocked only to route `qa-target.example.com` to the controlled local target while keeping real SSRF URL/IP/DNS-rebinding blocks active).
- **Frontend E2E Browser QA (`qa_frontend_e2e.mjs`):** **`15 / 15` checks passed (`0` failed)** in headless Chrome against Vite (`127.0.0.1:5174`) + isolated Express API (`127.0.0.1:3100`), with **`0` console errors** and **`0` HTTP 5xx responses**.
- **Existing Automated Regression Suite (`npm test`, `lint`, `format:check`, `build`):** Verified **`152 / 152` tests passing** (`116` server + `36` client).

---

## 2. Authentication, Session & Security QA

| Test Case                                                    | Expected                                            | Actual                   | Result   |
| ------------------------------------------------------------ | --------------------------------------------------- | ------------------------ | -------- |
| `POST /api/auth/register` invalid name/email/password        | `400`                                               | `400`                    | **PASS** |
| `POST /api/auth/login` malformed JSON body                   | `400`                                               | `400`                    | **PASS** |
| `POST /api/auth/register` valid (`hpvankitverma@gmail.com`)  | `201`, `HttpOnly` refresh (`/api/auth`), CSRF (`/`) | `201` + matching cookies | **PASS** |
| `POST /api/auth/register` duplicate email (case-insensitive) | `409`                                               | `409`                    | **PASS** |
| `POST /api/auth/login` wrong password & unknown email        | `401` (generic error)                               | `401`                    | **PASS** |
| `POST /api/auth/login` valid credentials                     | `200` + Bearer token + cookies                      | `200`                    | **PASS** |
| `GET /api/auth/me` unauthenticated & invalid JWT             | `401`                                               | `401`                    | **PASS** |
| `GET /api/auth/me` valid Bearer JWT                          | `200` (`hpvankitverma@gmail.com`)                   | `200`                    | **PASS** |
| `POST /api/auth/refresh` missing CSRF/Origin                 | `403`                                               | `403`                    | **PASS** |
| `POST /api/auth/refresh` valid rotation                      | `200` (new refresh token != old)                    | `200`                    | **PASS** |
| `POST /api/auth/refresh` reuse of rotated token              | `401` (chain revoked)                               | `401`                    | **PASS** |
| `POST /api/auth/login` rate limit (`max: 2` → 3rd request)   | `429`                                               | `429`                    | **PASS** |
| `POST /api/auth/logout`                                      | `200` + session revoked + cookies cleared           | `200`                    | **PASS** |
| `POST /api/auth/refresh` post-logout                         | `401`                                               | `401`                    | **PASS** |

---

## 3. Complete Endpoint, Method, CORS, SSRF & Database QA

| Area      | Endpoint / Check                                                                    | Expected                                                      | Actual              | Result   |
| --------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------- | -------- |
| Health    | `GET /api/health`                                                                   | `200` (`status: ok`, `database: connected`)                   | `200`               | **PASS** |
| Health    | `HEAD /api/health`                                                                  | `200`, empty body                                             | `200`, empty body   | **PASS** |
| Health    | `POST /api/health` (unsupported)                                                    | `404`                                                         | `404`               | **PASS** |
| CORS      | `OPTIONS /api/monitors` (allowed origin)                                            | `204`, `Access-Control-Allow-Origin`                          | `204`               | **PASS** |
| CORS      | Disallowed `Origin` header                                                          | `403`                                                         | `403`               | **PASS** |
| SSRF      | `POST /api/monitors` (`127.0.0.1`)                                                  | `400`                                                         | `400`               | **PASS** |
| SSRF      | `POST /api/monitors` (`169.254.169.254`)                                            | `400`                                                         | `400`               | **PASS** |
| SSRF      | `POST /api/monitors` (DNS → `127.0.0.1`)                                            | `400`                                                         | `400`               | **PASS** |
| SSRF      | `POST /api/monitors` (`Authorization` header)                                       | `400`                                                         | `400`               | **PASS** |
| Monitors  | `POST /api/monitors` (`GET`, `POST`, `HEAD`)                                        | `201` + immediate `UP` check                                  | `201` (`UP`)        | **PASS** |
| Monitors  | `GET /api/monitors?page=1&limit=2&sortBy=name&sortOrder=asc`                        | `200`, `2` items                                              | `200`               | **PASS** |
| Monitors  | `GET /api/monitors?page=999&limit=20` (empty boundary)                              | `200`, `0` items                                              | `200`, `0` items    | **PASS** |
| Monitors  | `GET /api/monitors?limit=101` (boundary)                                            | `400`                                                         | `400`               | **PASS** |
| Monitors  | `POST /api/monitors` (`Content-Type: text/plain`)                                   | `400`                                                         | `400`               | **PASS** |
| Monitors  | `GET /api/monitors/:id` invalid ObjectId                                            | `400`                                                         | `400`               | **PASS** |
| Monitors  | `GET /api/monitors/:id` owned                                                       | `200`                                                         | `200`               | **PASS** |
| AuthZ     | `GET /api/monitors/:id` non-owner IDOR                                              | `404`                                                         | `404`               | **PASS** |
| Monitors  | `PATCH /api/monitors/:id`, `/pause`, `/resume`                                      | `200` + DB state updated                                      | `200`               | **PASS** |
| Methods   | `PUT /api/monitors/:id` (unsupported)                                               | `404`                                                         | `404`               | **PASS** |
| Incidents | 1st fail (`0`), 2nd fail (`1 OPEN`), 3rd fail (`1 OPEN`), recovery (`RESOLVED`)     | `0->1->1->RESOLVED`                                           | `0->1->1->RESOLVED` | **PASS** |
| Dashboard | `GET /api/dashboard?range=24h`                                                      | `200` (`overview`, trends, `incidentSummary`, `recentChecks`) | `200`               | **PASS** |
| Checks    | `GET /api/checks` & `GET /api/monitors/:id/checks`                                  | `200` + matching persisted `CheckResult`s                     | `200`               | **PASS** |
| Incidents | `GET /api/incidents?status=RESOLVED` & `GET /api/incidents/:id`                     | `200`                                                         | `200`               | **PASS** |
| AuthZ     | `GET /api/incidents/:id` non-owner IDOR                                             | `404`                                                         | `404`               | **PASS** |
| Cleanup   | `DELETE /api/monitors/:id` deletes `CheckResult`s (`0`), preserves `Incident` (`1`) | `200`, `0` checks, `1` incident                               | `200`               | **PASS** |

---

## 4. Frontend End-to-End Browser Validation (`qa_frontend_e2e.mjs`)

- **Register → `/dashboard`:** Passed (`actual: /dashboard`)
- **Create Monitor via UI → `/monitors/:id`:** Passed (`actual: /monitors/6b2cd4709767e3fe7ac50cf2`)
- **Responsive Viewport & Overflow Checks (`scrollWidth <= innerWidth`) across `/dashboard`, `/monitors`, `/monitors/:id`, `/incidents`:**
  - Desktop (`1280x800`): `4/4` routes passed (`1280/1280`)
  - Tablet (`768x1024`): `4/4` routes passed (`753–768/768`)
  - Mobile (`390x844`): `4/4` routes passed (`390/390`)
- **Sign Out → `/login`:** Passed (`actual: /login`)
- **Browser Console Errors / HTTP 5xx:** `0` console errors, `0` HTTP 5xx responses.

---

## 5. Limitations & Distinctions

- **Isolated test database & controlled targets:** Live API QA and 15-minute runtime checks used an isolated `MongoMemoryServer` (`8.0.17`) and a controlled local HTTP target server (DNS/loopback transport mocked to route synthetic `.example.com` hosts to the local target) so real user data and external infrastructure were never touched.
- **No defects requiring production code fixes** were exposed by the 47 API/DB checks or 15 browser E2E checks.
