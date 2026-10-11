# Handoff — Quality (`qa-tester`) → Build (`backend-engineer`)

**Task:** QA the test coverage of the applied ponytail-audit refactor in
`ard-w-aqar`; asked by the user (Front Office). Report:
`audits/2026-10-07-ponytail-audit/2026-10-10-qa-tester-applied-cuts.md`.
**State:** `done` (review complete; no code changed — the user instructed
"do not edit any code or tests").

## Changed

| File | Change |
|---|---|
| `audits/2026-10-07-ponytail-audit/2026-10-10-qa-tester-applied-cuts.md` | new — the review (findings, negative controls, minimum test list) |
| `audits/2026-10-10-handoff-qa-tester-to-backend-engineer.md` | new — this handoff |

No application or test file was modified. The repo working tree is exactly as
found (only the two audit `.md` files above are new).

## Verified

Run from the repo (`/home/admin/AGY/ard-w-aqar/backend`):

```
$ php artisan test
{"tool":"phpunit","result":"passed","tests":176,"passed":176,"assertions":643,"duration_ms":6065}
```

```
$ cd frontend/react && node scripts/verify-page-wiring.mjs
OK — 8 page wrappers wired correctly.   # exit 0
```

Negative controls were run in an isolated copy (`/tmp/opencode/qa-nc-1791660844`),
not in the repo. Full table in the report. The load-bearing results:

```
# NC1/2 - base rule price.max 99999999.99 -> 5 in Store+UpdateRentPersonalRequest
$ php artisan test --filter='RentRequestRulesTest'
{"result":"passed","tests":3,"assertions":9}          # base drift is INVISIBLE

# NC5 - delete fetchFn={getPersonalRentals}, keep the import (RentPersonalPage.jsx)
$ node scripts/verify-page-wiring.mjs
OK — 8 page wrappers wired correctly.   # exit 0 - bad wrapper passes

# NC8 - GET /api/all-my-properties?per_page=0 (throwaway test)
STATUS=500
DivisionByZeroError: Division by zero in app/Http/Controllers/Api/AllMyPropertiesController.php:50
```

Confirmed the two new PHP tests are *not* vacuous — NC-A (`floors` nulled) fails
`ListingNormalizerTest.php:107`, NC-B (business `bedrooms` `numeric`→`integer`)
fails `RentRequestRulesTest.php:32`.

## Not done / do not redo

**Deliberately not done:**
- **No endpoint tests were written** — the user's instruction was read-only. The
  highest-value next action is the authorization matrix in the report's Q3 §1:
  for `Sale`/`RentPersonal`/`RentBusiness`, non-owner `PUT`/`DELETE` → 403,
  owner → 202/204, unauthenticated → 401. This is the bulk of the residual risk.
- No fix for the `?per_page=0` 500 (`AllMyPropertiesController.php:39,50`).
- No change to `verify-page-wiring.mjs` (would need to assert literal prop
  bindings, not `src.includes`, and add a `filters` token).

**Do not redo:**
- **The normalizer/request tests are not vacuous.** They fail for what they
  assert (NC-A/NC-B). Do not rewrite them to "make them stronger" — the work is
  *adding* the endpoint layer and the specific missing inputs (Q2), not replacing
  what exists.
- The trait bodies and the deleted `view`/`viewAny` policies were already
  diff-verified by `code-reviewer` (`2026-10-10-code-reviewer-applied-cuts.md`)
  and re-confirmed here (`grep` → no callers). Do not re-open those.
- `?per_page=0` is **pre-existing**, not introduced by the refactor — the diff
  left that block untouched. Fix it if you touch the file, but do not attribute
  it to the audit.

**Open questions for Build:**
- None blocking. Decide whether the `per_page=0` 500 is fixed now (one-line clamp)
  or filed separately; the report recommends including it as a regression test.

## Evidence

- 176/643 baseline: command above.
- Base-drift invisibility: NC1/2 output above; `RentRequestRulesTest.php:19-30,32-46`;
  `StoreRentPersonalRequest.php:34`; `UpdateRentPersonalRequest.php:34`.
- Wiring false-negative: NC5 output above; `scripts/verify-page-wiring.mjs:33`.
- `?per_page=0` 500: NC8 output above; `AllMyPropertiesController.php:39,50`.
- No endpoint coverage: `grep '/api/(sales|rent-personal|rent-business|my-sales|…)' backend/tests` → no matches; the only listing-endpoint hits are redaction checks at `SetPasswordTest.php:244,308,326,329`.
- Gate sites never exercised: `SaleController.php:58,97,112`; `RentPersonalController.php:62,106,130`; `RentBusinessController.php:58,100,124`.

---

## Resolution note (2026-10-10, assistant)

All "Not done" items above were picked up and closed by the assistant in the
same session:

- **Endpoint tests written** — `backend/tests/Feature/ListingEndpointAuthTest.php`
  (11 tests): auth matrix (unauth 401, view-only user 403 even on own listings,
  host owner 201/202/204, host non-owner 403, admin any), owner scoping of
  `my-sales`/`all-my-properties`, the `FiltersListings` contract, the
  `SavesAmenities` whitelist, and the `per_page=0` regression guard. Negative
  controls proven: removing the policy ownership check fails the IDOR test;
  removing the clamp reproduces the original 500.
- **`?per_page=0` 500 fixed** — `AllMyPropertiesController` now clamps
  `per_page` to 1–50 and `page` to ≥1 (matching `UserProfileController`/
  `FavouriteController`); covered by the regression guard above.
- **`verify-page-wiring.mjs` deliberately left as-is** — documented decision:
  it catches the crossed-file failure mode it was built for (NC7). A full
  semantic check (literal prop bindings, filter axis) is noted as future work,
  not worth the complexity for a 46-line dependency-free check.
- Suite now **190 tests / 705 assertions green** (was 176/643 at handoff time).
