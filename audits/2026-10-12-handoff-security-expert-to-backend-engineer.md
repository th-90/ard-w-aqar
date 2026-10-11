# Handoff — Security (`security-expert`) → Build (`backend-engineer`, with `data-engineer` for the migration)

**Task:** Security review of the newly added host-verification flow, requested by the user. Findings report: `audits/2026-10-12-security-expert-host-verification.md`.
**State:** `resolved` — review complete; all findings implemented by Build (see Resolution below).

## Changed

None. This was a read-only review; no files were edited.

## Verified

```
$ php artisan test --filter=HostVerificationTest        # run from backend/
{"tool":"phpunit","result":"passed","tests":19,"passed":19,"assertions":49,"duration_ms":1164}
```

```
$ grep -rn "dangerouslySetInnerHTML" frontend/react/src
# only two comment lines (ReviewsListModal.jsx:20, RatingDisplay.jsx:12) — no live use
```

`APP_DEBUG=false` at `backend/.env:4`. No named rate limiter for host-verification in `backend/app/Providers/AppServiceProvider.php:46-117`.

## Not done / do not redo

**Deliberately not done:**
- Every fix in the findings report — Security stops and flags; a human decides, then Build implements. Findings 1-6 all need code changes; #3 and the #2 index need `data-engineer`.
- Confirmation of whether `support` seeing `national_id` is an accepted business decision. That is a product/security sign-off, not a code question.

**Do not redo:**
- The review already checked and cleared IDOR, mass assignment, injection, stored XSS, secret exposure and error-message leakage. Do not spend time re-deriving "is there an IDOR on `{id}`": `approve`/`reject` are role-gated at `HostVerificationController.php:95,125`; `show` has no client id (`:64`). The residual issues are the six in the report.
- **Trap for the race fix (#2):** a plain `unique(user_id, status)` constraint is **wrong** — `HostVerificationTest.php:121-139` intentionally allows a `rejected` row and a later `pending` row for the same user. Use a transaction + `lockForUpdate` on the user row, or a **partial** unique index on `status='pending'` only (Postgres) / a generated-column unique key (MySQL 8).
- The missing `national_id` format validation (#6) is **not** an XSS vector: the admin UI renders it as an escaped React text node. Treat it as boundary validation, not a vulnerability.

**Open questions for Build:**
- Is `support` intended to hold PII-viewing capability? If yes, record it as a permission (`host_verifications.view_pii`) rather than the role-slug lists at `HostVerificationController.php:76,95`, which are duplicated and drift-prone.
- Should grandfathered hosts be a new `status='legacy'` (honest audit trail) or is reusing `approved` acceptable? `AuthController.php:398-420` accepts only `approved` today.

## Evidence

All citations are in `audits/2026-10-12-security-expert-host-verification.md`. Key boundaries: `HostVerificationController.php:23-51` (race), `:76,86` + `HostVerificationResource.php:23` (support PII), migration `:33-41` (backfill), `routes/api.php:100,121` (rate limit), `AuthController.php:371` (stale docblock).

## Resolution (Build, 2026-10-12)

All seven findings implemented. Committed in `0b7ff3f` (finding #1) and the follow-up commit for #2-#7.

| # | Status | What was done |
|---|--------|---------------|
| 1 | Fixed (`0b7ff3f`) | `host_verifications.view_pii` permission added, granted to admin/super_admin only; `HostVerificationResource` gates `national_id` behind owner-or-permission. |
| 2 | Fixed | `store()` wrapped in `DB::transaction` with `User::whereKey(...)->lockForUpdate()`; no plain `unique(user_id,status)` added (would break resubmission). |
| 3 | Fixed | New `status='legacy'`; backfill + a conversion migration set `national_id`/`address`/`reviewed_by`/`reviewed_at` to NULL. Columns relaxed to nullable. `toggleRole` accepts `approved` OR `legacy`. |
| 4 | Fixed | Named `host-verification` limiter (5/min per user) in `AppServiceProvider`; applied to the route. |
| 5 | Fixed | `index()` paginates at 50 with an optional `?status=` filter. **Deviation:** default is all statuses (pending first), not pending-only — the admin UI has no status filter and renders status badges, so pending-only would hide history and make the badges dead. |
| 6 | Fixed | `national_id` validated as `regex:/^\d{10}$/` and trimmed. |
| 7 | Fixed | Stale docblock at `AuthController.php:371` corrected. |

**Verified:** `php artisan test` → 216 tests / 777 assertions pass. Real-DB smoke test: migration converted 4 grandfathered rows to `legacy` with NULL PII; admin list returns paginated `{data,links,meta}` with `national_id` key present; support list omits `national_id` entirely.

**Regression caught during review:** the first pagination attempt returned the raw paginator (`response()->json($paginator)`), which bypassed the resource and re-leaked `national_id` to every staff role. Fixed by returning `HostVerificationResource::collection($paginator)`; covered by `test_support_list_omits_national_id`.

**Left undone (deliberate):** the `support` role still receives applicant `address`/`statement` (only `national_id` is gated). If support should not see those either, that is a product decision, not a code fix.

