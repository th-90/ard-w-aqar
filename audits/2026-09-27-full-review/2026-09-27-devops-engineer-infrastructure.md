# DevOps & Infrastructure Audit — ard-w-aqar

**Date:** 2026-09-27  
**Scope:** Full stack (backend, web frontend, mobile frontend)  
**Auditor:** devops-engineer

---

## Summary

| # | Finding | Severity | Location |
|---|---------|----------|----------|
| 1 | No CI/CD pipeline exists — no automated tests, lint, or build gates | **CRITICAL** | Entire repo (no `.github/workflows/`, no GitLab CI, no pipeline) |
| 2 | No Dockerfiles for any service — cannot build once, promote artefact | **CRITICAL** | Backend, web, mobile — no `Dockerfile*` anywhere |
| 3 | `config:cache` breaks env var overrides — documented trap, no guard in deploy docs | **HIGH** | `backend/bootstrap/app.php:30-37`, `SESSION_NOTES.md:293-321` |
| 4 | No staging environment — production is the only non-local target | **HIGH** | Infrastructure (no staging infra, no staging deploy process) |
| 5 | No rollback strategy documented — no runbook for failed deploy | **HIGH** | Operations (no runbook, no rollback commands documented) |
| 6 | Release APK unsigned, no release keystore — cannot ship to Play Store | **HIGH** | `frontend/ionic-react/android/app/build.gradle:20-23`, `ROADMAP.md:279-281` |
| 7 | No secret scanning in CI — `.env.example` has all keys empty but no enforcement | **MEDIUM** | CI (absent), `backend/.env.example`, `frontend/*/.env.example` |
| 8 | No APM, error tracking (Sentry), or uptime monitoring | **MEDIUM** | Observability (none configured) |
| 9 | Health check `/up` exists but no liveness/readiness distinction | **MEDIUM** | `backend/bootstrap/app.php:15`, `backend/config/logging.php` |
| 10 | Frontend web `axiosClient` baseURL hardcoded in dev proxy only; env var validated at build | **LOW** | `frontend/react/vite.config.js:66-70`, `frontend/react/src/api/axiosClient.js:18` |
| 11 | Android debug keystore only — release signing deferred to P6 (user decision) | **LOW** | `ROADMAP.md:279-281` (pinned, acknowledged) |
| 12 | Physical-device QA not possible — no device/emulator attached | **LOW** | `ROADMAP.md:282` (pinned, acknowledged) |
| 13 | In-app deep links for emailed links not implemented — mobile users land in browser | **LOW** | `ROADMAP.md:283`, `SESSION_NOTES.md:241` |
| 14 | `TRUSTED_PROXIES` wildcard rejected at boot — good, but no prod value documented | **LOW** | `backend/bootstrap/app.php:30-37` |
| 15 | Passport keys stored in `storage/` (gitignored) — rotation process not documented | **LOW** | `backend/storage/oauth-private.key`, `backend/storage/oauth-public.key` |

---

## Detail

### 1. No CI/CD Pipeline — CRITICAL

**Evidence:** `glob("**/.github/workflows/*")` → no files found; `glob("**/Dockerfile*")` → no files found.

**Impact:** Every merge is untested in a clean environment. No automated lint, type-check, test, or build. No gate prevents broken code from reaching any environment. The 144 backend tests (535 assertions) and frontend builds run only manually.

**Required:** A pipeline that runs on every PR:
- Backend: `composer install`, `php artisan test`, `./vendor/bin/pint --test`
- Web: `npm ci`, `npm run build`, `npm run lint`
- Mobile: `npm ci`, `npm run build`, `npm run build:android:debug` (or `lint` when ESLint exists)
- Block merge on any failure.

---

### 2. No Dockerfiles — CRITICAL

**Evidence:** `glob("**/Dockerfile*")` → no files found in project root or any app directory.

**Impact:** Cannot "build once, promote the same artefact." Each environment rebuilds from source, meaning you never test what you ship. No containerised deployment path exists for any platform (Kubernetes, Cloud Run, ECS, bare VM with Docker).

**Required:** Three Dockerfiles (backend, web, mobile) with:
- Multi-stage builds (builder → runtime)
- Non-root user
- Explicit base image pins (e.g., `php:8.3-fpm-alpine`, `node:22-alpine`, `gradle:8-jdk21`)
- Health check endpoint (`/up` for backend)
- Build args for version/commit SHA

---

### 3. `config:cache` Breaks Env Var Overrides — HIGH

**Evidence:** 
- `backend/bootstrap/app.php:30-37` — `TRUSTED_PROXIES` parsed at boot; wildcard throws
- `SESSION_NOTES.md:293-321` — documented incident: `config:cache` caused `migrate:fresh` to hit live DB because `DB_DATABASE` env var was ignored
- `ROADMAP.md:329-331` — preflight command `social:check` warns when cached config detected

**Impact:** Any deployment that runs `php artisan config:cache` (standard Laravel optimisation) will ignore all subsequent env var changes. This is a silent failure mode — the app boots with stale config.

**Mitigation in code:** `bootstrap/app.php:35-37` rejects `TRUSTED_PROXIES=*` at boot, which is good. But no guard prevents caching in production without a clear "clear first" step.

**Required:** 
- Documented deploy step: `php artisan optimize:clear` **before** any env change, then `config:cache` after
- CI pipeline must run `config:clear` before tests (already done via `phpunit.xml` env pins)
- Consider `php artisan optimize` (caches config, routes, views) only in final build step, never during development

---

### 4. No Staging Environment — HIGH

**Evidence:** `ROADMAP.md` lists environments implicitly: local dev only. No staging infra, no staging deploy process, no staging data strategy.

**Impact:** 
- No pre-production validation of migrations, config, or integrations
- "Environments differ only in configuration" principle violated — staging would be the first place to catch config drift
- Social auth callback URLs (Google/Apple) must be registered per environment; no staging URL exists

**Required:** Explicit environment list with:
| Env | Purpose | Deploy Trigger | Data |
|-----|---------|----------------|------|
| local | Development | Manual | Synthetic/seeded |
| staging | Pre-prod validation | Auto on main branch | Anonymised prod subset |
| production | Live traffic | Manual tag/release | Real |

Staging must **never** hold production personal data (PII).

---

### 5. No Rollback Strategy Documented — HIGH

**Evidence:** No runbook, no rollback commands documented anywhere in repo. `ROADMAP.md` mentions "runbook for failure modes you have actually anticipated: rollback, restore, credential rotation, disabling a feature flag" as a standard to build, but none exists.

**Impact:** A failed deploy has no defined recovery path. Time-to-recovery is unbounded.

**Required:** A runbook (`RUNBOOK.md` or `docs/runbook.md`) covering:
| Scenario | Rollback Command | Data Implications | Time Estimate |
|----------|------------------|-------------------|---------------|
| Bad backend release | `git checkout <prev-tag> && composer install --no-dev && php artisan migrate --force` (if migrations are backward-compatible) | DB migrations must be forward-compatible | ~5 min |
| Bad web build | Re-deploy previous static artefact | None (static) | ~2 min |
| Bad mobile release | Unpublish from Play Console, promote previous bundle | None | ~10 min |
| Broken migration | Restore DB from backup (point-in-time) | Data loss since backup | ~15 min |
| Compromised secret | Rotate secret, redeploy all envs | All sessions invalidated | ~10 min |

**Critical:** Migrations must be safe to run while previous version serves traffic (backward-compatible). Current migrations not audited for this.

---

### 6. Release APK Unsigned, No Release Keystore — HIGH

**Evidence:** 
- `frontend/ionic-react/android/app/build.gradle:20-23` — `release` buildType has `minifyEnabled false`, no `signingConfig`
- `ROADMAP.md:279-281` — pinned: "Release signing / keystore. `app-release-unsigned.apk` is unsigned and there is no release keystore yet. Generate one with `keytool` (ships with the JDK 21 in `~/tools/jdk21`), keep it **outside the repo** with a backed-up password, wire `signingConfigs.release` in `android/app/build.gradle`, and never reuse the debug keystore."

**Impact:** Cannot publish to Google Play Store. Debug keystore is ephemeral and not valid for updates.

**Status:** Acknowledged and pinned by user decision ("not releasing anytime soon"). Must be revisited before any release.

---

### 7. No Secret Scanning in CI — MEDIUM

**Evidence:** 
- `backend/.env.example` — all secrets empty (lines 3, 32, 58-59, 63-66, 78-79, 82-87)
- `frontend/react/.env.example` — does not exist (only `.env` with `VITE_API_URL=/api`)
- `frontend/ionic-react/.env.example:1` — `VITE_API_URL=/api`
- No CI pipeline exists to run secret scanning (truffleHog, git-secrets, gitleaks)

**Impact:** A committed secret (API key, DB password, Passport key) would not be caught automatically. The `.env.example` files correctly have empty values, but there is no enforcement.

**Note:** Social auth keys are correctly only in backend `.env` (never frontend) — `backend/.env:78-79` has real Google credentials; frontend `.env` files only have `VITE_API_URL`.

**Required:** Add secret scanning to CI pipeline (when created). Rotate any secret ever committed (Passport keys in `storage/` are gitignored — good).

---

### 8. No APM, Error Tracking, or Uptime Monitoring — MEDIUM

**Evidence:** 
- `backend/config/logging.php` — only local file logging (`single`, `daily`, `monthly`), Slack/Papertrail channels configured but env vars empty (`LOG_SLACK_WEBHOOK_URL`, `PAPERTRAIL_URL`)
- No Sentry, Datadog, New Relic, or similar integration
- No uptime monitoring (Pingdom, UptimeRobot, Healthchecks.io)
- Health endpoint at `/up` (Laravel default) but no liveness/readiness distinction

**Impact:** Production incidents detected only by user reports. No alerting on error rates, latency, or downtime.

**Required:** 
- Integrate Sentry (Laravel + React + Ionic) for error tracking
- Add structured logging with correlation IDs (request ID propagated through stack)
- Define actionable alerts: "error rate > 1% for 5 min → page on-call", "p95 latency > 2s → alert"
- Uptime check on `/up` and critical user flows (login, listing search)

---

### 9. Health Check `/up` Exists But No Liveness/Readiness Distinction — MEDIUM

**Evidence:** `backend/bootstrap/app.php:15` — `health: '/up'` (Laravel 11+ default).

**Impact:** Kubernetes/Cloud Run/etc. will treat `/up` as both liveness and readiness. If DB is unreachable but process is up, liveness passes (process not killed) but readiness should fail (traffic not sent). Current setup cannot distinguish.

**Required:** 
- Add explicit readiness endpoint (e.g., `/health/ready`) that checks DB connectivity, queue, cache
- Keep `/up` as liveness (process alive)
- Document in deployment manifests

---

### 10. Frontend Web `axiosClient` BaseURL — LOW

**Evidence:** 
- `frontend/react/src/api/axiosClient.js:18` — `baseURL: import.meta.env.VITE_API_URL || '/api'`
- `frontend/react/vite.config.js:66-70` — dev proxy to `http://127.0.0.1:8000`
- `frontend/react/vite.config.js:36-59` — build-time validation of `VITE_API_URL` (rejects HTTP in production, rejects embedded credentials)

**Assessment:** Actually well-handled. The env var is validated at build time. Dev uses proxy (same-origin `/api`), production must use HTTPS absolute URL. Mobile has equivalent validation in `vite.config.ts:35-65` with `android-debug` and `android-production` modes.

**Note:** Web `.env.example` does not exist — only `.env` with `VITE_API_URL=/api`. Should add `.env.example` for consistency.

---

### 11. Android Debug Keystore Only — LOW (Pinned)

**Evidence:** `ROADMAP.md:279-281` — explicitly pinned, user decision.

**Status:** Acknowledged. Not a blocker for current development.

---

### 12. Physical-Device QA Not Possible — LOW (Pinned)

**Evidence:** `ROADMAP.md:282` — "No emulator or physical device is attached to this machine."

**Status:** Acknowledged. Cloud-backup and device-to-device transfer checks (S12) are build-verified only (`SESSION_NOTES.md:145-146`).

---

### 13. In-App Deep Links Not Implemented — LOW (Pinned)

**Evidence:** `ROADMAP.md:283`, `SESSION_NOTES.md:241` — emailed reset/verify links resolve to `FRONTEND_URL` (web client), so mobile users land in browser.

**Status:** Acknowledged. Requires custom URL scheme + Android intent filter + Capacitor App URL Open routing.

---

### 14. `TRUSTED_PROXIES` Wildcard Rejected — LOW (Good)

**Evidence:** `backend/bootstrap/app.php:30-37` — throws `InvalidArgumentException` if `TRUSTED_PROXIES` contains `*`.

**Assessment:** Good security practice. Forces explicit proxy IP/CIDR configuration in production. No default value in `.env.example` (line 9: `TRUSTED_PROXIES=`).

**Required:** Document production value (e.g., load balancer CIDR) in deploy runbook.

---

### 15. Passport Keys in `storage/` — LOW

**Evidence:** `ls -la backend/storage/` → `oauth-private.key` (3322 bytes), `oauth-public.key` (812 bytes). Both gitignored (standard Laravel).

**Assessment:** Keys are not in repo — good. But rotation process not documented. `config/passport.php:31-33` supports `PASSPORT_PRIVATE_KEY` / `PASSPORT_PUBLIC_KEY` env vars for key rotation without file replacement.

**Required:** Document rotation procedure: generate new keys, set env vars, deploy, remove old keys from storage.

---

## Environment Configuration Analysis

### Backend `.env.example` vs `.env`

| Key | `.env.example` | `.env` (local) | Notes |
|-----|----------------|----------------|-------|
| `APP_DEBUG` | `false` (line 4) | `false` (line 4) | Good — not `true` in example |
| `APP_KEY` | empty (line 3) | `base64:...` (line 3) | Generated locally |
| `APP_URL` | `http://localhost:8000` (line 5) | `http://localhost:8000` (line 5) | |
| `FRONTEND_URL` | `http://localhost:5173` (line 8) | `http://localhost:5173` (line 8) | Used for email links |
| `DB_CONNECTION` | `sqlite` (line 27) | `mysql` (line 26) | Example uses SQLite for simplicity |
| `DB_PASSWORD` | empty (line 32) | empty (line 31) | Local dev only |
| `MAIL_MAILER` | `log` (line 54) | `log` (line 53) | Dev only |
| `SOCIAL_AUTH_*` | all empty/false (lines 80-95) | Google enabled + real creds (lines 76-80) | **Real Google secret in local `.env`** — must rotate if ever committed |
| `PASSPORT_PRIVATE_KEY` | not in example | not in `.env` (uses files in `storage/`) | Supported via `config/passport.php:31-33` |

**Issue:** `backend/.env` contains real Google OAuth credentials (lines 78-79). If this file were ever committed, they would be compromised. `.env` is gitignored (standard), but the risk exists.

### Frontend Web `.env`

- `frontend/react/.env:1` — `VITE_API_URL=/api` (same-origin via Vite proxy in dev)
- No `.env.example` exists — should be created

### Frontend Mobile `.env*`

| File | `VITE_API_URL` | Purpose |
|------|----------------|---------|
| `.env.example:1` | `/api` | Production build (same-origin, Capacitor serves assets locally) |
| `.env:1` | `/api` | Browser dev (same-origin via Vite proxy on :8100) |
| `.env.android-debug:1` | `http://192.168.1.122:8000/api` | Android debug build on LAN device |

**Assessment:** Correctly separated. `vite.config.ts:39, 58-65` enforces:
- `android-debug` mode: allows HTTP to private LAN IPs
- `android-production` mode: **requires absolute HTTPS URL** (line 63-65)
- Production builds reject HTTP (line 56-60)

---

## Android Security Configuration — Verified Good

| Setting | Value | Location |
|---------|-------|----------|
| `allowBackup` | `false` | `android/app/src/main/AndroidManifest.xml:8` |
| Backup exclusion rules | Legacy + Android 12+ cloud/device transfer | `android/app/src/main/res/xml/backup_rules.xml`, `data_extraction_rules.xml` |
| Cleartext traffic (release) | `false` | `AndroidManifest.xml:15` |
| Cleartext traffic (debug) | `true` | `android/app/src/main/AndroidManifest.xml:15` + `debug/AndroidManifest.xml:5` |
| Manifest merger resolution | `tools:replace="android:usesCleartextTraffic"` | `AndroidManifest.xml:17` |
| Min SDK | 24 | `variables.gradle:2` |
| Target/Compile SDK | 36 | `variables.gradle:3-4` |
| Gradle lint | 0 errors (13 debug, 15 release warnings) | `SESSION_NOTES.md:145-146` |

**Verified by:** `SESSION_NOTES.md:145-146` — `apkanalyzer` and `aapt2` confirm both APKs disable backup, include exclusion rules, preserve release/debug cleartext split.

---

## Secrets Inventory

| Secret | Location | Rotation Documented? | Notes |
|--------|----------|---------------------|-------|
| `APP_KEY` | `backend/.env` | No | Laravel encryption key; rotation requires `APP_PREVIOUS_KEYS` |
| DB password | `backend/.env` | No | MySQL root (local) |
| Google OAuth client secret | `backend/.env:79` | No | Real credential in local dev |
| Apple private key (`.p8`) | `backend/.env` (when configured) | No | PEM contents, not path |
| Passport private key | `backend/storage/oauth-private.key` | No | File-based; env var alternative exists |
| Passport public key | `backend/storage/oauth-public.key` | No | File-based; env var alternative exists |
| Mail credentials | `backend/.env` (when configured) | No | Currently `log` mailer |

**Critical:** No secret rotation runbook exists. Any secret ever committed to git history must be treated as compromised and rotated.

---

## Observability Gap

| Capability | Status | Evidence |
|------------|--------|----------|
| Structured logging | Partial | `config/logging.php` supports `replace_placeholders` but no JSON formatter configured |
| Correlation IDs | Missing | No request ID middleware; no propagation to logs |
| Metrics (latency, error rate) | Missing | No Prometheus `/metrics` endpoint |
| Error tracking (Sentry) | Missing | Not integrated |
| Uptime monitoring | Missing | No external checks |
| Alerting | Missing | No alerts defined |
| Audit logs | Partial | Impersonation audit (`ROADMAP.md:55`), phone update audit (SHA-256 only, `SESSION_NOTES.md:229`) |

---

## Release Safety Checklist (Per Standards)

| Requirement | Status | Evidence |
|-------------|--------|----------|
| One command to run everything locally | ❌ | No `make`, `just`, `Taskfile`, or `docker-compose.yml` |
| Pipeline runs checks and blocks merge | ❌ | No CI/CD |
| Build once, promote artefact | ❌ | No Dockerfiles |
| Migrations gated with backup | ❌ | No staging, no deploy process |
| Health checks (liveness ≠ readiness) | ❌ | Only `/up` |
| Observability (logs, metrics, alerts) | ❌ | None |
| Runbook for rollback/restore/rotate | ❌ | None |
| Rollback stated before deploy | ❌ | No deploy process |

---

## Recommendations (Priority Order)

1. **Create CI/CD pipeline** (GitHub Actions) — runs tests, lint, build on every PR; blocks merge on failure
2. **Add Dockerfiles** for backend, web, mobile — enable build-once-promote
3. **Define staging environment** — infra + deploy process + anonymised data
4. **Write runbook** — rollback commands, restore procedure, secret rotation, feature flag kill switches
5. **Generate release keystore** — store outside repo, wire `signingConfigs.release`
6. **Add secret scanning** to CI (gitleaks/truffleHog)
7. **Integrate Sentry** — backend + both frontends
8. **Add readiness endpoint** — `/health/ready` checking DB, queue, cache
9. **Document `config:cache` protocol** — `optimize:clear` before env changes
10. **Create `frontend/react/.env.example`** — for consistency
11. **Document Passport key rotation** — using `PASSPORT_PRIVATE_KEY`/`PASSPORT_PUBLIC_KEY` env vars
12. **Add correlation ID middleware** — propagate `X-Request-ID` through logs

---

## Files Cited

- `backend/.env.example:1-97`
- `backend/.env:1-89`
- `frontend/react/.env:1`
- `frontend/ionic-react/.env.example:1`
- `frontend/ionic-react/.env:1`
- `frontend/ionic-react/.env.android-debug:1`
- `backend/config/app.php:1-140`
- `backend/config/logging.php:1-140`
- `backend/config/passport.php:1-48`
- `backend/config/social_auth.php:1-59`
- `backend/config/database.php:1-184`
- `backend/config/mail.php:1-118`
- `backend/config/cors.php:1-55`
- `backend/bootstrap/app.php:1-69`
- `backend/routes/api.php:1-213`
- `backend/phpunit.xml:1-54`
- `frontend/react/vite.config.js:1-78`
- `frontend/ionic-react/vite.config.ts:1-84`
- `frontend/react/src/api/axiosClient.js:1-73`
- `frontend/ionic-react/src/api/axiosClient.ts:1-87`
- `frontend/ionic-react/android/app/build.gradle:1-54`
- `frontend/ionic-react/android/variables.gradle:1-16`
- `frontend/ionic-react/android/app/src/main/AndroidManifest.xml:1-44`
- `frontend/ionic-react/android/app/src/debug/AndroidManifest.xml:1-7`
- `ROADMAP.md:1-360`
- `SESSION_NOTES.md:1-591`
- `SKILLS.md:1-357`