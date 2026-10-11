# Handoff — Security (`security-expert`) → Build (`backend-engineer`, with `data-engineer` for the migration)

**Task:** Security review of the newly added host-verification flow, requested by the user. Findings report: `audits/2026-10-12-security-expert-host-verification.md`.
**State:** `partial` — review complete; **no fixes applied** (security reports, does not patch).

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
