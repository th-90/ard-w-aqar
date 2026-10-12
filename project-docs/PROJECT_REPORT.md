# Ard W Aqar — Project Report

**Date:** 2026-10-12
**Scope:** Project overview, current state, this session's work, and open items.
**Source of truth for planning:** [`ROADMAP.md`](ROADMAP.md). This report is a
readable summary, not a replacement for it.

---

## 1. What the project is

Ard W Aqar is a Lebanese real-estate platform: **buy, sell, and rent property in
one place**. It is a marketplace, not a classifieds board — it carries the
account, booking, rating, and messaging pieces that make a listing actionable.

The repository holds **three applications sharing one Laravel API**:

| App | Path | Stack | Dev server |
|-----|------|-------|-----------|
| API | `backend/` | Laravel 13.26, PHP 8.3, Passport, MySQL | :8000 |
| Web | `frontend/react/` | React 19, Vite 8, react-router-dom 7, Bootstrap 5 | :5173 |
| Mobile | `frontend/ionic-react/` | Ionic React 9, Capacitor 8, React 19, Vite 8 | :8100 |

Both clients are pure consumers of the API — no shared code, no shared database.
All business logic, authorisation, and data live in the backend. See
[`../README.md`](../README.md) for setup and run instructions.

---

## 2. Current status

**Stage:** post-demo, production-hardening. The demo has concluded, so
staging-deadlined items are now general hardening work.

**Verified 2026-10-12:** `php artisan test` → **281 passed / 986 assertions**.

### Built and verified

- **Foundation (P0) + security baseline** — 17-item hardening (throttling, image
  authenticity + dimensions, filename sanitisation, password regex, email
  validation, `UserResource`/401 JSON, impersonation expiry + audit,
  open-redirect guard, storage symlink).
- **Auth & roles** — four roles (`user`, `support`, `admin`, `super_admin`),
  Passport bearer tokens (24h TTL), email verification, password reset,
  audit-logged impersonation.
- **Listings** — sale / personal rental / business rental, full owner-scoped CRUD
  with Policy checks, photos (max 15 + primary), amenities, YouTube embeds,
  Leaflet maps, search/filter/pagination.
- **Favourites** — polymorphic across listing types.
- **Bookings** — short-term personal rentals, availability + race protection
  (`lockForUpdate`), 10% commission deducted host-side, mock payment.
- **Ratings** — renter → host + listing, one row per completed booking.
- **Profiles** — public profile, profile picture, per-field contact visibility
  (default private) with a reveal audit log and a distinct-target cap.
- **Social sign-in** — Google web live-verified; Apple pending real credentials.
- **In-app chat** — renter ↔ host messaging, booking-gated for short-term
  personal rentals; web inbox + thread UI.
- **Moderation (12.8)** — report/block, admin moderation queue, account
  suspension. See section 3.
- **Performance** — web route code-splitting (initial JS 952 kB → 364 kB), hero
  video 19.6 MB → 6.2 MB, image compression, listing filter indexes.

### Security findings (S1–S12)

All closed. Highlights: cleartext-HTTP policy (S1), Passport TTL (S2), web 401
interceptor (S3), booking payout leakage (S4), public-endpoint throttling (S5),
CORS (S6), photo caps (S7), public-profile PII (S8, partially reopened as a
per-field opt-in), raw-HTML sink (S9), mock card fields (S10), enumeration +
verification/reset (S11), Android backup (S12).

---

## 3. This session — ROADMAP 12.8 (chat report/block + moderation)

**Committed:** `bf50ce2` (32 files, +3672/−37).

### Backend

- **Schema:** `blocks` (unique blocker/blocked), `reports` (morph target +
  `snapshot_body`), `messages.hidden_at`/`hidden_by`,
  `conversations.closed_at`/`closed_by`, `users.suspended_at`,
  `moderation_actions` (append-only audit).
- **`BlockController`** — user-level block (covers all of a host's listings),
  mutual in effect, idempotent, uniform 404 when there is no shared thread.
- **`ReportController`** — conversation/message/user targets, body snapshot for
  messages, duplicate open report returns the existing row, uniform 404 for
  non-participants.
- **`ModerationController`** — staff queue (admin/support/super_admin read),
  resolve (dismiss / hide message / close conversation) and suspend/unsuspend
  restricted to admin/super_admin, no self-review, every action audited.
- **`EnsureUserIsNotSuspended`** middleware + login check; suspension revokes
  active tokens.
- **Rate limits:** `chat-start` now also IP-keyed; distinct-host cap on thread
  start.
- **Tests:** 24 in `ChatModerationTest`.

### Web

- `ConversationPage` — report/block menu, generic read-only copy (no block
  disclosure), notice banner.
- `DashboardAdminPage` — "Reported Content" queue + resolve/suspend modal.
- `moderationService`, `ReportModal`, `BlockConfirmModal`.

### Verified / not verified

- **Verified:** full suite 281 passed; Pint clean on changed files; `npm run
  build` + `lint` + `verify` pass; migrations applied to dev MySQL.
- **Not verified:** no headless browser, so the report/block UI and the admin
  queue are build/lint-verified only — not visually or E2E confirmed.

### The gate stays closed

`chat.open_contact_enabled` remains **`false`**. Report/block narrows the
cheap-account evasion finding but does not close it — the verified-email gate is
still missing. The `config/chat.php` comment and the ROADMAP now say so.

---

## 4. Open items

### Security follow-ups (from the 12.8 threat model)

1. **Verified-email gate** for the first open-contact message — the only control
   against multi-account evasion. Needs a product decision (changes onboarding).
2. **Report retention** — `reports.reporter_id` is `cascadeOnDelete`, so deleting
   a reporter erases their reports. Needs a decision: tombstone / anonymise /
   keep.
3. **Contact-reveal suppression on block** — a blocked user can still reveal the
   blocker's contact details via the profile page.
4. **Report distinct-target velocity cap** — partially mitigated by the
   `chat-start` distinct-host cap.
5. **Named `report-submit` / `block-toggle` limiters** — reports/blocks reuse
   `throttle:chat-send`; unblock has no limiter.

Full detail: `audits/2026-10-12-handoff-assistant-to-security-expert-chat-12.8.md`.

### Other open work

- **Apple social auth (10.7)** — needs a paid Apple Developer membership.
- **12.7 Ionic chat UI** — port the web chat to `frontend/ionic-react`.
- **Ionic bundle trim** — modulepreload / Ionic overlay chunk splitting.
- **P6 launch cleanup** — remove seeded/demo credentials, rotate passwords,
  revoke tokens. Production launch blocker, intentionally last.

---

## 5. Next steps

1. **Security follow-ups** (section 4) — the user's stated next task.
2. **12.7 Ionic chat UI** — after the security follow-ups.
3. **Apple social auth** — when credentials exist.

---

## 6. How to read this project

- **Plan:** `ROADMAP.md` (source of truth).
- **Operational rules and traps:** `SESSION_NOTES.md`.
- **Lessons learned:** `SKILLS.md` — read before writing tests or running
  commands that rewrite files.
- **Reviews:** `audits/` — dated reports, every claim cited to a file and line.
  Judge them by what you can verify, not by how confident they sound.
