# Handoff — Front Office (assistant) → Build (backend-engineer)

**Task:** Implement the two deferred contact-visibility guardrails (audit log + distinct-target cap) on `GET /users/{id}/profile`, then harden them per the security-expert review. Requested by the user.
**State:** `done` (fixes applied and tested; the remaining items below are named, not fixed).

## Changed

| File | Change |
|---|---|
| `backend/app/Http/Controllers/Api/UserProfileController.php:141` | New `recordReveal()`: one `DB::transaction`, `User::whereKey($viewer->getAuthIdentifier())->lockForUpdate()->first()` (`:153`), dedupe within window, cap check (`abort(429)` at `:167`), then insert. Replaces the earlier non-locking `guardDistinctTargetVelocity()` + unconditional insert. Called from `:119`. |
| `backend/database/migrations/2026_10_12_130000_create_contact_reveals_table.php` | New audit table (viewer/target FKs `cascadeOnDelete`, ip, revealed_email, revealed_phone, created_at; indexes on `(viewer_id,created_at)` + `(target_id,created_at)`). |
| `backend/app/Models/ContactReveal.php` | New model (`$timestamps = false`). |
| `backend/config/profile.php:20,22` | New: `contact_distinct_target_cap`=30, `contact_distinct_target_window_minutes`=60. |
| `backend/tests/Feature/ProfileContactVisibilityTest.php:261,276,297` | +3 tests: privileged reveal is audited; a blocked (429) reveal writes no row; re-views do not grow the log. |
| `backend/database/seeders/ExtraUsersSeeder.php` | Self-sufficient (creates `user2`/`user3@awa.com`); Pint-clean. |
| `backend/tests/Feature/ExtraUsersSeederIdempotencyTest.php` | New idempotency test. |
| `frontend/react/src/pages/PublicProfilePage.jsx:135` | Defensive `currentUser?.id` (not a real crash — see below). |
| `project-docs/ROADMAP.md:175` | S8 row: hardened behaviour + named gaps. |

## Verified

```
$ php artisan test
{"tool":"phpunit","result":"passed","tests":236,"passed":236,"assertions":832,"duration_ms":6844}

$ ./vendor/bin/pint --test app/Http/Controllers/Api/UserProfileController.php tests/Feature/ProfileContactVisibilityTest.php
{"tool":"pint","result":"passed"}
```

## Not done / do not redo

**Deliberately not done:**
- Finding 3 (`GET /admin/all-users` bulk PII unaudited): narrowed the documented claim instead of auditing. Auditing a bulk endpoint needs a shape decision (per-target rows vs one bulk event) and a retention policy — out of scope here. Named in the ROADMAP S8 row.
- Finding 4 (multi-account defeats the cap): by design; belongs with guardrail #6.
- Finding 5 (`cascadeOnDelete` erases the trail): left as is; changing it needs a retention decision.
- Guardrail #6 (verified viewer): still unimplemented.
- `contact_reveals` retention/pruning: not added.

**Do not redo:**
- Do not lower the shared `throttle:300,1` group (`routes/api.php:100`) — the dedicated `profile-contact` limiter is the right shape.
- The cap firing at exactly N is correct (30 allowed, 31st blocked).
- The lock is a real DB guarantee (InnoDB row lock). The security-expert preferred a `(viewer_id, target_id, window_bucket)` unique constraint; that changes the sliding window to a fixed bucket and needs a new column. The lock preserves the sliding window with no schema change. Swapping to the constraint is a deliberate design change, not a bug fix.
- `currentUser.id` at `frontend/react/src/pages/PublicProfilePage.jsx:135` is **not** a crash — `currentUser` is `{}`, never null (`getUser()` returns `JSON.parse(... || "{}")`; no `setUser(null)` anywhere). The `?.` is defensive only.

**Open questions for backend-engineer:**
- Finding 3: audit `allUsers`, or keep the narrowed claim? (Security: a control that overstates coverage is worse than a named gap.)
- Retention: prune `contact_reveals` older than the window, or keep for audit?

## Evidence

- Security review of the guardrails: `audits/2026-10-12-security-expert-profile-contact-guardrails.md` (findings #1–#5).
- Security handoff: `audits/2026-10-12-handoff-security-expert-to-backend-engineer-profile-contact-guardrails.md`.
- Original exposure review: `audits/2026-10-12-security-expert-profile-contact-exposure.md`.
