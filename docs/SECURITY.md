# CloudPulse Security Architecture

This document describes the security controls implemented in CloudPulse V1 as well as residual risks and operational boundaries.

---

## 1. Authentication & Session Security

- **Password Hashing:** Passwords are hashed using `bcryptjs` (`BCRYPT_ROUNDS`, default `12`, minimum `4` in test). Plaintext passwords are never stored or returned; `User.toJSON` strips `passwordHash`. Login returns generic invalid-credentials errors to avoid email enumeration.
- **JWT Access & Refresh Tokens:**
  - Access tokens expire in `15m` (`JWT_ACCESS_EXPIRES_IN`), signed with `JWT_ACCESS_SECRET`.
  - Refresh tokens are cryptographically random values signed/verified with `JWT_REFRESH_SECRET` (`7d`) and stored **only as SHA-256 hashes** in `RefreshSession` (`tokenHash`).
  - JWT payloads carry minimal claims (`sub`, `type`, `jti`, `iss`, `aud`).
- **HttpOnly Cookies & Rotation:** Refresh tokens are delivered in an `HttpOnly` cookie (`cloudpulse_refresh_token`, default path `/api/auth`), paired with a readable `cloudpulse_csrf_token` cookie. Every `POST /api/auth/refresh` rotates the token and revokes the prior `RefreshSession`. Reuse of a revoked/rotated token revokes the affected session family.
- **Frontend Token Storage:** Access and CSRF tokens are stored strictly in JavaScript module memory (`client/src/services/apiClient.js`), never in `localStorage` or `sessionStorage`.

## 2. CSRF Protection

- Cookie-authenticated endpoints (`POST /api/auth/refresh`, `POST /api/auth/logout`) are protected by `verifyCsrfProtection` (`server/src/middleware/csrf.js`):
  1. Validates `Origin` (or `Referer` origin fallback) against the explicit `CORS_ORIGIN` allowlist whenever present.
  2. Requires either a double-submit `X-CSRF-Token` header matching the `cloudpulse_csrf` cookie (using `crypto.timingSafeEqual`) OR a non-simple `X-Requested-With` custom header paired with an allowlisted origin.

## 3. Rate Limiting, CORS, Headers & Validation

- **Auth Rate Limiting:** `express-rate-limit` limits registration/login (`AUTH_RATE_LIMIT_MAX`, default `10` per `15m` window) and refresh (`AUTH_RATE_LIMIT_REFRESH_MAX`, default `30` per `15m` window), returning `429 RATE_LIMIT_EXCEEDED`.
  - _Limitation:_ Rate limiting is in-memory and process-local; multi-instance deployments require a shared store (e.g., Redis) for global limits.
- **CORS & Security Headers:** `helmet()` sets standard security headers and disables `x-powered-by`. `cors()` enforces an explicit origin allowlist (`CORS_ORIGIN`) with `credentials: true` and never permits wildcard `*` with credentials.
- **Input Validation & Ownership:** All request `params`, `query`, and `body` payloads are validated with Zod (`validateRequest`). All monitor, check-history, dashboard, and incident queries filter by `req.user.id` from the verified JWT, returning `404` for nonexistent or non-owned resources to prevent IDOR.

## 4. SSRF Protection (`server/src/utils/ssrf/`)

All monitor URL validations and outbound health-check probes pass through the SSRF pipeline:

1. **URL & Port Validation (`urlValidator.js`):** Accepts only `http:` and `https:` URLs (`<= 2048` chars), rejects embedded `username`/`password`, blocks localhost/metadata hostnames (`.localhost`, `.local`, `.internal`, `.localdomain`, `.arpa`, `metadata.google.internal`, `metadata.azure.internal`, etc.), and blocks non-HTTP administrative ports (`BLOCKED_PORTS`: FTP, SSH, Telnet, SMTP, DNS, SMB, Redis, MongoDB, etc.).
2. **DNS Resolution & IP Classification (`dnsResolver.js`, `ipClassifier.js`):** Resolves all `A` and `AAAA` records (`dns.lookup(..., { all: true })`) and rejects the target if **any** resolved IP is loopback, private (RFC1918), link-local (`169.254.0.0/16`, `fe80::/10`), CGNAT (`100.64.0.0/10`), multicast, unspecified, reserved, or IPv4-mapped IPv6 (`::ffff:...`).
3. **DNS-Rebinding Mitigation:** `createPinnedLookup()` pins the validated IP address directly into Node's `http.request`/`https.request` `lookup` option while preserving the original `Host` header and TLS `servername` (SNI) with full certificate verification enabled (`rejectUnauthorized: true`).
4. **Redirect & Transport Limits (`safeHttpClient.js`):** Automatic redirects are disabled. Up to `DEFAULT_MAX_REDIRECTS` (`2`) redirects are followed manually with full URL + DNS + IP revalidation on every hop and loop detection. Requests enforce `timeoutMs` (`1000..60000ms`), `DEFAULT_MAX_RESPONSE_BYTES` (`1 MiB`), and strip/reject sensitive outbound headers (`Authorization`, `Cookie`, `Host`, `Proxy-Authorization`, etc.).

## 5. Secrets Management & Residual Risks

- **Production Secret Guards:** `server/src/config/env.js` rejects weak/placeholder secrets (`replace-with-`, `changeme`, low entropy) and secrets shorter than `32` characters when `NODE_ENV=production`.
- **Residual Risks:**
  - Single-process rate limiting and scheduler locks are not shared across multiple replicas.
  - SSRF checks validate DNS at resolution time and pin the IP for the connection, but cannot protect against compromised upstream networks or malicious redirects within the allowed `2`-hop public budget that serve unexpected public content.
  - Automated tests mock DNS and HTTP transports; live external network behavior is not exercised in the test suite.
