# QA Tester — Test Coverage of the Applied Ponytail-Audit Cuts

**Date:** 2026-10-10
**Reviewer:** `qa-tester`
**Scope:** The three verification artifacts added by the 2026-10-07 over-engineering
audit — `ListingNormalizerTest`, `RentRequestRulesTest`,
`frontend/react/scripts/verify-page-wiring.mjs` — plus the uncovered endpoint
refactor (`SaleController`, `RentPersonalController`, `RentBusinessController`,
`AllMyPropertiesController`, `UserProfileController`).
**Method:** read every artifact and its subject in full; ran the suite
(`176 passed / 643 assertions`); ran seven isolated negative controls in a
`/tmp` copy (repo untouched, per instruction); grepped the test tree for endpoint
and policy coverage.
**Related:** `COVERAGE.md`, `2026-10-10-code-reviewer-applied-cuts.md`.

**Verdict in one line:** the two new PHP tests are *not* vacuous — each can fail
for the behaviour it asserts (proven below) — but all three give less assurance
than their own docblocks claim, and the refactored controllers have no
authorization test at all.

---

## Summary

Worst first. Severity is the cost of the bug this gap lets through.

| # | Sev | Finding | Location |
|---|-----|---------|----------|
| 1 | **High** | No endpoint-level test issues a request to any listing CRUD route; every `Gate::authorize` in the three refactored controllers is unexercised, so a non-owner IDOR regression cannot fail the suite | `SaleController.php:58,97,112`; `RentPersonalController.php:62,106,130`; `RentBusinessController.php:58,100,124` |
| 2 | **High** | `RentRequestRulesTest` cannot detect a regression in the *shared base* rules — a changed base value leaves all 3 tests green (negative control NC1/NC2) | `RentRequestRulesTest.php:19-30,32-46` |
| 3 | **Medium** | `verify-page-wiring.mjs` checks token *presence*, not wiring: deleting the `fetchFn` prop (leaving the import) still prints `OK — 8 page wrappers wired correctly`, as does passing the wrong filter axis | `scripts/verify-page-wiring.mjs:33,18-27` |
| 4 | **Medium** | `AllMyPropertiesController::index` does not clamp `per_page`; `?per_page=0` returns **HTTP 500** `DivisionByZeroError` (proven, NC8) | `AllMyPropertiesController.php:39,50` |
| 5 | **Medium** | `ListingNormalizer` null/empty branches are unpinned: `host===null`, `primary_photo_url===null`, `profile_picture===null`, `total_ratings===null→0`, `avg_listing_rating===null` (NC3, NC4) | `ListingNormalizerTest.php:30-40,71-105,175-209`; `ListingNormalizer.php:60-78` |
| 6 | Low | `test_business_update_validates_identically_to_personal_update` compares an inherited method to itself — near-tautological | `RentRequestRulesTest.php:19-30` |
| 7 | Low | The business shape test asserts no key order, despite the class docblock claiming key order for "all three listing types" | `ListingNormalizerTest.php:14-18,175-209` |
| 8 | Low | Most pass-through normalizer values (`name`, `location`, `price`, `latitude`, `longitude`, …) are never asserted; a field-map swap survives | `ListingNormalizerTest.php:107-138`; `ListingNormalizer.php:38-53` |
| 9 | Low | The wiring check runs in no automated pipeline — no CI file, no git hook, no `test` script | `frontend/react/package.json:6-12` |

---

## Q1 — Are the new tests meaningful?

Short answer: **yes for what they assert, no for what they claim.** Each artifact
was made to fail for its intended reason where I could (NC-A, NC-B, NC7 below);
the problems are the gaps, not frozen assertions.

| Artifact | Can it fail? | Caveat |
|---|---|---|
| `ListingNormalizerTest` | **Yes.** NC-A: making `floors` always `null` fails `test_sale_shape_key_order_and_values` at line 123. The `array_keys` assertion at line 111 is a genuine order lock. | ~17 of ~29 values are pass-through and unasserted (finding #8); all null/empty branches untested (#5). |
| `RentRequestRulesTest` | **Partly.** NC-B: flipping the business `bedrooms` rule to `integer` fails the store test at line 41. | The base-value guarantee is false (finding #2); the update test is near-tautological (#6). |
| `verify-page-wiring.mjs` | **Partly.** NC7: swapping both the import and the prop fails with `missing getPersonalRentals` (exit 1). | It cannot see a removed binding (NC5) or a wrong axis (NC6) — findings #3. |

The one directly vacuous assertion is #6: `(new UpdateRentBusinessRequest())->rules()`
has no override, so it *is* `UpdateRentPersonalRequest::rules()`; the test compares
one method's output with itself. It only trips if someone later adds a divergent
override — it pins zero rule values. The code-reviewer reached the same
conclusion independently (`2026-10-10-code-reviewer-applied-cuts.md:60-64`).

---

## Q2 — Missing edge cases (with the input that would catch each)

### `ListingNormalizerTest`
- **`host === null`** (`ListingNormalizer.php:61-68`): every fixture sets `setRelation('user', …)` (`:66,95,199`). Input: a listing with `user` unset and assert `host === null`. NC3 proves this branch is dead to the suite.
- **`primary_photo_url === null`** (`ListingNormalizer.php:60`): personal/business fixtures *have* `primaryPhoto = null` (`:94,198`) but the value is never asserted. Input: `assertNull($result['primary_photo_url'])`. NC4 proves it.
- **`profile_picture === null`** (`ListingNormalizer.php:65-67`): the host always has `'avatars/ada.jpg'` (`:35`). Input: a host with `profile_picture => null`, assert `profile_picture_url === null`.
- **`total_ratings` null fallback** (`ListingNormalizer.php:78`): only the string `'12'` is tested (`:102`). Input: `total_ratings = null`, assert `0`.
- **`avg_listing_rating === null`** (`ListingNormalizer.php:72-74`): only `4.26` is tested; the sibling `avg_host_rating` *is* tested null (`:101,162`). Input: null listing rating.
- **Rounding boundary**: only `4.26→4.3` is tested (`:161`). Input: `4.25` (half-way), `3.0`, `4.94`.
- **Business key order** — see finding #7.
- **Empty `photos` / null `amenities` relation**: personal/business set empty collections but never assert `$result['photos']` or the null-relation path of `amenitiesKeyed` (`ListingNormalizer.php:96`).

### `RentRequestRulesTest`
- **Base rule values** (finding #2): nothing pins `price.max`, `area.max`, `bathrooms` + `WholeOrHalf`, `video_url` + `YouTubeUrl`, `latitude/longitude` bounds, or `amenities.*` boolean. Input: assert the exact `rules()` arrays for the two base classes, or a `Validator` run with `price` above the pinned bound.
- **The two documented differences are only compared as arrays, never run.** No `Validator::make([... 'bedrooms' => 1.5])` check that business passes and personal fails. Input: a behavioral test (the pattern already exists at `ExampleTest.php:109-121`).
- **Messages**: `test_business_store_drops_only_the_personal_coordinate_messages` (`:48-56`) `unset()`s keys that may not exist; if the base drops `latitude.between` the `unset` is a silent no-op and the test stays green. Input: assert the base `messages()` contains those keys before the unset.

### `verify-page-wiring.mjs`
- **Binding, not mention** (finding #3): the check is `src.includes(token)` (`:33`). Input: assert the literal prop binding `fetchFn={getPersonalRentals}` and `<ListingPage`, not the bare identifier.
- **Wrong filter axis**: no token covers the `filters` constant, so `filters={SALE_FILTERS}` on the duration page passes (NC6). Input: assert `filters={DURATION_FILTERS}` per wrapper.
- **Reversed crossed-file guard**: the guarded pair is only host-bookings ↔ dashboard-rent-business (`:42-47`). A SalePage ↔ RentPersonalPage crossing is caught only because the service token is missing — the guard is not the mechanism.

### Endpoint layer (the big one)
- No test issues `GET/POST/PUT/DELETE` to `/api/sales`, `/api/rent-personal`,
  `/api/rent-business`, `/api/my-sales`, `/api/my-rent-*`,
  `/api/all-my-properties`, `/api/my-properties-stats`, `/api/my-bookings`,
  `/api/host-bookings` — grep of `backend/tests` for those paths: **no matches**.
- The only listing-endpoint hits are redaction checks in `SetPasswordTest.php:244`
  (`/users/{id}/listings`), `:308`, `:326`, `:329` (`/users/{id}/profile`). They
  prove no PII leak; they assert nothing about shape, filter, pagination, or
  authorization.
- No test references any `create`/`update`/`delete` policy method (grep for the
  permission strings and policy classes in `backend/tests` → only
  `ImpersonationAuthorizationTest.php:67-68`, unrelated).

---

## Q3 — Risk of the untested endpoint refactor, and the minimum to de-risk

**Risk: high, concentrated in authorization.** The refactor's *mechanical* parts
are low-risk and were diff-verified by the code-reviewer (trait bodies match the
removed copies line-for-line). What is not verified is anything that requires a
request to flow through routing + middleware + the policy gate:

- **Authorization/IDOR (highest).** Three policies have `create/update/delete`
  methods invoked at 9 sites and not one is exercised by a request. The policies
  *read* correctly, but the suite cannot tell a correct ownership check from a
  deleted one. This is the classic missing-IDOR case: an anonymous request is
  covered by `auth:api`, but a *signed-in non-owner* is never tested.
- **`FiltersListings` runtime contract**: filter column, `%search%`, the
  `1–50` per-page clamp, the `1–100` limit clamp, and `latest('id')` are now
  shared by three controllers and untested at any level.
- **`SavesAmenities`**: the whitelist claim in `config/property_amenities.php:10-12`
  ("ignores anything else the client sends") is unverified; a non-whitelisted
  slug or a `_description` round-trip has no test.
- **Normalizer wiring**: the unit test pins the function, not the callers. Swapping
  the `true`/`false` ratings flag, or the `'rent-personal'`/`'rent-business'`
  argument, inside `AllMyPropertiesController.php:32-34` /
  `UserProfileController.php:193-195` would be invisible.

### Minimum endpoint tests (in priority order)

1. **Authorization matrix** (one test class, parameterized over the three types).
   For each of `Sale`, `RentPersonal`, `RentBusiness`:
   - non-owner `PUT /api/…/{id}` → **403**; owner → 202
   - non-owner `DELETE /api/…/{id}` → **403**; owner → 204
   - `POST` as a user lacking `…create` → **403**
   - unauthenticated `POST/PUT/DELETE` → **401**
   *This alone closes finding #1 and is the bulk of the residual risk.*
2. **`FiltersListings` contract** through `GET /api/sales` and `GET /api/rent-personal`:
   type/duration filter returns only matching rows; `?search=` matches name *and*
   location; `?limit=0`→1, `?limit=101`→100; `?per_page=0`→1, `?per_page=51`→50;
   default page size (12 public, 10 my-*); rows ordered `id` desc.
3. **Owner-scoping**: `GET /api/my-sales`, `/api/my-rent-personal`,
   `/api/my-rent-business` return only the caller's rows and 401 anonymously.
4. **Normalizer wiring**: `GET /api/all-my-properties` with one of each type —
   personal entries have **no** `avg_listing_rating` key, sale entries have
   `floors`/`apartments`, rent entries have `roommates`/`amenities`; `meta`
   pagination correct. `GET /api/users/{id}/listings` — personal entries **do**
   carry rating keys; `?type=` whitelist falls back to `all`; `?per_page=200`→50.
5. **`SavesAmenities`**: `POST` a rental with a whitelisted slug and a
   non-whitelisted slug; assert the first persists and the second is ignored;
   assert `<slug>_description` round-trips.
6. **Regression guard for finding #4**: `GET /api/all-my-properties?per_page=0`
   → 200 (currently 500).

---

## Detail

### 1. No endpoint authorization test (High)
The routes are wired (`routes/api.php:153-178`) and each mutating action calls
`Gate::authorize` (`SaleController.php:58,97,112` etc.). A grep of `backend/tests`
for `/api/sales|/api/rent-personal|/api/rent-business|/api/my-…` returns no
matches, and no test references the policy classes or permission strings. A
regression that removed `Gate::authorize('update', $sale)` or weakened
`SalePolicy::update` (`SalePolicy.php:21-35`, `$user->id === $sale->user_id`)
would ship with the suite fully green. **Catching input:** a non-owner
`PUT /api/sales/{id}` expecting 403.
*Not introduced by the refactor* — but the refactor is exactly where a re-typed
authorization call could slip, and it is the highest-value missing coverage.

### 2. `RentRequestRulesTest` cannot see base-class drift (High)
The docblock (`:11-16`) says an accidental change to the base "cannot silently
alter business-rental validation". NC1/NC2 changed `price.max` from
`99999999.99` to `5` in *both* `StoreRentPersonalRequest.php:34` and
`UpdateRentPersonalRequest.php:34`; all 3 tests stayed green because both sides
of every comparison moved together. The test pins the personal↔business
*relationship* and the four bedrooms/roommates rules, not the shared behaviour.
**Catching input:** an assertion of the exact `rules()` arrays for the base
classes (or a `Validator` run with a price over the pinned bound).

### 3. Wiring check is a substring search (Medium)
`verify-page-wiring.mjs:33` is `if (!src.includes(token))`. NC5 deleted
`fetchFn={getPersonalRentals}` from `RentPersonalPage.jsx` but left the import;
the script printed `OK — 8 page wrappers wired correctly` (exit 0) — a page that
fetches nothing now passes the "wiring" gate. NC6 changed `filters` to
`SALE_FILTERS` on the duration page: also `OK`. The full swap (NC7) is caught, so
the check is not useless — it just tests imports/strings, not wiring.
**Catching input:** assert `fetchFn={getPersonalRentals}` and
`filters={DURATION_FILTERS}` as literal bindings.

### 4. `?per_page=0` → HTTP 500 (Medium)
`AllMyPropertiesController.php:39` reads `per_page` with no clamp (contrast
`UserProfileController.php:121`, which does `max(1, min($perPage, 50))`), then
`:50` computes `ceil($total / $perPage)`. NC8 (throwaway test in the copy) got
**STATUS=500, `DivisionByZeroError` at `AllMyPropertiesController.php:50`**.
*Pre-existing* — the refactor diff did not touch this block — but it is in a
refactored controller with zero tests and is exactly the kind of boundary the
missing tests would pin. **Catching input:** `GET /api/all-my-properties?per_page=0`
expecting 200 with `per_page >= 1`.

### 5. Normalizer null/empty branches unpinned (Medium)
NC3 changed the `host` else-branch from `null` to `false`; NC4 changed the null
`primary_photo_url` to a fallback string. Both left all 4 tests green. Same for
`profile_picture` null, `total_ratings` null, and `avg_listing_rating` null (Q2
list). The value that *is* asserted (NC-A, `floors`) fails correctly, so the test
is honest about its coverage — it simply does not cover these branches.

### 6. Near-tautological update test (Low)
`RentRequestRulesTest.php:19-30`. As above (Q1). It is a tripwire for a future
`UpdateRentBusinessRequest` override and nothing more.

### 7. Business key order not asserted (Low)
The class docblock (`:14-18`) claims "key order + values for sale/rent-personal/
rent-business". `test_sale_shape_key_order_and_values` and
`test_personal_rental_shape_with_ratings` assert `array_keys`; the business test
(`:175-209`) does not. Mitigated by the shared code path — order is identical for
all types — so this is a documentation/consistency gap, not a hole in behaviour.

### 8. Pass-through values unasserted (Low)
`test_sale_shape_key_order_and_values` sets `name`, `location`, `address`,
`latitude`, `longitude`, `price`, `area`, `bedrooms`, `bathrooms`, `video_url`
but asserts only `floors`, `apartments`, `roommates`, `amenities`, `photos`,
`primary_photo_url`, `host`, `created_at`. A copy-paste swap in
`ListingNormalizer.php:38-53` (e.g. `'name' => $listing->location`) survives.

### 9. Wiring check is not automated (Low)
`frontend/react/package.json:6-12` defines `verify`, but there is no
`.github/workflows`, no `.gitlab-ci`, no `Makefile` target, and `.git/hooks`
contains no active hooks; the frontend has no `test` script and no test files.
The check therefore only runs when a human types `npm run verify` — it cannot
prevent the incident it was written for.

---

## Negative controls (evidence)

All mutations were applied to an isolated copy at
`/tmp/opencode/qa-nc-1791660844` (repo untouched). Each run was
`php artisan test --filter=…` in the copy's `backend/`, or
`node scripts/verify-page-wiring.mjs` in the copy's `react/`.

| # | Mutation | Command | Result | Reading |
|---|----------|---------|--------|---------|
| Baseline | none | `php artisan test` (repo) | 176 passed / 643 assertions | matches the brief |
| NC-A | `ListingNormalizer` `'floors' => null` | `--filter=ListingNormalizerTest` | **FAIL** @ `ListingNormalizerTest.php:107` (`null is identical to 2`) | asserted value can fail |
| NC-B | `StoreRentBusinessRequest` bedrooms `numeric`→`integer` | `--filter=RentRequestRulesTest` | **FAIL** @ `RentRequestRulesTest.php:32` | business-difference can fail |
| NC1+2 | base `price.max` `99999999.99`→`5` (Store + Update) | `--filter=RentRequestRulesTest` | **PASS** 3/9 | base drift invisible → finding #2 |
| NC3 | `ListingNormalizer` host else `null`→`false` | `--filter=ListingNormalizerTest` | **PASS** 4/33 | host-null unverified → #5 |
| NC4 | `primary_photo_url` `?->url` → `?->url ?? '/storage/none.png'` | `--filter=ListingNormalizerTest` | **PASS** 4/33 | null url unverified → #5 |
| NC5 | delete `fetchFn={getPersonalRentals}` (keep import) | `node scripts/verify-page-wiring.mjs` | **OK, exit 0** | binding not checked → #3 |
| NC6 | `filters={DURATION_FILTERS}`→`{SALE_FILTERS}` | `node scripts/verify-page-wiring.mjs` | **OK, exit 0** | axis not checked → #3 |
| NC7 | import+prop both → `getBusinessRentals` (full swap) | `node scripts/verify-page-wiring.mjs` | **FAIL, exit 1** `missing getPersonalRentals` | full swap is caught |
| NC8 | `GET /api/all-my-properties?per_page=0` (throwaway test) | `--filter=NcDivZeroTest` | **500** `DivisionByZeroError` @ `AllMyPropertiesController.php:50` | real bug → #4 |

---

## Checked, found nothing (verified safe)

- **Deleted policy `view`/`viewAny` methods have no callers.**
  `grep -rn "viewAny|'view'|\"view\"" app routes` (excluding `viewContact`) →
  `NONE FOUND`; the only `Gate::authorize` verbs are `create`/`update`/`delete`.
  The deletion is safe.
- **`FiltersListings` constants match the removed copies** — per-page defaults
  (12 public / 10 my-*), `latest('id')`, and both clamp ranges were diff-compared
  by the code-reviewer (`2026-10-10-code-reviewer-applied-cuts.md:72`); I found no
  discrepancy reading them.
- **The six removed `SaleRequest` message keys** are dead (no matching rule) —
  independently verified by the code-reviewer (`…:47-58`).
- **Backend baseline** `176 tests / 643 assertions` reproduces the audit's claim
  (`COVERAGE.md:122,166`).

## Honest coverage statement

Genuinely **unverified** after this review: authorization for every listing
mutation; `FiltersListings` runtime behaviour; `SavesAmenities` persistence and
whitelist; which normalizer arguments each controller passes; browser rendering
(out of QA scope). Line coverage is not evidence of any of these paths, and the
`176 passing` figure should not be read as endpoint correctness — the endpoint
access control has never been asked to fail.
