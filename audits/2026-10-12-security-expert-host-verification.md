# Security review — Host verification flow

- **Date:** 2026-10-12
- **Reviewer:** `security-expert`
- **Scope:** host-verification store/show/index/approve/reject, model, resource, `toggleRole`, routes, migration.
- **State:** read-only review. **Nothing was edited.**
- **Threat model:** actors = anonymous, authenticated base `user`, `support`, `admin`, `super_admin`, the operator. Valuable data = `national_id` (government PII), residential `address`, and the approval state that gates the `user → host` transition (which in turn unlocks listing creation). Entry points = `GET|POST /api/host-verification` (own record), `GET /api/admin/host-verifications` (staff list), `POST /api/admin/host-verifications/{id}/approve|reject`, `POST /api/auth/role/toggle`.

---

## Summary

**No critical or high findings.** No IDOR, no mass assignment, no injection, no secret exposure, and no stored XSS reachable from this flow. Findings are data-minimisation and integrity issues, ranked below.

| # | Severity | Finding | Location |
|---|----------|---------|----------|
| 1 | Medium | `support` receives every applicant's full `national_id` while being unable to act on the record | `HostVerificationController.php:76,86` · `HostVerificationResource.php:23` |
| 2 | Medium | Check-then-create in `store()` has no transaction/lock and no DB constraint — concurrent submissions create duplicate active records | `HostVerificationController.php:23-51` · migration `:27` |
| 3 | Low | Grandfather backfill fabricates `approved` records (sentinel `national_id`, `reviewed_at` set, `reviewed_by` null) — false verification audit trail | migration `:33-41` |
| 4 | Low | No dedicated rate limit on `POST /host-verification`; only the global 300/min budget applies | `routes/api.php:100,121` · `AppServiceProvider.php:46-117` |
| 5 | Low | Admin listing is unpaginated and returns all history + full PII in one response | `HostVerificationController.php:80-83` |
| 6 | Low | `national_id` has no format/length validation beyond `max:255` | `HostVerificationController.php:40` |
| 7 | Info | Stale docblock says `user → host` is "always allowed", contradicting the implemented gate; other role paths bypass verification by design | `AuthController.php:371`, `:308-310` · `PromotesListingOwnersToHost.php:34-40` |

---

## Detail

### 1. Medium — `support` can read the full `national_id` of every applicant, but cannot act on any

**Severity reasoning.** This is a persistent, bulk exposure of government-ID PII to the lowest-privileged staff role. `support` has no ability to approve or reject (that is admin-only), so the PII serves no function for them — it is pure over-collection. Impact scales with the applicant pool and with however low-trust the support role is (outsourced/contract support is common). Not High because it requires an authenticated staff account, not an anonymous attacker.

**Location.**
- `backend/app/Http/Controllers/Api/HostVerificationController.php:76` — the list gate includes `'support'`.
- `backend/app/Http/Controllers/Api/HostVerificationController.php:86` — the whole collection is returned.
- `backend/app/Http/Resources/HostVerificationResource.php:23` — `'national_id' => $this->national_id` is emitted unconditionally.

**Concrete path.** Authenticate as any `support` account → `GET /api/admin/host-verifications` → response contains `national_id`, `address`, and `statement` for **every** user who ever submitted. `backend/tests/Feature/HostVerificationTest.php:278-292` proves support is accepted (200) and only approving is blocked (403).

**Reproduction.**
```
GET /api/admin/host-verifications
Authorization: Bearer <support-token>
→ 200 {"data":[{"id":..,"national_id":"...","address":"...","statement":"...","user":{...}}, ...]}
```

**Recommended fix.** Do not expose `national_id` on the list at all. Either
(a) wrap the field so it is only present for `admin`/`super_admin` — e.g. `'national_id' => $this->when($request->user()?->role?->slug !== 'support', $this->national_id)`, or better a dedicated `host_verifications.view_pii` permission; and
(b) if support genuinely needs it, return it masked (`••••••1234`) in the list and require a separate audited reveal endpoint.
The permission approach is stronger because it makes the exposure a checked capability rather than a role-slug list duplicated in two places (`:76` and `:95`).

---

### 2. Medium — `store()` check-then-create race allows duplicate active verification records

**Severity reasoning.** Integrity flaw with a concrete, unauthenticated-privilege exploit: an authenticated user can inject many `pending` rows into the admin review queue in a burst. It does not bypass the `user → host` gate (that reads `latestFor`, which returns the highest id — still pending), so it is not a privilege escalation. It is bounded by the throttle budget (see #4), which is high.

**Location.**
- `backend/app/Http/Controllers/Api/HostVerificationController.php:23-51` — reads `latestFor($user->id)` at `:23`, branches, then `create()`s at `:45`, with no transaction or row lock.
- `backend/database/migrations/2026_10_11_213638_create_host_verifications_table.php:27` — the only index is `['user_id', 'status']`, non-unique.

**Concrete path.** A user whose latest record is `rejected` (or who has none) fires N concurrent `POST /api/host-verification`. Each request reads the same "no active request" state before any insert commits, and each inserts a `pending` row. Result: N pending records instead of one, breaking the "a user may only have one active request" invariant documented at `:15-17` and flooding the review list.

**Reproduction (concurrency required):**
```
seq 1 50 | xargs -P50 -I{} curl -s -o /dev/null -w "%{http_code}\n" \
  -X POST https://<host>/api/host-verification \
  -H "Authorization: Bearer <user-token>" -H "Content-Type: application/json" \
  -d '{"national_id":"1","address":"a","statement":"s"}'
# then, as admin: GET /api/admin/host-verifications shows many pending rows for one user
```

**Recommended fix (structural).** Make the invariant unrepresentable at the data layer, not only in PHP:
- Default: wrap the check-and-insert in `DB::transaction(...)` with `User::whereKey($user->id)->lockForUpdate()` first, so submissions for one user serialise.
- Stronger: a partial unique index on `(user_id) WHERE status = 'pending'` (Postgres) or a generated-column unique key (MySQL 8), so the DB rejects the second active row outright.
Note the existing test `HostVerificationTest.php:121-139` intentionally allows two rows (rejected + pending), so a plain `unique(user_id, status)` is **not** correct — it would block repeated rejections.

---

### 3. Low — Backfill fabricates `approved` verification records with no reviewer and a sentinel ID

**Severity reasoning.** Not attacker-reachable — it runs once at migration time. But it writes data that falsely asserts identity verification: an audit or a future "is this host verified?" check will read `status='approved'` for accounts that were never reviewed. The sentinel string also occupies the PII column.

**Location.** `backend/database/migrations/2026_10_11_213638_create_host_verifications_table.php:33-41`. The `selectRaw` (`:39`) inserts `national_id='grandfathered'`, `address='grandfathered'`, `status='approved'`, `reviewed_at=CURRENT_TIMESTAMP`, and leaves `reviewed_by` null.

**Concrete impact.** For every pre-existing account holding the `host` role, the table now contains an "approved" record with a fabricated `reviewed_at`, no reviewer, and a non-ID in the `national_id` column. Any report, export, or downstream feature that treats `approved` as proof-of-identity is wrong for all of them. This matters because the same result could have been achieved without asserting verification.

**Recommended fix.** Give legacy rows their own state rather than reusing `approved` — e.g. a `status='legacy'` value (or a `source`/`verified` column) with `reviewed_by`/`reviewed_at` left null and `national_id` null/PII-free — and have the `toggleRole` gate (`AuthController.php:402-420`) accept `approved` **or** `legacy` explicitly. That keeps the stated intent ("do not lock existing hosts out") while keeping "verified" honest. Also confirm the decision to grandfather every legacy `host` is intended: prior to this feature `user → host` was open self-service (see #7), so these accounts were never identity-checked.

---

### 4. Low — No dedicated rate limit on `POST /host-verification`

**Severity reasoning.** Not exploitable on its own, but it widens the window for #2 and permits submission-flooding at 300 requests/minute per authenticated user. The codebase already rate-limits every other write-ish endpoint by name; this one was missed.

**Location.** `backend/routes/api.php:121` is inside the group throttled at `routes/api.php:100` (`throttle:300,1`). `backend/app/Providers/AppServiceProvider.php:46-117` defines named limiters for login/register/profile-update/password/social — but none for host-verification.

**Concrete path.** An authenticated user sends up to 300 `POST /api/host-verification` per minute. In the steady state the pending-check blocks repeats, so the real limit is the concurrency window (#2), but the budget is far larger than this flow needs.

**Recommended fix.** Add `RateLimiter::for('host-verification', fn ($r) => Limit::perMinute(5)->by('user:'.$r->user()?->getAuthIdentifier()))` in `AppServiceProvider.php` and put `->middleware('throttle:host-verification')` on `routes/api.php:121`, matching the `profile-update` pattern at `AppServiceProvider.php:58-62`.

---

### 5. Low — Unpaginated admin listing returns the full history in one response

**Severity reasoning.** Availability/performance plus a maximised single-shot PII blast: the endpoint loads every verification row ever created, with eager relations, before serialising. Response size grows without bound as the platform accumulates applications.

**Location.** `backend/app/Http/Controllers/Api/HostVerificationController.php:80-83` — `->get()` with no `paginate()`/limit.

**Recommended fix.** Paginate (`->paginate(50)`), default to `pending`, and offer status as an explicit filter. This also reduces the exposure surface in #1.

---

### 6. Low — `national_id` is unvalidated beyond `max:255`

**Severity reasoning.** No direct exploit — value is stored and rendered as text (React escapes it; see "checked" below). But an identity field should be validated at the boundary, and the absence means the review UI can receive arbitrary strings.

**Location.** `backend/app/Http/Controllers/Api/HostVerificationController.php:40` — `['required', 'string', 'max:255']`.

**Recommended fix.** Validate to the expected national-ID format/length (e.g. Jordanian national ID: digits, fixed length) via a regex or a `Rule`, and trim/normalise before storage.

---

### 7. Info — Stale docblock and out-of-scope verification-gate bypasses

- **Stale docblock (doc risk):** `backend/app/Http/Controllers/Api/AuthController.php:371` states `user -> host : always allowed (opts in to hosting)`, but the implemented code at `:398-428` requires an approved verification. A maintainer trusting the comment could "restore" the open toggle and silently remove the gate. Update the comment to match.
- **Role-assignment paths that bypass the gate (by design, not attacker-reachable):**
  - `AuthController::updateUserRole` writes `role_id` directly (`:308-310`) — an admin action, acceptable.
  - `PromotesListingOwnersToHost` promotes any listing owner to `host` with no verification (`backend/database/seeders/Concerns/PromotesListingOwnersToHost.php:34-40`). This is a seeder (dev/demo), not an external entry point, but it means any environment where seeders run produces hosts that never passed verification. Confirm production never seeds demo data.

---

## Answers to the five questions

1. **IDOR — none found.** Every path is scoped by the authenticated principal or by role:
   - `show()` reads `HostVerification::latestFor($request->user()->id)` — no client-supplied id (`HostVerificationController.php:64`).
   - `index()` is role-gated (`:76`).
   - `approve()`/`reject()` are role-gated to `admin`/`super_admin` (`:95`, `:125`) and `findOrFail($id)` (`:99`, `:129`). Acting on an arbitrary `{id}` is intentional and authorised by role, so it is **not** IDOR. `support` is correctly blocked from both (proved at `HostVerificationTest.php:290-298`).
   - No other route reads or mutates a `HostVerification` by id (grep of `national_id`/`HostVerification` across the repo).

2. **`national_id` to a non-owner, non-admin caller — YES, via `support`.** Finding #1. It is **not** exposed anywhere public: `UserResource` whitelists fields and never includes verification data (`UserResource.php:46-83`); the only frontend uses are the admin dashboard (`DashboardAdminPage.jsx:410`) and the owner's own form (`ProfileSettingsPage.jsx:611-622`).

3. **Rate limiting — global only, no dedicated limiter.** Finding #4, and the concurrency gap in #2.

4. **Mass assignment / validation / error leakage:**
   - Mass assignment: **none.** `store()` builds an explicit array with `user_id` taken from the auth user, not the request (`HostVerificationController.php:45-51`). `user_id`/`status`/`reviewed_by` are never read from request input.
   - Validation: only finding #6 (`national_id` format).
   - Error leakage: **none found.** `APP_DEBUG=false` (`backend/.env:4`), so the default handler does not return stack traces; `findOrFail` (`:99`, `:129`) yields a plain 404 and no internal identifiers are echoed in the 403/409/422 bodies.

5. **Migration backfill — finding #3.** No injection risk (all literals are static), but it fabricates `approved` records and conflates "not locked out" with "identity verified".

## Checked, found nothing

- **Injection** (SQL/command/template/path): no raw SQL or shell construction from request input in the reviewed files. `findOrFail` is parameterised; `orderByRaw` at `HostVerificationController.php:81` is a static string; the migration's `selectRaw` (`:39`) contains only literals.
- **Stored XSS:** the review UI renders `national_id`/`address`/`statement`/`rejection_reason` as React text nodes with default escaping (`DashboardAdminPage.jsx:410,413,416,420`), and `dangerouslySetInnerHTML` appears nowhere in `frontend/react/src` (only in two comments). React escapes the value, so the missing format validation (#6) cannot escalate to script execution.
- **Secrets/credentials:** none present in any reviewed file.
- **Authentication/session of the flow itself:** all host-verification routes sit behind `auth:api` (`routes/api.php:100,120-121`); unauthenticated submission returns 401 (`HostVerificationTest.php:58-62`).

## Verification

```
$ php artisan test --filter=HostVerificationTest
{"tool":"phpunit","result":"passed","tests":19,"passed":19,"assertions":49,"duration_ms":1164}
```
