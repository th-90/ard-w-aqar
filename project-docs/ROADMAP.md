# Ard W Aqar — Full Roadmap Overview

**Last updated:** 2026-09-25 — **repo-audited** (verified against actual code, all three apps). **Status input from user: the demo has concluded** → all "demo-track" items that were staging/time-boxed are now general production-hardening work, no longer demo-deadlined.

> Master roadmap (source of truth). Docked from the user's session summaries and
> then reconciled to the real repo on 2026-09-23. New ideas are evaluated per the
> "Idea intake workflow" in `AGENTS.md` and slotted below. An Ionic mobile app
> (`frontend/ionic-react/`) exists alongside the web app — apply the dual-platform
> rule before implementing any task. Working rules/traps: `SESSION_NOTES.md`.

---

## 🛡️ TOP RULE — Security First

> **"When building any part of the project, number one to look for is cyber
> security, this goes above everything else. If there is any vulnerability in
> already established code, flag it to be reviewed and changed."**

**Priority order:** 1 Cyber Security → 2 Functionality → 3 UX → 4 Performance → 5 Timeline.
**Every step:** evaluate security before writing; review auth/authz, input
validation, output encoding, data exposure (PII), rate limiting, SQLi, XSS,
CSRF, IDOR, mass assignment, file uploads, sensitive data, error-message
leakage, third-party keys; flag any vuln in old code and stop; never trade
security for speed; defense in depth.

---

## 📊 Project Status (verified 2026-09-23)

| Aspect | Detail (verified) |
|--------|-------------------|
| **Backend** | **Laravel 13.26** (notes said 11) + **Passport** (notes' "JWT/auth:api" = actually Passport; JWT not installed; Sanctum installed, unused) |
| **Web frontend** | **React 19 + Vite + react-router-dom v7** (notes said React 18 / router v6); Bootstrap used but **undeclared** in package.json (hoisted copy) |
| **Mobile frontend** | Ionic React 9 + React 19 + Router v6 + **Capacitor 8** (android scaffold + dist present) |
| **Database** | MySQL (`Ard_W_Aqar`) |
| **Development stage** | **Post-demo**; Phases A–C complete; production-hardening phase |

| **Current work** | S1–S10 and S12 closed; **S11 complete on backend + both clients** (phone-enumeration hardening, hashed single-use email verification, broker password reset with full Passport token revocation, emailed links redirecting to the web client); 170 backend tests / 602 assertions pass; database reseeded and `DemoSeeder` idempotency regression-tested; social sign-in (Google + Apple) at P4 task 10.7 (10.1–10.6 done, web live-verified against real Google credentials: `social_accounts` model, feature-flagged provider config, server-side provider verification, auto-provision + never-auto-link rules, the callback/exchange endpoints, and the set-password flow for social-only accounts); remaining: Apple, and Ionic once P6 deep links exist). Android toolchain reinstalled (JDK 21 + SDK 36, user-local) and a fresh verified `app-debug.apk` rebuilt 2026-09-26. Release signing + physical-device QA are pinned in P6 by user decision (not releasing soon) |

---

## ✅ COMPLETED (verified)

### Foundation (P0) + Security Baseline
Stats refactor (stats via `AllMyPropertiesController@myPropertiesStats` →
`dashboardService.getDashboard` single call — **wired, verified**); service
cleanup; photo/amenities/video backend; 17-item security hardening (throttle
3/5/300, image authenticity + dimensions, filename sanitization, password
regex, email validation, `UserResource`/401 JSON, impersonation expiry+audit,
open-redirect guard, storage symlink).

### Auth & Roles
4 roles only (`user`, `support`, `admin`, `super_admin`) — no extra roles
(agent/customer_service/host NOT created yet; `SalePermissionSeeder` refs
viewer/editor that don't exist = dead). Impersonation 4h expiry + audit.

### Listings
Sale / RentPersonal / RentBusiness full CRUD with Policy ownership checks.
Photo uploads (max 15 + primary), amenities (5/type config), YouTube embeds,
Leaflet maps, search/filter/pagination.

### Favourites, Booking System
Polymorphic favourites; bookings with availability + race protection
(`lockForUpdate`), 10% commission, mock payment, `payment_intent_id` reserved
and **never exposed**.

### Phases A → C (all done)
- **A — Profiles:** profile picture (5MB / 4000px / 800px / unwatermarked),
  public profile, settings, lightbox, navbar dropdown both breakpoints, host
  block in listing details + in public listings (`UserProfileController@listings`
  — verified; `contact_info` only surfaced when `totalListings > 0`).
- **B — Ratings:** renter→host+listing dual score in one row, once per booking
  (unique `[booking_id, rater_id]`), create/edit/delete, aggregation.
  **`host_response` + `host_responded_at` columns already exist** (R2 groundwork
  partially in place — no endpoint/UI yet).
- **C — Host bookings view:** `DashboardHostBookingsPage.jsx` (web) +
  `GET /host-bookings` (auth + throttle:300), inline renter whitelist, no
  `host_id` param, IDOR-guarded, pg 10. **Note:** the "HostPropertyDetails
  modal" from older notes was **not** built as a modal — the page is the
  deliverable (host bookings are web-only; mobile host dashboard is "Coming soon").

### Dead-code cleanup (done 2026-09-23, approved by user)
Legacy controllers and web orphans were already gone; the remaining verified
dead code was **removed this session**:
- Deleted web: `src/pages/RentPage.jsx`, `src/components/ScrollToTop.jsx`
  (inline version in App.jsx retained).
- Deleted backend root: 3 stray shell-dump files.
- Deleted migrations for the unused `properties` table + added drop migration
  (table dropped from DB); deleted `tests/Feature/PropertyApiTest.php` stub and
  stale `backend-structure.txt`.
- Removed the legacy `amenities` ENUM definition from the rent-personal /
  rent-business **create migrations** (live DB already lacked the column; fresh
  installs no longer recreate it — also removes the attribute-shadowing bug
  where the stale column could mask the `amenities` relationship).
- Cleaned `SalePermissionSeeder` (dropped dead `viewer`/`editor` role refs;
  now binds admin + super_admin).
- Fixed inert `DatabaseSeeder` (now runs `RolePermissionSeeder` +
  `DemoSeeder`) and `UserFactory` (`role` → real `role_id`).
Build + lint verified, `php artisan migrate` clean.

### Demo seeders
`DemoSeeder` (60 listings + 3 bookings + 1 rating), `RatingsSeeder` (2
bookings + 2 ratings per listing), `ExtraUsersSeeder` (+18 listings). Re-run
idempotency: listing children (photos, amenities, favourites, ratings) are
deleted before parent listings in **both** `DemoSeeder` and
`ExtraUsersSeeder`. `DemoSeederIdempotencyTest` runs `DemoSeeder` twice and
fails on duplication or orphaned rows. `ExtraUsersSeeder` now creates the
`user2@awa.com` / `user3@awa.com` accounts it needs on demand, so it runs
standalone, and `ExtraUsersSeederIdempotencyTest` pins that (2026-10-12).
**"Seed demo data" effectively done**; cleaning leftover
non-demo test rows still advised. Demo credential removal is tracked in P6.

---

## 📱 P1 — Production Hardening (was "before demo"; **demo concluded**)

| # | Task | Status |
|---|------|--------|
| 1-5 | Delete bug fix, route cleanup, maps, watermark, mock payments | ✅ verified |
| 6 | Profile Pages (Phase A) | ✅ |
| 7 | Rating System + My Bookings (Phase B) | ✅ |
| 8 | Host Bookings View (Phase C — page, web-only) | ✅ |
| — | **Finding K** (see below) | ⏳ **pending** (user decision: record, not urgent) |
| — | React form per-field error rendering from `err.response.data.errors` | ⏳ |
| 9 | Seed demo data | ✅ (non-demo test-row cleanup pending) |
| 10 | Rehearse demo flow | ✅ (demo already ran) |
| 11 | Contact visibility opt-in (per-field, fail-closed) — **reopens part of S8** | ✅ (2026-10-12; + reveal audit log & distinct-target cap) |

**Production hardening (formerly "Phase D demo prep"):** web 401/error
interceptor (web `axiosClient` has none; mobile has one), web
`.env`/`VITE_API_URL` wiring (web hardcodes `127.0.0.1:8000`;
`DashboardLayout.jsx:54` hardcodes a login URL), logo PNG transparency, PHP
CLI warnings, RatingModal pre-check, rating aggregate caching,
`APP_DEBUG=false` for any public build, clean non-demo test data; demo credentials are deferred to P6.

---

## 🐛 FINDINGS (audited status)

| ID | Finding | Verified status |
|----|---------|-----------------|
| **K** | Loose CRUD validation → SQLSTATE leak on big numbers | **CLOSED (2026-09-23).** All 6 request classes now schema-matched: bedrooms `between:1,127` (TINYINT), bathrooms `between:1,9.9` + **new `App\Rules\WholeOrHalf`** (whole numbers or halves only: 1, 1.5, 2, 2.5…), price `max:99999999.99`, area `max:4294967295`, roommates `max:9999`, floors `max:500`, apartments `max:9999`, all with custom messages. Bonus: `sales.type` was nullable in the request but NOT NULL in DB (default `apartment`) → POST without `type` returned 500 SQLSTATE 1048; now `required` (store) / `sometimes` (update). Live-verified 18/18: `bedrooms:23543` → clean 422 on every store+update path; `bathrooms:1.3/1.7` → 422; `2.5` accepted. |
| **I** | Spec case-sensitivity | **Partial/closed-with-tail.** `.toLowerCase()` + `(prop.type\|\|"").toLowerCase()` guards present in `PropertyCard` + `PropertyCardDetails`. Tail: `getTypeLabel()` in both files is still case-sensitive (uppercase falls to raw label). |
| **L** | `update()` uses `$request->validated()` | Confirmed in Sale + RentPersonal + RentBusiness; currently safe (no `user_id` in rules). Whitelist refactor pending. |
| **J** | `Booking::$fillable` audit | Pending; revisit only if seed bug arises. |
| Contact PII | Contact info on public profiles | **Superseded by S8** (public responses omit contact fields). Reopened 2026-10-12 as a fail-closed per-field opt-in — see P1 task 11. |
| axios hardcode | Web `axiosClient` baseURL hardcoded; no 401 interceptor | Confirmed (web only; mobile is env-based + has 401 handling). |

**Finding K root-cause (retained):** Python/PDO `SQLSTATE` strings are
forwarded verbatim by Laravel (`APP_DEBUG=true`) and rendered by React;
`max:`/`between:` rules make Laravel reject first with human-readable
messages. `numeric` ≠ range-bounded; read migrations for column limits
(TINYINT→127, DECIMAL(2,1)→9.9).

---

## 🛡️ FULL 3-APP AUDIT — 2026-09-23 (rules + security + scaling)

Three read-only probes (backend / web / ionic). Security first; **no HIGH
vulnerability found in backend**; the original 17 hardening items remain
confirmed live. S12 was added and closed after follow-up review; Gradle and APK
verification pass, with a physical-device backup-transfer check retained as
release QA.

### Security findings (S#) — priority #1
| # | Sev | Finding | Status |
|---|-----|---------|--------|
| S1 | HIGH | Mobile: cleartext HTTP on device (`cleartext:true` + `usesCleartextTraffic`) + LAN-HTTP API → tokens/PII in plaintext | **CLOSED ✅** — approved hybrid policy: production HTTPS only; explicit loopback/private-network HTTP allowed only in development/debug builds. Backend rejects HTTP with `426` outside testing and approved local hosts; web/Ionic build guards reject public HTTP. Android manifest merger resolution was verified in debug/release APKs: cleartext is `false` in release and `true` in debug. |
| S2 | HIGH | Bearer token in `localStorage` (both apps, JS-readable) + Passport token lifetime default ~1yr (`tokensExpireIn()` never set) | **CLOSED ✅** — Passport TTLs (personal + tokens) now 24h, set in `AppServiceProvider::register()` (before grants are captured); verified fresh token expires +24h |
| S3 | MED | Web `axiosClient` NO 401 interceptor (mobile has one) → expired-token dead-ends | **CLOSED ✅** — interceptor mirrors mobile (401/403-auth → clear token+user → `/login?redirect=…` guarded to non-auth routes); web build passes |
| S4 | MED | **BookingController `formatBooking()` leaked `commission`/`host_payout` to renter paths** (rule 15/19 at API layer) | **CLOSED ✅ (batch 1)** — gated `includePayout` (host view only), verified renter JSON clean |
| S5 | MED | **Public listing/rating endpoints unthrottled** (scrape/DoS free) | **CLOSED ✅ (batch 1)** — public group `throttle:300,1`, verified rate-limit header |
| S6 | MED | CORS defaults to `*` for `api/*` | **CLOSED ✅** — `config/cors.php` published: SPA dev origins + Capacitor (+ LAN-8100 pattern only), creds off; preflight verified (allowed reflected, evil origin blocked) |
| S7 | MED | **Property-photo caps 10 MB / 8000 px** (≠ spec; ×15 = memory-DoS) | **CLOSED ✅ (batch 1)** — 5 MB / 4000 px; 5000px→422, 1500px→201 |
| S8 | MED | PII: host email/phone on public profiles (gated, pre-launch removal tracked) | **CLOSED ✅** — public responses omit contact fields; owner/privileged access only. **Partially reopened 2026-10-12** (owner decision): per-field opt-in (`users.show_email_publicly` / `show_phone_publicly`, both default **false**) lets a user publish email and/or phone to signed-in viewers; owner + admin/support always see both; dedicated `throttle:profile-contact` (60/min per user+IP) blunts enumeration. Guardrails added 2026-10-12: every non-self reveal writes a `contact_reveals` audit row (viewer/target/IP/fields — **no raw PII**), and a non-privileged viewer is capped at 30 **distinct** targets/hour (`config/profile.php`); the cap check + insert run in one transaction under a per-viewer row lock, and repeat views of an already-revealed target within the window are deduped (no log growth). **Named gaps (not fixed):** the audit covers `GET /users/{id}/profile` only — the privileged bulk `GET /admin/all-users` (`AuthController::allUsers`) still returns email+phone unaudited; `contact_reveals` has no retention/pruning yet; guardrail #6 (verified viewer) still unimplemented. See P1 task 11 + `audits/2026-10-12-security-expert-profile-contact-guardrails.md`. |
| S9 | MED | Web `getSpecsHTML()` raw-HTML sink (XSS-safe only while backend validations tight) | **CLOSED ✅** — property specs/rating/review text render as React text; no HTML injection sink |
| S10 | LOW | Mobile collects mock card fields (PAN/CVC into state) — verified never transmitted | **CLOSED ✅** — web/mobile flows are demo-only and do not collect card data; real Stripe remains P4 |
| S11 | LOW set | client-supplied file ext, email/phone enumeration 422s, login+register share throttle bucket, `Rating::$fillable` comment, `.env.example` APP_DEBUG=true, no email-verify/password-reset, unused Passport OAuth routes, Leaflet unpkg icons | **BACKEND + WEB DONE ✅** — file signature checks, generic registration identity errors, separate auth throttles, fillable/debug/Leaflet hardening, and no OAuth routes addressed. Profile-update phone enumeration: phone **stays unique**; generic error text, `throttle:profile-update` (10/min), and an audit log holding only a SHA-256 fingerprint + user id + IP — the residual 200-vs-422 signal is a documented accepted risk. Email verification uses a signed, single-use, time-limited link with only a SHA-256 hash stored (`email_verification_tokens`); password reset uses the broker with an identical response for known/unknown emails and revokes every active Passport token on success. Both emailed links are signature-validated server-side then redirected to the web client (`FRONTEND_URL`), so no raw JSON is shown to users. **CLOSED ✅** — 170 backend tests / 602 assertions pass, and the reset/verify screens plus the nudge banner are live in both React and Ionic (nudge-only, nothing gated). Debug APK rebuilt and content-verified 2026-09-26. The two open follow-ups (emailed links resolving to the web client rather than opening in-app, and the unsigned release APK) are **pinned in P6** by user decision — not urgent, release-gated. |
| S12 | MED | Android Auto Backup was enabled while cached user PII was persisted through Capacitor Preferences | **CLOSED ✅ (build-verified; device QA remains)** — `allowBackup=false`; legacy backup plus Android 12+ cloud/device-transfer rules exclude every app-data domain, including device-protected storage. Gradle manifest/resource processing and debug/release lint pass with 0 errors; both APK variants build, and packaged inspection confirms backup disabled, both rule resources present, and release/debug cleartext `false`/`true`. |

### Compliance gaps (rule-level)
- **Rule 13 (YouTube only):** **CLOSED ✅** — new shared `App\Rules\YouTubeUrl` applied to all 6 requests (`youtube.com/watch|embed|shorts|live|vi`, `youtu.be`; verified watch/short pass, vimeo/mp4 → 422).
- **Rule 16 (personal circle):** circle center = true coords (weak obfuscation); web copy promises "exact address 24h before" reveal that **doesn't exist**; backend resource ships exact coords publicly pre-booking. OPEN.
- **Rule 18 (bathrooms whole-or-half):** backend enforced (WholeOrHalf ✅) but **web host form has no half-step step/UI enforcement** (mobile has no host form). OPEN.
- **Rule 20 parity:** guest flows in sync ✅; mobile is host **view-only** (no listing create/edit/upload) — accepted decision, tracked.

### Performance / scalability
- **Backend:** ✅ **list/index N+1 CLOSED** — all list + `show()` + favourites queries now eager-load `photos`/`primaryPhoto`/`amenities` (L13 removed the static resource `with()` hook → eager-load in controllers). ✅ **`per_page` clamped 1–50, `limit` clamped 1–100** (all 3 controllers + favourites). ✅ **listing filter indexes added** (`2026_10_12_150000_add_listing_filter_indexes.php`: `sales(type,id)`, `rent_personals(rental_duration,id)`, `rent_businesses(rental_duration,id)`; EXPLAIN now uses them, `possible_keys` no longer NULL). `name`/`location` deliberately **not** indexed (`LIKE '%…%'` cannot use a B-tree); the bookings composite already existed. Remaining: ratings caching — **deferred** (unmeasurable at current scale; invalidation correctness is the real work) — LOW/track.
- **Web:** ✅ **route code-splitting** — 28 static page imports → `React.lazy` + `Suspense`; initial JS **952 kB → 364 kB** (gzip 269 → 112 kB), 1 chunk → 52; Leaflet/datepicker now lazy. ✅ **hero video re-encoded** 19.6 MB → 6.2 MB (1080p h264 CRF 28, no audio, faststart) + WebP poster + `prefers-reduced-motion` gate. ✅ **images compressed** — `about-mission` 4.35 MB → 78 KB (WebP; the `/public/…` 404 path also fixed), `logo` 251 KB → 17 KB, `favicon` 406 KB → 14 KB (MIME corrected to `image/png`). ✅ lazy-load pass on list/grid/modal images. Remaining: double-fetch on filter change, `JSON.parse(localStorage)` per render (not re-measured) — MED/track.
- **Mobile (HIGH):** 2.3 MB bundle, Leaflet 1.08 MB loaded app-wide; Bootstrap dead weight in Ionic bundle (MED); no lazy image decoding (LOW). OPEN — not touched by the web perf batch.

---

## 📺 New / UX flags surfaced by audit
- **Booking commission presentation — DONE (Option 1: host-side, guest-invisible).**
  Model is Booking.com-style: the 10% commission is deducted from the **host's
  payout**, never charged to the renter (`total_paid = subtotal`). Guest-facing
  surfaces show only `nights × rate = Total` — no fee row, no host math:
  `ReservationSheet` (dates + payment steps), web `RentalReservationModal`
  (already clean), and both guest booking receipts (mobile
  `BookingCardDetails`, web `PropertyCardDetails`) had their Platform
  fee / Host payout rows removed. Host-side math remains only where the host
  sees it (web `DashboardHostBookingsPage` payout/revenue).
- **Roles:** live DB contains 6 role rows — `admin, support, user, super_admin`
  (app logic) **plus `host` and `renter` (ids 5,6) that nothing uses yet**.
  Relevant when PBAC/new roles ship.
- Mobile `hostBookings` service exists but unused (Host dashboard
  "Coming soon").
- Web signup advertises special-char password rule but only enforces length +
  match client-side (backend enforces the regex — fine, cosmetic).
- Web login inputs are `id="email"/"password"` (no `login-email` test id) —
  older harness notes obsolete.

---

## 📋 FEATURE RULES (Locked)
| Feature | Rule |
|---------|------|
| **Ratings (renter→host+listing)** | Only after **completed booking** (rentals only); once per booking |
| **Rating format** | Stars (1-5 listing + 1-5 host) + review (10–2000) |
| **Edit/delete** | Allowed by original rater |
| **Photo max** | 15 per listing |
| **Video** | YouTube only (tour_url stored; Vimeo/MP4 = P3) |
| **Reservations** | Short-term personal only |
| **Commission** | 10% (`COMMISSION_RATE = 0.10`, backend) |
| **Personal rentals** | Neighborhood circle (exact revealed after booking) |
| **Sale + Business** | Exact pin + address |
| **Host→renter rating (R1)** | **Deferred — no host rating UI;** ratings are renter→host only, one direction, no `direction` column |

---

## 📱 P2 — MOBILE READINESS (post-demo)
Web/PWA: sidebar→offcanvas, hero `100dvh`/`nowrap`, iOS modal scroll lock,
PWA manifest/icons/service worker/offline/meta, password toggles, `inputMode`,
hover media queries, image opt + full compression, video hero opt.
Mobile app is Ionic + Capacitor and already covers the on-device surface;
decide how P2 maps to each platform before executing.

## 🎨 P3 — POST-DEMO POLISH
Admin amenity CRUD; amenity descriptions; photo reorder; multi-provider video
(Vimeo, direct MP4); toasts (7 `alert()` calls remain); error boundaries;
skeletons; empty states; `ScrollToTop` consolidation (App.jsx inline stays,
component already deleted); agents feature; Stripe test mode. **PBAC** wiring
+ new roles (~6h; `permissions.js` still "NOT YET WIRED UP"; note `host`/`renter`
role rows already exist in DB).

## 📲 P4 — NATIVE APP + LAUNCH
Capacitor is **already scaffolded** (android dir, `cap:add:*` scripts) — step up
from "choose strategy". Social auth (Google + Apple) is tracked as task 10 below.

| # | Task | Status | Notes |
|---|------|--------|-------|
| 10.1 | Social auth data model | ✅ done 2026-09-26 | `social_accounts` (user, provider, provider_user_id, avatar, timestamps) with a unique (provider, provider_user_id); **no access/refresh tokens stored**. Shipped with a `SocialAccount` model that rejects any provider outside the configured allow-list, trims `provider_user_id` (so one person cannot split across two rows) and restricts `avatar` to http(s). Also added `users.password_set_at` + `User::hasPassword()` to distinguish social-only accounts from password accounts. |
| 10.2 | Provider config + feature flags | ✅ done 2026-09-26 | Google/Apple credentials via env only, `SOCIAL_AUTH_ENABLED=false` until real keys exist; no hardcoded or fake secrets. Shipped as `config/social_auth.php` + `App\Support\SocialAuth` (`enabled()`, `providers()`, `isReady()`, `readyProviders()`); a provider is only offered when the master switch, its own switch and a complete credential set are all present. |
| 10.3 | Server-side provider verification | ✅ done 2026-09-26 | Verify identity on the backend only (state + nonce/PKCE, `email_verified` required); never trust client-supplied email. Shipped as `App\Services\SocialAuth`: `SocialState` (encrypted+authenticated expiring state token, so it works without a session), `GoogleProvider`, `AppleProvider`, `Jwks`, `ProviderRegistry`. Google's id_token is signature-verified via Google's JWKS and cross-checked against userinfo's `sub`; Apple's id_token is the identity and is checked for issuer, audience, expiry and nonce. `email_verified` must be literal boolean `true`. **No new composer dependency** — `firebase/php-jwt` was already present via Passport; Socialite was deliberately not added because its session-based `state` does not fit a stateless Passport API and `stateless()` disables state validation outright. **No HTTP routes added yet** (that is 10.4), so the feature remains unreachable |
| 10.4 | Auto-provision + account-linking rules | ✅ done 2026-09-26 | `AccountResolver` implements the three outcomes in order: existing `(provider, provider_user_id)` → sign in; no identity but the **email is taken → refuse** with `reason=account_exists` (never a merge); otherwise provision. Provisioning writes an unguessable `Str::password(64)` through the model so the `hashed` cast runs, sets `password_set_at = null` to force the 10.5 set-password flow, and marks `email_verified_at` because the provider already verified the address. Email collision is compared **explicitly case-insensitively in PHP**, not left to the column collation, because refusing a merge is a security decision. `SocialAuthController` + 6 routes: `GET providers`, `GET|POST {provider}/start`, `GET|POST {provider}/callback`, `POST exchange`, and authenticated `POST`/`DELETE /auth/social/{provider}/link`. The callback never returns a token — it parks the identity behind a **single-use `social_auth_codes` row** (SHA-256 only, 120 s) that the client exchanges for a real bearer token, so no token ever reaches a URL, history, or referrer. Claiming is one conditional `UPDATE ... WHERE used_at IS NULL` so two concurrent redemptions cannot both win. A link flow is minted by an authenticated user and the target `user_id` travels **inside the encrypted state**, so a state cannot be aimed at someone else's account. Unlink refuses to remove the last sign-in method of a passwordless account. |
| 10.5 | Password linking for social-only accounts | ✅ done 2026-09-26 | `POST /api/auth/password/set` (auth'd, `throttle:password-set`) + `SetPasswordRequest` + `SetPasswordController`. A social-only account chooses its own password; from then on email/password login and password reset work normally. **It is deliberately not a change-password endpoint**: an account that already has a password is refused with a pointer to the reset flow, so it can never become a way to replace a password without proving the old one. Uses the same strength rules as registration/reset. Mirrors the reset flow exactly — every active token is revoked, including the caller's, and the response says so via `requires_reauthentication: true`. `has_password` was added to `UserResource` but **gated behind `withContact()`**, so only the account holder sees it; a third party or a public endpoint gets `null` (matching how `email`/`phone_number` already behave). |
| 10.6 | Sign-in buttons + callback landing page | 🟡 web done 2026-09-26, Ionic deferred | **React web complete**: `SocialAuthButtons` (renders nothing when the server offers nothing, so the flag is the only source of truth), `SocialAuthCallbackPage` (redeems the single-use code over XHR so no token ever enters a URL, then scrubs the query; guarded against StrictMode double-exchange), `SetPasswordPage`, and `ConnectedAccounts`/`SetPasswordPrompt` in the profile so the 10.4 link/unlink endpoints and the 10.5 password flow are actually reachable. `linked_providers` was added to `UserResource`, owner-only like `has_password`. **Ionic deliberately deferred** to P6: without a verified app scheme a browser OAuth callback cannot re-enter the app, so a native half would dead-end at the landing page. `ProviderIcon` supplies provider marks **keyed by slug, not hardcoded**, so a provider with no mark renders a plain button rather than a wrong logo — which matters the day Apple is switched on. The official four-colour Google G is inline, `aria-hidden` (the button text already names the provider), and `flex: none` so it cannot squash. |
| 10.7 | Real credentials + QA | 🟡 Google web ✅ live-verified · Apple ⏳ | Preflight is in place: `php artisan social:check` verifies a provider end-to-end without touching the database and exits non-zero if a provider is enabled but unusable. **Google web client is live and verified** — real consent round-trip, real Google JWKS, real token exchange, and the full set-password round-trip confirmed against a live account. Configuring it also exposed a **test hermeticity bug**: `phpunit.xml` pinned the database and mailer but not one social key, so the suite was reading the developer's real `.env` and a configured machine got a different result from CI. All social keys are now pinned with `force="true"`, and `test_the_committed_env_example_ships_no_real_social_credentials` reads `.env.example` directly — the file that actually ships. Remaining: Apple Developer membership, App ID, Services ID, and Sign in with Apple key. Apple is required by App Store rules once Google sign-in ships on iOS |

Remaining P4: native features (secure storage, push, camera, deep linking,
share, splash); launch compliance (Privacy, Terms, cookie consent, account
deletion, report/block, moderation); R2 endpoints+UI (host reply — columns
exist); booking → real Stripe live + webhooks, calendar, emails,
cancellation/refund; store submission.

## 🚀 P5 — FUTURE
Commission structure; promoted listings; agent services; long-term contracts;
sale transactions; renter 24h-address email; public detail pages (mobile has
`/property/:type/:id`; web is modal-only); direct messaging (in-app chat — see
P5.1); advanced search; analytics; i18n; native video uploads; Matterport; SEO;
automated testing; CI/CD; monitoring; marketing site.

### P5.1 — In-app chat (renter ↔ host) — **confirmed 2026-10-12, web-first**

**Scope (user-confirmed 2026-10-12, security-gated):**
- **Short-term personal rentals (`rent_personal`, `rental_duration = short_term`):**
  only a renter with a **confirmed/completed booking** may message that listing's
  host. This is the only path that ships in v1.
- **Open-contact listings (long-term personal, `rent_business`, `sale`):** any
  signed-in non-owner may message the owner. **Cut from v1** (user decision
  2026-10-12: "cut it, but add it to the plan") and deferred to **12.8**, because
  it is an unmoderated harassment/spam channel until report/block + moderation
  exists. Gated by `config('chat.open_contact_enabled')` (default **false**).
  *Note:* the user also chose "open-contact" for long-term personal; that is the
  same open surface, so it is deferred with the rest and flips on with the flag.
- **Cancelled/refunded booking → thread read-only (hard stop)** — no new messages,
  history retained (user decision 2026-10-12).
- **Web-only first**; Ionic follows once web is complete (user decision —
  overrides the dual-platform default for this feature).
- v1 = REST + short polling, no websockets, no attachments, no push (no
  real-time infra exists — `audits/2026-10-12-senior-dev-in-app-chat-architecture.md`).

**Security gate — RESOLVED 2026-10-12.** Threat model:
`audits/2026-10-12-security-expert-in-app-chat-threat-model.md`. Decisions:
open path cut from v1 (Finding 1/3a); cancelled booking = hard read-only stop
(Finding 3b); long-term personal resolved as open-contact → deferred (Finding 12).
Implementation requirements applied: server-derived non-fillable identity/morph
keys (Finding 4); uniform 404 for non-participants (Finding 5); server-side
clamps (Finding 6); explicit counterpart whitelist, no `UserResource` (Finding 7);
`chat-start` limiter (Finding 2).

**12.8 shipped 2026-10-12** (report/block + moderation + suspension). Re-review:
`audits/2026-10-12-security-expert-chat-report-block-moderation-threat-model.md`.
**The open path is still NOT safe to flip.** Report/block narrows Finding 9 but
does not close it: the remaining controls are IP-keyed start limits (now added)
and a **verified-email gate (still missing — email verification is nudge-only)**.
`chat.open_contact_enabled` stays **false**; see the corrected warning in
`backend/config/chat.php`. User decisions recorded: `support` may read reported
message bodies (deviates from the host-verification PII rule — deliberate);
"Suspend user" included as a moderation action (touches auth).

| # | Task | Notes |
|---|------|-------|
| 12.1 | ✅ `conversations` + `messages` migrations | morph listing, host_id, initiator_id, read_at; unique (listable, initiator); cascade FKs |
| 12.2 | ✅ `Conversation` + `Message` models + relationships | fillable excludes sender_id/host_id/listable_*/booking_id |
| 12.3 | ✅ `ConversationController`: start, inbox, host-inbox, unread-count, show, messages, send, mark-read | participant-only via one scoped guard (uniform 404), no host_id param |
| 12.4 | ✅ `chat-start` + `chat-send` + `chat-poll` named limiters | registered in `AppServiceProvider` |
| 12.5 | ✅ Feature tests: authz, IDOR, self-message, length cap, XSS-as-text, rate limit, booking gate, read-only | 21 tests, each rejection path |
| 12.6 | ✅ Web: renter inbox + thread UI; host inbox + thread | `DashboardMessagesPage` (2 tabs), `ConversationPage` (10s id-cursor poll), `chatService`, nav link, "Message host" on confirmed/completed booking cards. Follow-up: nav unread badge (endpoint exists, not yet polled in layout) |
| 12.7 | [later] Ionic: renter inbox + thread | after web complete |
| 12.8 | ✅ report/block + moderation queue + suspension | `blocks`/`reports`/`moderation_actions` tables; `BlockController`/`ReportController`/`ModerationController`; `not-suspended` middleware + login check; IP-keyed `chat-start` limit + distinct-host cap; web report/block controls + admin queue section. **Does NOT flip `chat.open_contact_enabled`** — verified-email gate still missing |
| 12.9 | [Phase 3] real-time transport, push, attachments | new infra; separate decision |

## 🔐 P6 — FINAL LAUNCH CLEANUP (last)
- **Remove or disable all seeded/test accounts and credentials** — including `superadmin@awa.com`, `admin@awa.com`, `support@awa.com`, `user@awa.com`, `user2@awa.com`, `user3@awa.com`, `host1@demo.test` through `host3@demo.test`, and `renter1@demo.test` through `renter2@demo.test`. **Also the real account created during 10.7 live Google testing: `thaddadin90@gmail.com` (user 185)** — a real Google identity in the live database, not seeded data, so it will not be caught by a seeder sweep. Delete it and its `social_accounts` row, and revoke its Passport tokens.
- Rotate or remove every default seeded password, revoke active Passport tokens, remove associated demo data where approved, and verify that no default credentials remain.
- This task is intentionally last, but it remains a **production launch blocker**.

### 📌 PINNED — release-gated, deliberately deferred (user decision 2026-09-26: "not releasing anytime soon")
Nothing here is urgent and none of it blocks day-to-day development. All of it is only needed once a release is actually imminent — it must be revisited *before* any release, not skipped. Debug builds and the dev servers are unaffected meanwhile.
- ⏳ **Release signing / keystore.** `app-release-unsigned.apk` is unsigned and there is no release keystore yet. Generate one with `keytool` (ships with the JDK 21 in `~/tools/jdk21`), keep it **outside the repo** with a backed-up password, wire `signingConfigs.release` in `android/app/build.gradle`, and never reuse the debug keystore. Note Play Store/App Store distribution requires the keystore to remain valid for the app's whole lifetime — losing it means you cannot ship an update.
- ⏳ **Physical-device QA.** Real-device install test, cloud-backup and device-to-device transfer check (finishes S12, which is currently build-verified only), and Google/Apple OAuth on a real device. No emulator or physical device is attached to this machine.
- ⏳ **In-app deep links for emailed reset/verify links.** Currently they resolve to `FRONTEND_URL` (the web client), so a mobile user tapping one lands in the browser. Needs a custom URL scheme + Android intent filter + Capacitor App URL Open routing. UX-only — the flows themselves work.

---

## 📊 PROGRESS METRICS (verified)
| Metric | Value |
|--------|-------|
| P0 tasks | 5 ✅ |
| Phases A/B/C | ✅ ✅ ✅ (C = host-bookings page; HostPropertyDetails modal N/A) |
| Security items | 17 ✅ + audit S1–S10 and S12 closed (2026-09-25); **S11 closed** (backend + React + Ionic) |
| Finding K | **6 of 6 capped — closed 2026-09-23** (incl. WholeOrHalf bathrooms rule + sales.type required fix) |
| Findings | I tail + L + J open; K closed; audit S2–S7 + Rule 13 first two batches done |
| Demo | **Concluded** — staging deadline gone; items move to production hardening |

## 🎯 NEXT ACTION ON RESUME

1. **Chat 12.8 (report/block + moderation) — ✅ shipped 2026-10-12.** Backend
   (blocks/reports/moderation_actions, `BlockController`/`ReportController`/
   `ModerationController`, `not-suspended` middleware, IP-keyed start limit +
   distinct-host cap) and web (report/block controls in `ConversationPage`,
   admin "Reported Content" queue in `DashboardAdminPage`). 23 new tests; full
   suite 280 green. **`chat.open_contact_enabled` stays false** — the
   verified-email gate is still missing (see the P5.1 security-gate note).
   Remaining chat work: **12.7 Ionic chat UI** (after web), nav unread badge.
2. **P4 social auth (10.7) — Apple is the only thing left on the web side.**
   10.1–10.6 are done, Ionic is deferred to P6 deep links, and **Google web is
   live-verified** against a real client: real consent round-trip, real Google
   JWKS, real token exchange, and the full set-password round-trip confirmed on
   a live account. What remains needs a **paid Apple Developer membership**
   (Services ID, Team ID, Key ID, `.p8`). Live *device* QA stays pinned in P6 —
   no emulator or phone is attached, and the Ionic buttons cannot be built until
   deep linking can route a browser callback back into the app.

   ### Lessons from this work

   Every trap hit while building 10.1–10.7, with the symptom, how it was
   detected, and the fix, is written up in **`SKILLS.md`**. The two that cost the
   most time are worth repeating: a test that asserts against a response shape
   that does not exist passes silently, and a suite that reads the developer's
   real `.env` is a *different suite* from CI's. Check there first if anything
   similar appears.

   **10.7 runbook (for whoever adds Apple)**

   The ordering matters, because the redirect URI is derived from `APP_URL` and
   must be registered before the handshake can succeed.

   1. `php artisan social:check` with everything off. Confirms the command works
      and prints the exact callback URL to register. Nothing to fix yet.
   2. Register that callback with the provider. It must match character for
      character, path included, so copy it from the preflight output rather than
      retyping it. Re-run the preflight after changing `APP_URL`.
   3. Put the credentials in the **server** `.env` only. Never the frontend, and
      never a repo file.
   4. `php artisan config:clear`. `config:cache` is the single most common reason
      for "I set it and nothing changed" — the preflight warns when it detects a
      cached config.
   5. `php artisan social:check` again. It must now report the provider ready,
      and the button appears because the server starts offering it.
   6. Sign in once with a **throwaway** account and confirm provisioning,
      `linked_providers`, and `/set-password` all behave. Note the account id.

   **Apple specifics.** Needs a paid membership, a **Services ID** (this is
   `SOCIAL_AUTH_APPLE_CLIENT_ID`, a reverse-DNS string like `com.example.app`,
   *not* a bundle id), a **Team ID**, and a **Key ID** with its `.p8` downloaded
   once. Apple has no stored client secret: we sign a short-lived ES256 JWT per
   request, so the `.p8` contents are the only credential. It must be a **P-256**
   key — the preflight rejects RSA and other EC curves such as P-384, which
   parse fine and would only fail at the first real sign-in. Paste the PEM with
   real newlines or as literal `\n`, but **not** base64 and **not** as a file
   path.

   There is deliberately no support for pointing `SOCIAL_AUTH_APPLE_PRIVATE_KEY`
   at the `.p8` file: a path in a config value is a file-read primitive, and the
   paste is a one-off problem `social:check` diagnoses precisely. An
   `.env.example` comment claiming otherwise was wrong and has been corrected.

   **What live testing changed.** Configuring Google for real surfaced a bug that
   no amount of mocked testing would have: `phpunit.xml` pinned the database,
   cache and mailer but no social auth keys, so the suite read the developer's
   real `.env`. Five tests failed on a configured machine while passing in CI.
   Now fixed, and `social:check` exists precisely so the next provider does not
   need a human to guess whether it is wired up.

3. Web/mobile perf batch: ✅ web done (route code-splitting, hero video 19.6→6.2 MB, image compression, listing filter indexes). Remaining: Ionic bundle trim (modulepreload/Ionic overlay chunk), ratings caching (deferred).
4. Remaining hardening: env-based baseURLs, logo PNG, and non-demo test-data cleanup. Demo credential removal is the final P6 launch task.