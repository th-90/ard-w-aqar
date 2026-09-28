# Ard W Aqar — Session Working Notes

Operational context docked from the user's saved session summaries and a full
repo audit on 2026-09-23. `ROADMAP.md` holds the plan; this file holds the
operating procedures and traps. All three stacks are present locally.

## ✅ VERIFIED STACK FACTS (2026-09-23 audit — corrects earlier notes)
- **Backend:** Laravel **13.26** (not 11), **Passport** auth (not JWT; sanctum
  installed but unused), Intervention **v4** (GD), PHP.
- **Web:** React **19**, react-router-dom **v7** (earlier "v6-only" note was
  wrong for web), Vite 8. Bootstrap used but **undeclared** in package.json
  (hoisted copy — add `bootstrap` to deps on clean setup).
- **Mobile (ionic-react):** Ionic React 9, React 19, react-router-dom **v6**
  (here v6 is correct), Capacitor 8 scaffolded (android dir present), API URL
  via `VITE_API_URL` (`.env`: `http://192.168.1.122:8000/api`), auth token key
  `auth_token`, user key `auth_user`.
- Web `axiosClient` baseURL hardcoded `http://127.0.0.1:8000/api`; web has **no**
  401 response interceptor (mobile does). Login inputs: `id="email"`/`id="password"`
  (older `#login-*` test-id notes were obsolete).

## 🛡️ AUDIT BATCH 1 CLOSED (2026-09-23) — rules audit + first security fixes
- Full 3-app audit (backend/web/mobile, read-only) against 20 locked rules +
  security + scale. Backend: no HIGH vulns; 17 hardening items confirmed live.
- **S4:** renter booking JSON no longer contains `commission`/`host_payout`
  (`BookingController::formatBooking` now `$includePayout`, host view only).
- **S5:** public routes group wrapped in `throttle:300,1`.
- **S7:** property photo caps tightened 10 MB/8000px → **5 MB / 4000 px**
  (matches profile-picture caps + rule).
- Drive FormData with `photos[]` keys (singular `photos` trips the `array` rule).
  ALL findings S1–S11 + compliance gaps + perf list: see `ROADMAP.md` audit section.

## 🛡️ AUDIT BATCH 2 CLOSED (2026-09-23) — S2/S3/S6 + Rule 13 + backend N+1
- **S2 Passport TTL → 24h.** TRAP: TTLs are captured in
  `PassportServiceProvider::register()` when grants are registered, so they
  must be set in `AppServiceProvider::register()` (NOT boot). Login tokens go
  through the **PersonalAccessGrant → set `personalAccessTokensExpireIn()`**
  (tokensExpireIn is for other grants). `oauth_access_tokens.id` is a JWT
  string → sort by `created_at`, never `id`. Long-running `php artisan serve`
  keeps captured values from STARTUP — restart it after provider changes.
- **S6 CORS:** `config/cors.php` published (restrictive): SPA dev origins
  (:5173/:8100), `capacitor://localhost`, `http://localhost`, LAN
  `192.168.x.x:(5173|8100)` pattern only; credentials off. Preflight verified:
  allowed origin reflected, `http://evil.example` gets no ACAO header.
- **S3 web 401 interceptor:** mirrors mobile `axiosClient.ts` — 401 (or
  auth-flavoured 403) + not on /login|/signup → clear `auth_token`+`auth_user`
  → `location.replace('/login?redirect=…')`. (Web still keeps token in
  localStorage — mitigated only by short 24h TTL + interceptor.)
- **Backend N+1:** **Laravel 13 REMOVED the static resource `with()` hook**
  ("Cannot make non static method JsonResource::with() static") — eager-load
  in controllers instead. All list/show/favourites queries now eager-load
  `photos`+`primaryPhoto`(+`amenities`). `per_page` clamped 1–50, `limit` 1–100.
- **Rule 13:** `App\Rules\YouTubeUrl` added to all 6 requests (watch/embed/
  shorts/live/vi + youtu.be short; scheme http/https required). vimeo/mp4 → 422.
- Probe: 12/12 PASS (`ck-457b.mjs`). Watch login throttle (~5/min) between
  probe runs. Backend dev server restarted under `nohup … > /tmp/opencode/serve.log`.

---

## 📐 WORKING RULES (11)

1. **Security is priority #1** — never trade it for speed; flag old-code vulns.
2. **Step-by-step, ONE step at a time.**
3. **Ask for full files if content is missing — no guessing.**
4. Phase check-ins.
5. Idea evaluation (clarify → evaluate → roadmap) — see AGENTS.md.
6. `php artisan make:*` for backend file generation.
7. Shell quirks: `unlink` / `rmdir` / `/bin/rm -rf` used where plain `rm` fails.
8. Context management: milestone summaries + footer on every message.
9. Fresh-chat continuity: include current file structure.
10. Snippet-mode for edits; full files only for new files.
11. Tinker: no `use` statements, one-line multi-command, check NOT NULL columns.

---

## ⚠️ STICKY NOTES — DO NOT FORGET

**Do NOT:**
- Add a rating CTA to `DashboardHostBookingsPage.jsx` until R1 is scoped (deliberate omission).
- Pipe the renter block through `UserResource` on host bookings.
- Accept a `host_id` query param on `/host-bookings`.
- Expose `payment_intent_id` in any response.
- Fix SQLSTATE messages by regex'ing them in React — the correct fix is upstream (validation rules).
- Use `ImageManager::create()` (does not exist in Intervention v4).
- Modify `BookingController::store()` to accept a client-provided `status` (privilege-escalation risk).

**Watch for:**
- `SaleController::store()` is safe (explicit whitelist); `update()` uses
  `$request->validated()` — verify `user_id` never enters the rules.
- All 6 property Form Requests now have Finding K max/between rules ✅
  (2026-09-23). Keep `App\Rules\WholeOrHalf` in mind for any new numeric
  field that should allow halves (bathrooms etc.).
- `APP_DEBUG=false` in any demo/prod build.

---

## 🔑 KEY LEARNINGS (Finding K session)

- Raw `SQLSTATE[...]` is the PDO driver's exception string; Laravel forwards it
  verbatim when `APP_DEBUG=true`; React displays whatever the API returns —
  three-layer pass-through, the rejecting layer is MySQL.
- Validation order determines the message source: with `max:` rules Laravel
  rejects first and its human-readable message wins.
- `numeric` ≠ range-bounded; `numeric|min:1` says nothing about an upper bound.
- Schema constraints dictate rules: read the migration first (e.g. TINYINT →
  `integer|min:0|max:127`; `DECIMAL(2,1)` → max 9.9).
- Finding K is systemic, not isolated to Sale.
- **DONE 2026-09-23 (all 6/6 request classes).** New shared rule
  `App\Rules\WholeOrHalf` (bathrooms must be whole or half: 1, 1.5, 2, 2.5…).
  Bounds used: bedrooms `between:1,127` (TINYINT); bathrooms `between:1,9.9`
  + `WholeOrHalf` (DECIMAL 2,1); price `max:99999999.99` (DECIMAL 10,2);
  area `max:4294967295` (unsigned int); roommates `max:9999`; floors
  `max:500`; apartments `max:9999`. Verified live: `bedrooms:23543` →
  clean 422 on store + update for sale/personal/business; `bathrooms:1.3/1.7`
  → 422 half-step; `2.5` accepted; `price:99999999999` → 422. No probe rows
  left behind.
- **Bonus fix from probe:** `sales.type` is NOT NULL (`enum→default('apartment')`)
  but the old `StoreSaleRequest` had `type` nullable → POST without `type`
  passed validation then hit SQLSTATE 1048 → 500. Now `required` (store) and
  `sometimes` non-nullable (update) → clean 422 "Property type is required.".

---

## 🛡️ AUDIT BATCH 3 (2026-09-25) — S10 + S11 partial
- **S10 closed:** removed PAN/CVC/card-name/expiry state, validation, and UI from web `RentalReservationModal`; both clients now state demo-only and do not collect card data.
- **S11 partial:** registration duplicate email/phone checks now return the same generic validation message on both fields; database unique races are mapped to the same 422 response.
- Login and registration now use independent named rate limiters (`5/min` login, `3/min` register) rather than sharing one bucket.
- Verified backend syntax/routes, 11 tests/68 assertions, duplicate-registration response, and login `401` → `429` on the sixth attempt.
- Remaining S11 work: authenticated profile-update phone enumeration, email verification/password reset, and launch-wide security/compliance follow-up.

## 🛡️ AUDIT BATCH 4 (2026-09-25) — S1 transport policy
- User-approved policy: production is HTTPS-only; HTTP is allowed only for explicit loopback/private-network development or Android debug builds.
- Added global `ForceHttps` backend middleware outside testing and approved loopback/private-network local development; invalid transport returns `426` without sensitive details.
- `TRUSTED_PROXIES=*` now fails application boot; production reverse-proxy IPs/CIDRs must be explicitly configured.
- Added web and Ionic Vite URL validation: public HTTP, unsupported schemes, and embedded URL credentials fail builds; Android production still requires an absolute HTTPS URL.
- Added production page-origin checks to both frontend entrypoints. Existing production/debug Android cleartext settings remain split as intended.
- Verified production and local-public-host HTTP rejection, HTTPS acceptance, private local HTTP and Android-debug allowance, web production HTTPS build, both standard frontend builds, and the full backend suite (17 tests/75 assertions).
- Ionic `npm run lint` remains unavailable because `eslint` is not installed; the Ionic TypeScript/Vite build passes.

## 🛡️ AUDIT BATCH 5 (2026-09-25) — Android backup data exposure
- Confirmed the native auth token is memory-only, but the cached user object can contain email, phone, name, role, and profile data and is persisted through Capacitor Preferences.
- Set `android:allowBackup="false"` and added fail-closed legacy plus Android 12+ cloud/device-transfer exclusion rules for every app-data domain, including device-protected storage.
- XML structure, manifest attributes, and all exclusion domains passed automated assertions; the Ionic TypeScript/Vite build passed.
- Provisioned an isolated Temurin 21.0.12.1 + Android SDK 36 toolchain; Java 21 is required because Capacitor 8 compiles library sources for Java 21.
- The first release manifest merge exposed a generated Cordova-plugin cleartext conflict. The app manifest now uses `tools:replace` for `android:usesCleartextTraffic`; reruns show release `false` and debug `true`.
- Gradle debug/release manifest and resource processing pass; Android lint reports 0 errors (13 debug, 15 release warnings). Debug and unsigned release APK builds pass.
- `apkanalyzer` and `aapt2` confirm both APKs disable backup, include both exclusion-rule resources, and preserve release/debug cleartext `false`/`true`. A physical-device cloud-backup and device-to-device transfer check remains release QA.

## 📁 FILES TOUCHED IN THE PREVIOUS SESSION (kept for reference)
- `frontend/react/src/components/RentalReservationModal.jsx`
- `frontend/react/vite.config.js`
- `frontend/react/src/main.jsx`
- `frontend/ionic-react/vite.config.ts`
- `frontend/ionic-react/src/main.tsx`
- `frontend/ionic-react/android/app/src/main/AndroidManifest.xml`
- `frontend/ionic-react/android/app/src/main/res/xml/backup_rules.xml`
- `frontend/ionic-react/android/app/src/main/res/xml/data_extraction_rules.xml`
- `backend/app/Http/Middleware/ForceHttps.php`
- `backend/app/Http/Requests/RegisterationRequest.php`
- `backend/app/Http/Controllers/Api/AuthController.php`
- `backend/app/Providers/AppServiceProvider.php`
- `backend/bootstrap/app.php`
- `backend/routes/api.php`
- `backend/tests/Feature/ForceHttpsTest.php`
- `ROADMAP.md`

---

## 📎 RE-UPLOAD PRIORITY (from the user's saved summary — kept for reference)

The files below already exist in this repo, listed in the order the previous
session wanted them for review/fixing:

1. `backend/app/Http/Requests/StoreSaleRequest.php` ← Finding K fix target
2. `backend/app/Http/Requests/UpdateSaleRequest.php` ← Finding K fix target
3. `backend/app/Http/Controllers/Api/SaleController.php` ← reference
4. `backend/database/migrations/*_create_sales_table.php` ← schema reference
5. (sweep) `StoreRentPersonalRequest.php`, `UpdateRentPersonalRequest.php`,
   `StoreRentBusinessRequest.php`, `UpdateRentBusinessRequest.php`
6. (R1 scoping) `backend/app/Models/Rating.php`,
   `backend/app/Http/Controllers/Api/RatingController.php`, ratings migration

---

## 📁 FILES TOUCHED IN THE PREVIOUS RECORDED SESSION

- Backend: `BookingController.php` (`hostBookings()` + `formatBooking(includeRenter:)`),
  `routes/api.php` (`GET /host-bookings`); read-only: `SaleController.php`,
  `StoreSaleRequest.php`, `UpdateSaleRequest.php`.
- Frontend: `DashboardHostBookingsPage.jsx` (new), `App.jsx`, `DashboardLayout.jsx`
  ("Host Bookings" NavLink), `PropertyCard.jsx` + `PropertyCardDetails.jsx`
  (spec case-sensitivity fix), `bookingService.js` (`getHostBookings()`).
- Data (tinker): completed booking for R1 testing — `rent_personal_id: 1`,
  `renter_id: 8`, `host_id: 3`, `status: completed`, ~20 days past,
  `subtotal: 500 / commission: 50 / payout: 450`, `payment_reference: "MOCK-..."`.

---

## Login connectivity recovery (2026-09-25)
- Verified the seeded admin account, documented seeded-account password hashes, Passport personal-access client, OAuth keys, and Passport login/logout.
- Root cause: the development services were not running, and the native-oriented Ionic endpoint was not usable by a packaged app.
- Restored `frontend/ionic-react/.env` to same-origin `/api` for browser development and production-style web builds.
- Added `frontend/ionic-react/.env.android-debug` with `VITE_API_URL=http://192.168.1.122:8000/api`; it loads only in `android-debug` mode, while production Android still requires an explicit HTTPS URL.
- Updated the Ionic README for the mode-specific workflow and corrected its authentication description to Laravel Passport personal access tokens.
- Rebuilt and synced Android debug assets and rebuilt `app-debug.apk`; the APK contains the LAN debug API URL.
- Started Laravel on port 8000, React on port 5173, and Ionic on port 8100. Loopback and LAN health checks returned HTTP 200.
- Exact web-proxy and Ionic-proxy login/logout regressions both returned HTTP 200. Every temporary Passport token used for verification was revoked immediately.
- Verification passed: backend PHPUnit 17/17 tests with 75 assertions; web oxlint and production build; Ionic TypeScript, production-style web build, and Android-debug build; Android debug APK assembly.
- Known non-blocking debt remains: web lint warnings; Ionic Lightning CSS/chunk-size warnings; full Pint reports existing repository formatting debt; Ionic `npm run lint` cannot run because ESLint is not installed.
- Runtime note (historical, now obsolete): this machine's default PHP configuration produced extension-loading warnings, so the warning-free local server briefly used `/usr/bin/php8.4 -n` with extensions loaded explicitly. PHP was later reinstalled and the default `php` binary is clean — see the 2026-09-26 entry below. Do not use the `php8.4 -n` workaround.
- Additional files touched: `frontend/ionic-react/.env`, `frontend/ionic-react/.env.android-debug`, `frontend/ionic-react/README.md`, `frontend/ionic-react/dist/`, `frontend/ionic-react/android/app/src/main/assets/`, and the rebuilt Android debug APK.

---

## Database reseed and integrity (2026-09-25)
- Database is MySQL with migrations already applied. Re-seeding was performed using `php artisan db:seed` (non-destructive) instead of `migrate:fresh --seed`. The seeder suite (`PassportClientSeeder`, `RolePermissionSeeder`, `DemoSeeder`) idempotently restores baseline users, roles/permissions, Passport personal-access client, and demo data.
- Fixed `DemoSeeder` to delete child rows (photos, amenities, favourites, ratings) for the targeted host listings and their bookings before deleting parent listings, so re-runs no longer produce orphaned or doubled child records.
- Applied the same safe deletion to `ExtraUsersSeeder` for completeness.
- Removed a misleading credential hint from `DemoSeeder` output.
- Verified counts after repeated seeds: 9 users, 5 roles, 15 permissions, 60 listings total (20 sales, 20 rent-personals, 20 rent-businesses), 3 bookings, 1 rating, 60 photos, 106 amenities, 1 Passport personal-access client, and 0 orphans. All seeded credentials use `Password123!` and are confirmed working.
- Added `tests/Feature/DemoSeederIdempotencyTest` to assert the full seeder runs twice without duplication or orphans.
- All backend tests pass at the time of the reseed: 18/18 tests, 78 assertions. Pint: the new test file is clean; `DemoSeeder` and `ExtraUsersSeeder` pass `php -l` but still fail full-file Pint on pre-existing formatting debt (not introduced by the fix). Only `DemoSeeder` has an executed idempotency test — `ExtraUsersSeeder` shares the cleanup logic but is untested and additionally expects `user2@awa.com`/`user3@awa.com`, which the current seeders do not create.
- Runtime restored after PHP reinstall: API runs on http://0.0.0.0:8000, web on http://127.0.0.1:5173, Ionic on http://127.0.0.1:8100. Direct and proxy-based login/logout regressions returned 200 for both `admin@awa.com` and `host1@demo.test`. No unrevoked temporary tokens remain from verification.
- Runtime after reinstall: the machine default `php` is now 8.5.11 with all required extensions, so the earlier `/usr/bin/php8.4 -n` custom-extension command is obsolete. Drop it and use plain `php artisan serve`.

---

## S11 account security — backend + React web (2026-09-26)
- Product decision recorded: phone numbers **stay unique**. Enumeration is reduced, not eliminated — the residual 200-vs-422 signal is an accepted, documented risk.
- `UpdateProfileRequest`: `phone_number.unique` now returns the generic "Unable to update your profile with the provided details." A `withValidator` hook writes an audit log with **only** a SHA-256 phone fingerprint, user id, and IP — never the raw number.
- New limiter `profile-update` (10/min per user) on `PUT /auth/profile`, plus `email-verification` (3/min), `email-verification-confirm` (10/min), `password-forgot` (3/min per IP+email), and `password-reset` (5/min).
- Email verification: new `email_verification_tokens` table stores **only** a SHA-256 hash of a 64-char random token. Link is signed, time-limited (`auth.verification.expire`, default 60 min), single-use, and the row is deleted on use. Re-requesting deletes prior tokens for that user.
- `POST /auth/email/verification-link` (auth) sends the mail; `GET /auth/email/verify/{token}` (public, `signed`) verifies.
- Password reset: `POST /auth/password/forgot` returns a byte-identical 202 for known and unknown emails; `POST /auth/password/reset` uses the broker, applies the **same** password regex as registration, and **revokes every active Passport token** on success. `remember_token` is rotated.
- Email links no longer dump raw JSON at users. Both links are signature-validated server-side, then 302 to the web client: `/reset-password?token=&email=&status=ready` and `/verify-email?status=verified|invalid`. New `FRONTEND_URL` env (default `http://localhost:5173`) is trusted server-side config only, so it cannot become an open redirect. API clients still get JSON via `Accept: application/json`.
- `UserResource` now exposes `email_verified` (boolean).
- Verification is **nudge-only, no enforcement** (user decision) — nothing is gated, so the 9 existing seeded accounts with a null `email_verified_at` are not locked out.
- React web: `ForgotPasswordPage`, `ResetPasswordPage`, `VerifyEmailPage`, `EmailVerificationBanner`, a "Forgot password?" link on `LoginPage`, new `authService` helpers, and the new public paths added to the axios 401 interceptor allow-list. The banner owns its own verification state because `DashboardLayout` reads `auth_user` outside React state, and it self-heals for sessions cached before this field existed.
- Tests: `tests/Feature/AccountSecurityTest` adds 14 cases (generic phone error with no owner disclosure, fingerprint-only audit log, profile throttle, hash-only storage, single use, expiry, forged signature, identical forgot responses, token revocation on reset, weak-password and invalid-token rejection, `email_verified` exposure, and both browser redirects). **94/94 tests, 291 assertions pass** (32/183 before the P4 work; `SocialAuthConfigTest`, `RegistrationTest` and `SocialAuthVerificationTest` added since). Pint is clean on every new/changed S11 file.
- Live verification: old password 401s, new password logs in, reset token replay 422s, tampered signature 403s, plaintext token absent from the DB, verification replay redirects with `status=invalid`. Demo passwords were restored to `Password123!` and all probe Passport tokens were deleted afterwards.
- **Ionic parity (same pass):** `ForgotPasswordPage`, `ResetPasswordPage`, `VerifyEmailPage`, `EmailVerificationBanner` (mounted on `AccountPage`), the new `authService` helpers, `email_verified` on the `User` type, a "Forgot password?" button on `LoginPage`, the new public paths added to the axios 401 allow-list, and routes registered in `routes.tsx`. Ionic's `AuthContext.refresh()` already revalidates via `getMe()`, so the banner needed no extra self-heal request there. `tsc --noEmit` clean, web build and `build:android:debug` pass, `cap sync android` repackaged the web assets, and the reset flow was re-verified end to end through the Ionic proxy on :8100 (link 302 → reset 200 → replay 422).
- **Known limitation (accepted):** emailed links resolve to `FRONTEND_URL` (the web client), so a mobile user tapping the link lands in the mobile browser, not the app. Opening these links inside the app needs a custom URL scheme, an Android intent filter, and Capacitor App URL Open routing — deliberately not built here. The in-app `/reset-password` and `/verify-email` routes exist for in-app navigation.
- **Android toolchain reinstalled (RESOLVED, 2026-09-26).** The machine had lost both the JDK and the Android SDK (same reset that took the PHP toolchain), so Gradle could not start at all. Reinstalled **user-local, no sudo**: Temurin **JDK 21** → `~/tools/jdk21` (JDK 17 was tried first and *fails*: Capacitor 8's `capacitor-android` compiles with `--release 21`, so 17 is too old), Android cmdline-tools 19.0 → `~/Android/Sdk/cmdline-tools/latest`, plus `platform-tools`, `platforms;android-36`, `build-tools;36.0.0` (licenses accepted). `android/local.properties` written with `sdk.dir=/home/admin/Android/Sdk`. `JAVA_HOME`/`ANDROID_HOME`/`PATH` exported from **both `~/.bashrc` (above the interactive guard) and `~/.profile`**, because Ubuntu's `.bashrc` returns early for non-interactive shells — appending to the bottom of `.bashrc` silently does nothing. `bash -lc './gradlew --version'` now reports Gradle 8.14.3 on JVM 21.0.12.1.
- **Fresh debug APK built and verified:** `app/build/outputs/apk/debug/app-debug.apk`, 4,874,211 bytes, 2026-09-26 13:33 (supersedes the stale 2026-09-25 18:12 build). Verified it actually contains the S11 work by scanning the packaged JS inside the APK for `forgot-password`, `reset-password`, `verify-email`, `password/forgot`, `password/reset`, `email/verification-link`, and the LAN debug base URL `192.168.1.122:8000` — all FOUND. `apksigner verify` passes (CN=Android Debug), `aapt2 dump badging` confirms `com.ardwaqar.app` v1.0, minSdk 24, targetSdk 36, label "Ard W Aqar". `./gradlew lintDebug` passes with 13 cosmetic warnings (Gradle/AGP/appcompat version notices, unused template resources, splash density) and **zero errors**. Release APK is still unsigned — a real release needs its own keystore via `keytool`; never reuse the debug keystore.
- **Self-inflicted data bug caught and fixed:** an earlier `Model::whereIn(...)->update(['password' => ...])` used the query builder, which bypasses the `hashed` cast and stored 5 demo passwords in plaintext (a 6th, `renter2`, from the same mistake). Detected while re-checking demo credentials, repaired by rehashing through the model with `forceFill()->save()`, and all 9 accounts were then confirmed to log in with `Password123!`. **Never use query-builder `update()` for `password`/`email_verified_at` on this model — go through the model instance so casts apply.** All probe Passport tokens were revoked afterwards.

## 📌 Pinned (release-gated, not urgent)
User decision 2026-09-26: **"not releasing anytime soon"** — so everything that only matters at release time is deliberately deferred, not dropped. Tracked as a PINNED block at the end of P6 in `ROADMAP.md`; it must be revisited *before* any release rather than skipped.
- Release signing / keystore (`app-release-unsigned.apk` is unsigned; no release keystore exists yet).
- Physical-device QA: real-device install, cloud-backup + device-to-device transfer (finishes S12, currently build-verified only), and Google/Apple OAuth on real hardware. No device or emulator is attached to this machine.
- In-app deep links so emailed reset/verify links open the app instead of the web client.

None of this blocks day-to-day work: debug builds, the :5173 web app, the :8100 Ionic app, and the full backend test suite all work today. Do not spend effort here unless a release becomes imminent.

## P4 social auth — 10.1 + 10.2 (2026-09-26)
Feature-flagged and inert. No provider credentials exist, nothing is exposed, and no provider code path is reachable yet.

**10.1 data model.** `social_accounts` (id, `user_id` FK cascade, `provider` string(32), `provider_user_id` string(191), `avatar` string(2048) nullable, timestamps) with `unique(provider, provider_user_id)` and an index on `user_id`. Deliberately **no** access/refresh/id-token column — a test asserts those column names never appear, so the design decision cannot quietly regress. `App\Models\SocialAccount` hardens writes through mutators: `provider` must be in the config allow-list (rejects `facebook` and anything else), `provider_user_id` is trimmed and non-empty, `avatar` must be `http`/`https` (rejects `javascript:`, `data:`, and scheme-relative `//evil.test`).
- The `provider_user_id` trim came from a real bug caught in live probing: untrimmed, `" sub-3 "` and `"sub-3"` both inserted, splitting one person into two identities and defeating the unique constraint that enforces "never auto-link". Fixed and covered by tests.
- Also added `users.password_set_at` (nullable) + `User::hasPassword()`. Needed because social-only accounts still store an unguessable placeholder password, so a non-null `password` column cannot distinguish them. Backfilled for all 9 existing accounts via `COALESCE(created_at, CURRENT_TIMESTAMP)`. `password_set_at` is **not** in `$fillable` (so no request path can set it) and is in `$hidden`; it is assigned directly on the model instance in `AuthController::register` and in the password-reset success callback.

**10.2 config + flags.** `config/social_auth.php` (env-only, no closures so `config:cache` works) + `App\Support\SocialAuth` with `enabled()`, `providers()`, `supports()`, `isReady()`, `readyProviders()`. A provider is only offered when the master switch, its own switch **and** a complete credential set are all present; Apple additionally needs `team_id`/`key_id`/`private_key` because its client secret is a signed JWT. Twelve `SOCIAL_AUTH_*` keys added to `.env` and `.env.example`, all off and empty.

**Pre-existing bug found and fixed (not caused by this batch):** `POST /api/auth/register` returned **500** whenever `middle_name` was omitted. It is validated `nullable`, so omitting it is legal, but `AuthController::register` read `$data['middle_name']` unguarded → `Undefined array key`. Now `$data['middle_name'] ?? null`, with a regression test. The register path was rewritten to `new User()` + `fill()` + direct `password_set_at` assignment + `save()` for one INSERT while keeping mass-assignment protection; the unique-violation catch still fires, and the generic duplicate-identity 422 is unchanged (verified live).

**Verification (10.1–10.2):** 59/59 tests, 235 assertions. Pint clean on all new/changed files (it also removed a pre-existing dead `use App\Models\User;` import from `UserFactory`). `config:cache` succeeds. Live over HTTP: register without `middle_name` → 201 with `middle_name: null`, duplicate email → generic 422, login still 200, duplicate provider identity rejected by the DB constraint, model guards confirmed against `facebook` / `javascript:` / `//evil.test`. Probe user and probe Passport tokens cleaned up (9 users, 0 social_accounts, 0 open tokens).

**Not done yet (10.3+):** `laravel/socialite` is still **not** a dependency — nothing was installed. Provider verification, auto-provision, linking rules, the set-password flow and both clients' buttons all come next and stay blocked on real Google/Apple credentials for live testing.

## P4 social auth — 10.3 server-side provider verification (2026-09-26)
Identity verification only. **No routes, no endpoints, nothing reachable** — `/api/auth/social/*` still 404s and `readyProviders()` is `[]` in the live env. 10.4 adds the HTTP surface.

**No new composer dependency.** `firebase/php-jwt` v7 was already installed transitively via Passport, and it does JWKS (`JWK::parseKeySet`) and ES256/RS256, so nothing was added. Socialite was considered and deliberately rejected: our API is stateless (Passport bearer tokens), Socialite's `state` validation is session-based, and its `stateless()` escape hatch disables state validation entirely — which is precisely the control we cannot afford to lose on a login endpoint.

**State handling (the login-CSRF defence).** `SocialState` issues a self-contained token that is **encrypted and authenticated** with `APP_KEY` and expires in 10 min, carrying provider, client, nonce and the PKCE verifier. The nonce and verifier are therefore not readable from the URL, the token cannot be edited to change provider or client, and a captured callback URL goes stale quickly. A state minted for `google` is refused at `apple`'s callback.

**Verification.** Google: code exchange with PKCE `S256` + client secret, then userinfo over TLS with the bearer token. If an `id_token` comes back it is signature-verified against Google's JWKS and its `sub` must equal userinfo's `sub`, so the two responses cannot be mixed up to attach someone else's account. Apple: the `id_token` *is* the identity (Apple exposes no reliable userinfo), so signature, `iss`, `aud`, `exp` and `nonce` are all checked; its client secret is a short-lived ES256 JWT we mint per request from the team key rather than a stored secret. `email_verified` must be literal boolean `true` — the string `"true"` is rejected. Google gets `prompt=select_account` so no refresh token is ever issued. A non-`http(s)` avatar is discarded and control characters are stripped from names.

**Provider gating.** `ProviderRegistry::resolve()` requires the slug to be supported, the master switch on, and a complete credential set; otherwise the provider is indistinguishable from one that does not exist. Apple deliberately does **not** require a `client_secret` (it has none — we sign the JWT), so that key was removed from `config/social_auth.php` and both env files after `isReady()` wrongly demanded it.

**Bugs found and fixed while building this:**
- `SocialAuthException::generic()` passed 4 args to `Exception::__construct` → `ArgumentCountError` on *every* rejection path.
- `GoogleProvider::post()` was typed `: array` but returned a `Response` → `TypeError`.
- `firebase/php-jwt` v7 returns claims directly; `->claims()` does not exist.
- `isReady()` required a stored `client_secret` for Apple, which never has one — this alone would have made Apple permanently unavailable.
- A literal NUL byte got written into the test file while editing a control-character fixture; rewritten with `\u{0007}` instead.

**Test approach.** All 35 tests use `Http::fake()` with a generated RSA keypair (`tests/Fixtures/jwks_test.pem` + `jwks.json`) and a real P-256 key (`apple_private_key.pem`), so the whole path is exercised — including every refusal — with no credentials and **no packet leaving the machine**. Covered: state round-trip/tamper/expiry/provider-mismatch, unverified email, wrong signing key, wrong audience, wrong issuer, nonce mismatch, id_token-vs-userinfo subject mismatch, expired token, provider errors, missing access token, empty code, empty JWKS, secret non-leakage in the offered-providers payload and the authorization URL.

**Mutation-checked** (to prove the tests are not toothless): removing the `email_verified` check, loosening it to `(bool)`, and removing the state provider-mismatch check each made the relevant test fail. All three were reverted.

**Verification:** 94/94 tests, 291 assertions. Pint clean on all new/changed files. Live: no route exists, feature flag off, `readyProviders()` empty, and the offered-providers payload plus the authorization URL were confirmed to contain no secret.

## ⚠ Near-miss: config:cache made a scratch-DB command hit the LIVE database (2026-09-26)
**What happened:** I ran `php artisan config:cache`, then tried to test a fresh
migration chain on a throwaway database with
`DB_DATABASE=ard_w_aqar_scratch_phpcs php artisan migrate:fresh --force`.
**With the config cached, the `DB_DATABASE` env var is ignored** — `migrate:fresh`
dropped all 34 tables in the live `ard-w-aqar` database and wiped all demo data.
It was my error: I cached the config and then assumed an env var would still
override it.

**Recovery (verified):** the schema was rebuilt by that same `migrate:fresh`,
then `php artisan db:seed --force` restored 9 users, 5 roles, 15 permissions,
60 listings, 60 photos, 3 bookings, 106 amenities and the Passport client. The
`password_set_at` / `email_verified_at` backfill from 10.1 had run against an
empty table, so those columns were re-stamped through the model — with
`host1@demo.test` deliberately left unverified, because it is the S11 fixture
for the verification banner. Passwords verified as bcrypt, `Password123!` login
confirmed working, probe token revoked, and the three public listing endpoints
return data.

**Rules, so this cannot recur:**
1. NEVER run `migrate:fresh` (or any destructive command) while the config is
   cached. Run `php artisan optimize:clear` FIRST, then `config:cache`
   afterwards only if it was actually wanted.
2. To use a scratch database, go through `config:clear` or `--env=testing` —
   never rely on an env var overriding a cached config.
3. Prefer SQLite for throwaway migration tests:
   `DB_CONNECTION=sqlite DB_DATABASE=/tmp/scratch.sqlite php artisan migrate:fresh`
   after `optimize:clear`.

## P4 social auth — 10.4 auto-provision, linking rules, HTTP endpoints (2026-09-26)
Full backend suite now **128/128, 419 assertions** (94 + 34 new).

**Three outcomes, in this fixed order** (`AccountResolver::resolveForSignIn`):
identity already attached → sign in · no identity but **email taken → refuse**
· otherwise provision. Email is never an account key, because anyone who
registers the same address at a provider would otherwise take over the local
account. The refusal carries `reason=account_exists` so the person gets told to
sign in with their password and link from the profile — a refusal, not a merge.

**Email collision is compared case-insensitively in PHP, not left to the column
collation.** The `unique` rule and the unique index both defer to the collation,
which differs between MySQL (`*_ci`) and SQLite (case-sensitive), and a missed
collision means a duplicate account for the same address. Deciding a
never-auto-link refusal on that would be a security decision taken by the
database's accident. Social emails are also lowercased on the way in.

**No token in any URL.** The callback verifies the identity, then writes a
`social_auth_codes` row and redirects with a 64-char code. Only
`sha256(code)` is stored, so a dump of that table is worthless. The code lives
120 s and is redeemed by `POST /auth/social/exchange` for a real Passport token.
`Referrer-Policy: no-referrer` on both redirects. The model `$hidden`s
`code_hash` so it cannot leak into a debug response.

**Single-use has exactly one authority.** `claim()` decides solely via
conditional `UPDATE ... WHERE used_at IS NULL AND expires_at > now()` and
requires `affected === 1`. There is deliberately no read-then-write guard as
well: two guards for one property means one of them goes untested, and it is
the weaker one that gets relied on. Mutation-testing the `whereNull('used_at')`
clause initially came back **NOT CAUGHT** — the in-memory `used_at` pre-check
was short-circuiting it, so the test was proving nothing about concurrency.
Deleting the redundant guard made the property directly testable and both the
`used_at` and `expires_at` mutations are now caught.

**Linking cannot be aimed at someone else.** A link flow is only startable by an
authenticated user, and the target `user_id` rides **inside the encrypted
state token**, so a client cannot mint a link intent for another account. The
callback also re-checks `linkUserId === $request->user()->id`. A provider
identity already attached to a *different* account is refused with
`provider_already_linked` — never saying whose.

**Unlink refuses to orphan an account:** a passwordless user with one provider
left is blocked, so nobody can lock themselves out.

**Bugs found and fixed while building this:**
- `Route::match(['post','delete'], ..., 'link')` would have let a **DELETE reach
  the link handler**. Split into two distinct routes.
- `$user->trashed()` — `User` has no `SoftDeletes` and the table has no
  `deleted_at`/status column, so this was a fatal on every redemption.
- `email_verified_at` is **not mass-assignable**, so `fill(['email_verified_at' => ...])`
  silently did nothing and no social account was ever marked verified. Now set
  directly on the model — which is also the right door to leave shut.
- The controller called a non-existent `identityFromCallback()`; the contract is
  `verifyCode()`. The catch-all turned it into a generic failure that hid it.
- `PersonalAccessClient` did not exist in the test DB (no seeded DB carries one
  and this was the first test to mint a token), so every exchange test 500'd.
- A test "tamper" that appended a character proved nothing: base64 decoders
  ignore trailing noise and the MAC is over the plaintext, so it still verified.
  Now it corrupts a character mid-ciphertext.
- The first email-collision test would only have passed by accident of
  collation; it is now collation-independent in both code and test.

**⚠ `users.phone_number` and `users.country` are now nullable.** Both were
`NOT NULL`, and a provider gives neither, so social sign-up was impossible.
Verified safe first: the only two read sites (`UserResource:79`,
`UserProfileController:82`) pass the value straight into a JSON array, there is
no `whereNotNull`/`orderBy`/`->phone()`/concatenation anywhere, and MySQL
allows many `NULL`s under a `UNIQUE` index. `RegisterationRequest` and
`UpdateProfileRequest` still `required` it, so the only way to get a null is a
provider sign-up — and `UpdateProfileRequest` then forces a phone to be added.
The `down()` migration refuses to run rather than delete those accounts.

**⚠ Pre-existing bug fixed: `email_verification_tokens.expires_at` had
`ON UPDATE current_timestamp()`.** This server is MariaDB 10.4 with
`explicit_defaults_for_timestamp=0`, which silently appends
`DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` to the first TIMESTAMP
column — and that column was `expires_at`. Any write to a verification-token row
therefore **reset its expiry**, keeping an already-used or expired token alive.
That is an auth-token lifetime bug, not cosmetics. Fixed by declaring the column
`dateTime` (DATETIME has no implicit defaults) in both the original and a new
corrective migration, which is a no-op where the magic default was never
present and driver-aware so it is skipped on SQLite.

**Verification:** 128/128 tests, 419 assertions. Mutation-checked 10.4: dropping
the auto-link refusal, making the email check case-sensitive, dropping the
atomic `used_at` guard, dropping the expiry guard, allowing a passwordless
unlink, and honouring another account's link state each made the relevant test
fail; all reverted. Live checks: `/auth/social/providers` returns `[]` while the
flag is off, `start` → 422, a callback with a forged state writes nothing
(users/codes unchanged), and both link routes 401 without a token.

## P4 social auth — 10.5 set-password for social-only accounts (2026-09-26)
Full backend suite now **141/141, 493 assertions** (128 + 13 new).

`POST /api/auth/password/set`, authenticated, `throttle:password-set` (5/min per
user), with `SetPasswordRequest` (identical strength rules to registration and
reset, so a password accepted here is one the rest of the system accepts) and
`SetPasswordController`.

**Deliberately NOT a change-password endpoint.** An account that already has a
password is refused with a pointer to the reset flow. Without that guard this
would be "replace any account's password while holding a session", which
skips proving the old one entirely. The bearer token is the only proof — and
for a social-only account there is no password to re-ask for, so the
`hasPassword()` check IS the security boundary, not a nicety.

**Mirrors the reset flow exactly:** all active tokens are revoked, including the
caller's, and the response carries `requires_reauthentication: true` so the
client knows to send the person back through login. Same `forceFill` +
`password_set_at` + `Log::notice` shape as `PasswordResetController`, so the two
flows read identically.

`forceFill` bypasses `$fillable`, **not** the `hashed` cast — the cast runs on
attribute set, so the password is still hashed. A mutation test that swapped
this for `DB::table('users')->update()` to "simplify" it was caught and stored
the password in plaintext, which is exactly the bug that hit this codebase once
before. The comment in the controller says so.

**`has_password` added to `UserResource`, gated behind `withContact()`.** It
drives the 10.6 "choose a password" prompt, so the account holder must see it —
but on a public profile it would say *how* the account authenticates, which is
nobody else's business. Public and third-party reads get `null`, exactly as
`email` and `phone_number` already do. A test asserted the key was absent; it is
in fact present-but-null, which discloses nothing, so the assertion was corrected
to check the value can never be a boolean.

**Test harness note:** `socialOnlyUser()` drives the *real* provider sign-in to
build its fixture, so these tests start from a genuinely unguessable-password,
no-password-of-its-own account rather than a hand-made one. That needs a
`Role` row (the factory writes `role_id`) and a Passport personal-access client
in `setUp` — neither exists in a fresh test DB. The first version of the
third-party test 404'd because `/users/{id}/profile` legitimately hides accounts
with no listings and no completed bookings, so the fixture needed a listing.

**Verification:** 141/141 tests, 493 assertions. Five mutations, all caught:
dropping the `hasPassword()` guard, skipping the token revocation, omitting
`password_set_at`, writing the password without the `hashed` cast, and exposing
`has_password` publicly. Live: unauthenticated call → 401; an account that
already has a password → the refusal message, its original password still
logging in (200) and the rejected one never taking effect (401).

## P4 social auth — 10.6 web client (2026-09-26)
Web only. **The Ionic half is deliberately deferred** to the P6 deep-link work:
with no verified app scheme there is no way for a browser-based OAuth callback
to re-enter the app, so a native half built now would dead-end at the landing
page. Reassess once deep links exist.

New: `src/services/socialAuthService.js` (providers / start / exchange /
setPassword), `src/components/SocialAuthButtons.jsx`,
`src/pages/SocialAuthCallbackPage.jsx`, `src/pages/SetPasswordPage.jsx`.
Wired into `LoginPage` and `SignUpPage`; routes added in `App.jsx`.

- **The server stays the only source of truth for the flag.** The component
  fetches `GET /auth/social/providers` and renders nothing when the list is
  empty, so turning the flag off makes the buttons vanish with no second flag
  to keep in sync. A failed fetch also renders nothing: if we cannot prove what
  is offered, offering nothing is the safe answer, and it must never fail the
  password login form.
- **No token ever touches a URL.** The callback page receives the single-use
  code and redeems it over XHR, so the credential stays out of history, Referer
  headers, and access logs. It then `history.replaceState`s the query away
  before anything can fail, so the code cannot be reloaded or bookmarked.
- **The redemption is guarded against React StrictMode.** The code is
  single-use server-side, and StrictMode runs effects twice in development, so
  the second exchange would spend an already-spent code and show a bogus
  failure for a sign-in that actually worked. A ref makes it once.
- `startSocialSignIn` derives its URL from `axiosClient.defaults.baseURL`
  rather than a second env var, so it follows whatever the app already uses
  (dev proxy or real host).
- Buttons are `type="button"`: they sit inside the login form, and a default
  submit would post the empty password form instead.
- `/auth/social/callback` was added to the axios public allow-list, so a failed
  exchange is not mistaken for an expired session.

Verified: `npm run build` clean, `npm run lint` clean for the new files.
Live server still reports `{"data":[]}`.

### Two backend cleanups this exposed
- `landingUrl()` had `? '/auth/social/callback' : '/auth/social/callback'` —
  both branches identical, so the ternary was dead. `client` was then threaded
  through `start` -> state -> `successUrl`/`failure` -> `landingUrl` and
  **discarded at the end**: the redirect target depends only on
  `app.frontend_url`. Removed the dead parameter so the code no longer implies
  per-client redirects that do not exist. `client()` is kept, because it
  normalises the attempt metadata stored in the encrypted state, and a native
  client will need it once it has a base URL of its own.
- Added two tests pinning the redirect contract the web page depends on
  (landing path, `code`/`provider`/`t` params, and that an unknown `client`
  cannot steer the host).

## Incident: destroyed `tests/Feature/SocialAuthFlowTest.php` (2026-09-26)
While mutation-testing I ran
`cp /tmp/sac.bak tests/Feature/SocialAuthFlowTest.php` — but `sac.bak` was a
backup of `SocialAuthController.php`, not the test. The test file was
overwritten with the controller's source. **No git repository exists, so there
was nothing to restore from.** Root cause: reusing generic backup filenames
across files, and not asserting that a backup is of the file it is about to
overwrite.

Recovery:
1. `.phpunit.result.cache` still held all 36 test names, so the required
   surface was recovered exactly. A filesystem search confirmed no other copy
   existed.
2. Rebuilt the file against the intact production code, reusing the
   provider-faking helpers from the surviving sibling `SetPasswordTest`.
3. Verified completeness by diffing the recovered name list against the
   rebuilt file: 36/36, none missing, none extra.

Four real bugs in the rebuild were caught this way, all of which had to be
fixed for the tests to pass and each of which is worth remembering:
- **`password_set_at` is not mass-assignable.** `User::create([...])` silently
  dropped it, so the fixture "had a password" account was treated as
  passwordless. Correct behaviour of mass-assignment protection; the fixture
  had to use `forceFill` as production does.
- **A fake provider must sign the id_token lazily.** Building the token in an
  eager array captured `$this->nonce` *before* the start request minted it, so
  every callback failed closed to `generic`. `Http::fake` needs a **closure**
  for the token endpoint so the JWT is signed at request time.
- `SocialAuthException` renders as **422**, not 500, and an unauthenticated
  `?link=1` start is a `ValidationException` (422), not 401. I had guessed
  500/401 from memory; the code disagreed.
- The JWKS/token fakes need a catch-all `'*' => 404`, so an unexpected host
  fails loudly instead of attempting real network I/O.

Seven mutations against the rebuilt suite, all caught: auto-linking an existing
email, plaintext exchange codes, non-atomic code claiming, honouring a link
state belonging to another account, a guessable provisioned password, dropping
the last-sign-in-method unlink guard, and storing a mixed-case email.

**One honest limitation:** removing `Str::lower()` from `emailIsTaken()` or from
the provision write is *not* detectable by a behaviour test, because
`GoogleProvider` already lowercases the email at the provider boundary and
`users.email` is `utf8mb4_unicode_ci`. Both calls are redundant
defence-in-depth. The observable behaviour — mixed-case provider email is
stored lowercase, and an existing account is refused — is pinned, and
`test_a_provisioned_email_is_stored_lowercase` was added for it.

Suite: **144 tests, 535 assertions.**

## Closing the web loop: link / disconnect / set-password (2026-09-26)
The 10.4 endpoints were unreachable from the UI, which made the app's own
`account_exists` message a lie: it tells people to "link this provider from your
profile", and there was no way to do that. Nothing pointed at `/set-password`
either, so a provider-only account could never set a password from the app.

`linked_providers` added to `UserResource`, gated behind `withContact()` for the
same reason as `has_password`: on someone else's profile, "Connected: Google"
with a Disconnect button next to it is not your business. New
`ConnectedAccounts` + `SetPasswordPrompt` in the profile, with
`startSocialLink` / `unlinkProvider` in the service layer. The link flow reuses
the existing callback page, because the callback links the provider and issues
an ordinary exchange code, so signing in again on the way through is expected
rather than a surprise.

### A test that was passing while proving nothing
`test_the_public_listings_endpoint_does_not_leak_the_password_flag` asserted on
`data.user.has_password` from `GET /users/{id}/listings`. That endpoint returns
a **list of listings** with a nested hand-built `host` object — there is no
`data.user` at all, so `data_get()` returned the `'<absent>'` default and the
assertion passed against a body that never contained the key. The gated fields
live on `GET /users/{id}/profile`, which is `{user, stats}`.

Worse, when the account had no listing the endpoint simply 404s, so even a
correctly-shaped assertion would have passed against an empty body. Both leak
tests now assert on the **serialised body** (no `has_password`,
`linked_providers`, `password_set_at`, or the provider name anywhere in it) and
first assert there is a listing to inspect, so the test cannot go vacuous again.

The same vacuous pattern was in the new `linked_providers` test; it is now
repointed at `/profile` and uses `array_key_exists` rather than `??`, because
`??` reports a correctly-redacted `null` as *absent* and so hides the only
distinction the test exists to make.

Two mutations remain unobservable and are honestly documented rather than
papered over: dropping `->unique()` from `linkedProviders()` (a user cannot
hold two rows for one provider), and adding `linked_providers` to
`publicIdentifiers()` (that helper is not what builds the `host` object — the
controller hand-builds it, so the mutation touches dead code).

Suite: **145 tests, 552 assertions.**

## 10.7 preflight: `php artisan social:check` (2026-09-27)
10.7 is blocked on real credentials and cannot be finished here, but the part
that is ours to build can be. Flipping `SOCIAL_AUTH_ENABLED=true` is currently
an act of faith: nothing checks that the handshake will work, so the failure
surfaces as a dead button in front of a real user. The preflight answers that
question in advance and exits non-zero, which also makes it usable as a deploy
gate.

It deliberately never writes to the database, so it is safe to run against
production at any moment — including mid-incident. It never prints a credential:
client/team/key ids and the redirect are echoed, because spotting the wrong
*identifier* is the whole point, while the client secret and the `.p8` body are
only ever "set" or "missing". Two mutation checks confirm that boundary has
teeth — allow-listing `client_secret` as an identifier fails two tests.

### The `.p8` is the part worth checking properly
Apple signs a per-request ES256 JWT, so the `.p8` is the only Apple credential
and its exact type matters. `social:check` runs it through openssl and rejects
three distinct failures, each with different advice:

- not a PEM at all (base64, or a file path) → "not a PEM block"
- a PEM that openssl cannot parse (truncated, or newlines flattened in `.env`)
- readable, but the wrong key: RSA, or EC on the wrong curve

That last one needed its own fixture. A P-384 key is a perfectly good EC key, so
an "is it EC?" check waves it through and it only fails when a real user tries
to sign in. The RSA fixture could not catch this, because RSA already fails the
EC test; `ec_p384_key.pem` exists purely to make the curve check observable.

### Traps called out by the command
- `config:cache` is the leading cause of "I set it and nothing changed", so the
  preflight warns when it finds a cached config.
- A provider enabled under a closed master switch is inert and confusing, and
  exits non-zero.
- A disabled provider is reported "disabled", never "not ready". Calling an
  untouched provider broken trains people to ignore the output.
- It prints the exact callback URL to register. That URL is derived from
  `APP_URL` and the provider matches it character for character, path included,
  so it is copied from the output rather than retyped.

`.env.example` had claimed `SOCIAL_AUTH_APPLE_PRIVATE_KEY` could be a path to the
`.p8`. The code has never supported that. Corrected rather than implemented: a
path in a config value is a file-read primitive, and the paste is a one-off
problem that the preflight now diagnoses exactly. Runbook in `ROADMAP.md` §10.7.

Suite: **169 tests, 590 assertions.**

## 10.7 Google half — live verified (2026-09-27)
First real Google handshake, end to end, with a live client. What it proves
that the test suite cannot: the actual `accounts.google.com` consent round-trip,
the real JWKS from `www.googleapis.com`, and a genuine Google-issued token.

All the provisioning claims held against a real provider:

- new user 185 provisioned from the verified email; `email_verified_at` set
  (the `email_verified=true` literal check did its job on a real account)
- `password_set_at` NULL, `hasPassword()` false — correctly provider-only
- `linked_providers` `["google"]` via the resource, owner-only as designed
- password is bcrypt and matches none of ten common guesses
- `provider_user_id` and avatar stored; those are the only provider fields
  persisted

The strongest confirmation is structural rather than a value: `social_accounts`
has **no `access_token`, `refresh_token` or `id_token` column at all**. The
"we never persist provider tokens" claim is not a code path that must be
remembered, it is a column that does not exist. The Google consent is requested
with `access_type=online` and `prompt=select_account`, so no refresh token is
even issued to us.

Two Passport tokens were minted for the new user a minute apart and both are
revoked. Only three revocation sites exist in the codebase: set-password and
password-reset revoke *all* tokens, and logout revokes *the caller's*. Neither
bulk path ran — `password_set_at` is still NULL and there was no reset — so this
is two sign-in/sign-out cycles during testing, i.e. the expected result rather
than a silent expiry. Worth having ruled out: it was the shape of "something is
revoking sessions behind our back", which would have been a serious bug.

## Configuring Google broke the test suite — a hermeticity bug we shipped (2026-09-27)
Adding the Google icon to the sign-in button and running the full suite produced
five failures, all of them tests asserting that nothing is configured. Turning
on real credentials had broken them.

The cause was worth more than the fix. `phpunit.xml` pinned `APP_ENV`, the
database, the cache and the mailer, but not a single social auth key. So the
suite was reading the developer's real `.env`, and a developer who had actually
configured a provider got a **different test result from CI**, which has no
credentials. Worse, a test that read `config('social_auth.providers.google')` to
assert "no credentials are configured" was really only asserting the contents
of `phpunit.xml` — the very thing it appeared to be checking.

Two changes:

- `phpunit.xml` now pins every social auth key with `force="true"`, so neither
  `.env` nor a real shell variable can reach the suite. Tests that need a
  provider set `config()` at runtime, which still wins.
- `test_the_committed_env_example_ships_no_real_social_credentials` reads
  `.env.example` itself. That is the file people copy and the one that gets
  committed by accident, so it is the only place this check has real force. A
  mutation putting a `GOCSPX-...` value in it fails the test.

Lesson worth keeping: a test suite that passes only because the developer's
machine is clean is not a passing test suite. Configuring the feature was what
exposed it, which is an argument for configuring the feature.

Also confirmed working after the credentials landed: the provisioned account
kept `linked_providers ["google"]` *after* setting a password, and sign-in works
both ways. That is intended — a connected provider stays a valid credential and
can be removed from the profile if the person wants password-only.

Suite: **170 tests, 602 assertions.**

## Google icon on the provider buttons (2026-09-27)
`ProviderIcon.jsx` maps **slug → mark** and returns `null` for anything unmapped, so
a provider we have not drawn gets a plain button rather than someone else's logo.
This matters concretely: the button list is built from whatever the server offers,
so the moment Apple is switched on a hardcoded Google logo would sit next to
"Continue with Apple". The official four-colour G is inline (no extra request, and
no broken-image icon if a path were wrong), `aria-hidden` because the button text
already names the provider, and `flex: none` so it cannot be squashed by the flex
button. Also used in the Connected Accounts row so the two stay consistent.

Checked the Ionic app first: it has **no** social auth component at all, so the
dual-platform rule had nothing to sync here.

## 📁 FILES TOUCHED — 10.6 close-out, 10.7 setup + live Google verification
Backend
- `backend/app/Http/Resources/UserResource.php` — owner-only `linked_providers`
- `backend/app/Http/Controllers/Api/SocialAuthController.php` — dead redirect branches removed
- `backend/app/Console/Commands/SocialAuthCheckCommand.php` — **new**, `social:check`
- `backend/config/social_auth.php`
- `backend/routes/api.php`, `backend/app/Providers/AppServiceProvider.php`
- `backend/.env.example` — corrected the false "file path" claim
- `backend/phpunit.xml` — social keys pinned with `force="true"`
- `backend/tests/Feature/SocialAuthCheckCommandTest.php` — **new**, 24 tests
- `backend/tests/Feature/SetPasswordTest.php` — leak tests repointed at `/profile`
- `backend/tests/Feature/SocialAuthConfigTest.php` — reads `.env.example` directly
- `backend/tests/Feature/SocialAuthFlowTest.php` — rebuilt after the incident
- `backend/tests/Fixtures/ec_p384_key.pem` — **new**, makes the curve check observable

Frontend (`frontend/react`)
- `src/components/ProviderIcon.jsx` — **new**
- `src/components/SocialAuthButtons.jsx` — icon added
- `src/components/ConnectedAccounts.jsx` — icon added
- `src/assets/css/components/SocialAuth.css` — flex alignment + `.provider-mark`
- `src/services/socialAuthService.js`, `src/pages/SocialAuthCallbackPage.jsx`,
  `src/pages/SetPasswordPage.jsx`, `src/pages/ProfileSettingsPage.jsx`, `src/App.jsx`,
  `src/api/axiosClient.js`, `src/pages/LoginPage.jsx`, `src/pages/SignUpPage.jsx`

Docs
- `SKILLS.md` — **new**, lessons-learned log (13 entries + a done-checklist)
- `ROADMAP.md`, `SESSION_NOTES.md`, `AGENTS.md` (now points at `SKILLS.md`)

## 📍 SESSION STATE AT HANDOFF
- **170 backend tests / 602 assertions pass.** React build clean; lint exit 0 with
  only pre-existing `set-state-in-effect` house-style warnings.
- Live Google client configured and **verified end to end**; `php artisan social:check`
  reports it ready. `.env` holds no other secrets; `config` is not cached.
- Live DB: 10 users, 1 active token (the user's own `superadmin@awa.com` web
  session — **do not revoke**), 1 Google link, and one real account created by
  testing: **`thaddadin90@gmail.com` (user 185)**, now named in the P6 cleanup list
  in `ROADMAP.md`.
- **Only Apple remains** on P4 social auth, and it needs a paid Developer membership.
  Everything that does not require the paid account is done.
- Known-unobservable mutations are documented rather than hidden: `->unique()` in
  `linkedProviders()`, and `publicIdentifiers()` (dead code for the public `host`).
