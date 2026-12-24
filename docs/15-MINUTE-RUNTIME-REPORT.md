# CloudPulse — 15-Minute Continuous Runtime QA Report

**Branch:** `code0/qa/api-endpoint-15min-validation`
**Performed By:** Antigravity (independent runtime QA; not attributed to Code0)
**Window:** `2026-12-24T08:14:12.471Z` to `2026-12-24T08:30:39.795Z` (`16` observations, `16m 27s` total elapsed)
**Environment:** Isolated `MongoMemoryServer` `8.0.17`, Express API (`127.0.0.1:3100`), Vite Dev Server (`127.0.0.1:5174`), `node-cron` (`* * * * *`), controlled local HTTP target (`intervalMinutes: 1`).

---

## 1. Summary of Observed Behavior

- **Server & Frontend Stability:** `0` server crashes, `0` `unhandledRejection`s, `0` `uncaughtException`s. Vite frontend (`127.0.0.1:5174`) and `/api/health` (`127.0.0.1:3100`) returned **`200` on all `16 / 16` observations** (`3–6 ms` health latency).
- **Scheduled Monitoring & Incident Lifecycle:**
  - `CheckResult` count grew steadily from `1` (`t=0m`) to `20` (`t=15m`) under `node-cron` (`* * * * *`) with `inFlightMonitorChecks` locking.
  - Controlled target outage (`targetMode = 'down'` at `t=5m`) produced **`1` `OPEN` incident** at `t=8m` after consecutive failures without duplicates.
  - Restoring the target (`targetMode = 'up'` at `t=9m`) automatically transitioned the incident to **`RESOLVED`** (`openIncidents: 0`, `resolvedIncidents: 1`) by `t=10m`.
- **JWT Expiry Verification:** `/api/dashboard` returned `200` (`14–38 ms` normal latency) for `t=0m..13m`, and returned **`401`** at `t=14m` (`08:29:39Z`) and `t=15m` (`08:30:39Z`) after the `15m` access token expired without refresh — confirming server-side JWT expiration enforcement.
- **Transient Host Pause Observed (`t=5m..6m`):** Between `08:18:12Z` and `08:21:40Z`, the local host experienced a brief idle/clock-jump pause (`~92s` and `~116s` intervals); `dbState` transiently reported `"disconnected"` (`498–517 ms` dashboard latency) and `node-cron` logged two missed-execution warnings (`08:21:39Z`), then MongoDB and `node-cron` recovered automatically by `t=7m` (`08:22:39Z`).
- **Memory & CPU:** `rssMb` settled from `181.3 MB` (`t=0m`) to `129.3 MB` (`t=15m`), `heapUsedMb` stayed bounded (`47.6 → 53.9 MB`), and cumulative CPU over `16.5` minutes was `3,625 ms` user / `938 ms` system.

---

## 2. Timestamped Runtime Observations (`t=0m` to `t=15m`)

| Min | UTC Timestamp   | Target | FE    | Health (ms) | Dash (ms)     | DB State       | Checks | Open Inc | Resolved Inc | RSS (MB) | Heap (MB) | Errors |
| --- | --------------- | ------ | ----- | ----------- | ------------- | -------------- | ------ | -------- | ------------ | -------- | --------- | ------ |
| 0   | `08:14:12.471Z` | `up`   | `200` | `200` (`3`) | `200` (`31`)  | `connected`    | `1`    | `0`      | `0`          | `181.3`  | `47.6`    | `0`    |
| 1   | `08:15:12.448Z` | `up`   | `200` | `200` (`5`) | `200` (`18`)  | `connected`    | `3`    | `0`      | `0`          | `153.8`  | `53.6`    | `0`    |
| 2   | `08:16:12.441Z` | `up`   | `200` | `200` (`4`) | `200` (`16`)  | `connected`    | `4`    | `0`      | `0`          | `154.1`  | `54.6`    | `0`    |
| 3   | `08:17:12.453Z` | `up`   | `200` | `200` (`4`) | `200` (`15`)  | `connected`    | `5`    | `0`      | `0`          | `154.1`  | `54.9`    | `0`    |
| 4   | `08:18:12.447Z` | `up`   | `200` | `200` (`3`) | `200` (`14`)  | `connected`    | `6`    | `0`      | `0`          | `154.4`  | `55.3`    | `0`    |
| 5   | `08:19:44.044Z` | `down` | `200` | `200` (`3`) | `200` (`498`) | `disconnected` | `7`    | `0`      | `0`          | `153.1`  | `55.5`    | `0`    |
| 6   | `08:21:40.232Z` | `down` | `200` | `200` (`3`) | `200` (`517`) | `disconnected` | `7`    | `0`      | `0`          | `153.4`  | `55.6`    | `0`    |
| 7   | `08:22:39.769Z` | `down` | `200` | `200` (`3`) | `200` (`17`)  | `connected`    | `10`   | `0`      | `0`          | `153.7`  | `56.3`    | `0`    |
| 8   | `08:23:39.800Z` | `down` | `200` | `200` (`5`) | `200` (`38`)  | `connected`    | `11`   | `1`      | `0`          | `154.5`  | `51.4`    | `0`    |
| 9   | `08:24:39.766Z` | `up`   | `200` | `200` (`4`) | `200` (`19`)  | `connected`    | `12`   | `1`      | `0`          | `153.7`  | `51.7`    | `0`    |
| 10  | `08:25:39.790Z` | `up`   | `200` | `200` (`5`) | `200` (`23`)  | `connected`    | `13`   | `0`      | `1`          | `154.4`  | `52.2`    | `0`    |
| 11  | `08:26:39.809Z` | `up`   | `200` | `200` (`3`) | `200` (`38`)  | `connected`    | `14`   | `0`      | `1`          | `154.4`  | `53.0`    | `0`    |
| 12  | `08:27:39.797Z` | `up`   | `200` | `200` (`5`) | `200` (`24`)  | `connected`    | `17`   | `0`      | `1`          | `128.8`  | `53.1`    | `0`    |
| 13  | `08:28:39.812Z` | `up`   | `200` | `200` (`6`) | `200` (`26`)  | `connected`    | `18`   | `0`      | `1`          | `129.1`  | `53.3`    | `0`    |
| 14  | `08:29:39.788Z` | `up`   | `200` | `200` (`4`) | `401` (`5`)   | `connected`    | `19`   | `0`      | `1`          | `129.2`  | `53.9`    | `0`    |
| 15  | `08:30:39.795Z` | `up`   | `200` | `200` (`4`) | `401` (`5`)   | `connected`    | `20`   | `0`      | `1`          | `129.3`  | `53.9`    | `0`    |

---

## 3. Live Local Dev-Server 15-Minute Run (`hpvankitverma@gmail.com`, `09:32:42Z`–`09:47:42Z`)

- **Monitors Monitored:** `6` total (`Test Health` pre-existing + `5` QA edge-case monitors at `intervalMinutes: 1`).
- **API & Scheduler Stability:** `/api/health` and `/api/dashboard?range=24h` returned **`200` on all `16 / 16` observations**; `totalChecks` incremented cleanly by `+6/min` (`240 → 325` at `t=15m`, reconciling to `337` in MongoDB 2 ticks later).
- **Root-Cause Status:**
  - `Test Incident Trigger (404 vs 200)` accounted for the expected `DOWN` state (`404 HTTP_STATUS_MISMATCH`, `1` `OPEN` incident with `failureCount: 17`, zero duplicates).
  - `Test POST Payload (201)` initial `10,007 ms` `TIMEOUT` was a transient external delay; all `16` subsequent scheduled checks returned `201` (`UP`).
  - `Test GET Web (200)` experienced transient external `TIMEOUT`s (`09:38Z` opened & `09:40Z` auto-resolved; later `09:48Z`–`09:49Z` opened a second `OPEN` incident post-window).
  - Note: `feStatus` check to `127.0.0.1:5173` returned `-1` in the Node script because Vite binds to `localhost` (`::1` on Windows); `http://localhost:5173/` was separately verified `HTTP 200`.
