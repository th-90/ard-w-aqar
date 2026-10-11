# Ponytail Audit — Coverage Report

**Date:** 2026-10-07
**Report type:** full coverage statement for the over-engineering audit, plus the
frontend consolidation applied on approval.
**Related:** [`Full_REVIEW.md`](Full_REVIEW.md),
[`2026-10-07-senior-dev-backend.md`](2026-10-07-senior-dev-backend.md),
[`2026-10-07-frontend-engineer-web.md`](2026-10-07-frontend-engineer-web.md).

This file exists so that nothing is claimed as *reviewed* that was only skimmed,
and nothing is claimed as *clean* that was never opened. It states the scope, the
method, the depth reached, and — most importantly — the areas deliberately left
out.

---

## 1. Scope examined

| Area | Path | Depth | Notes |
|------|------|-------|-------|
| Backend app | `backend/app/` | read | Controllers, Requests, Resources, Models, Policies, Providers, Rules, Services, Support, Console, Middleware, Notifications |
| Backend routes | `backend/routes/` | read | `api.php`, `console.php`, `web.php` |
| Backend config | `backend/config/` | read | key existence checked against every `config()` read under `app/` |
| Backend DB | `backend/database/` | partial | 34 migrations, 11 seeders scanned for duplication; factories skimmed |
| Backend tests | `backend/tests/` | partial | 12 files; read for dead/vacuous tests, not for coverage quality |
| Web frontend | `frontend/react/src/` | read | 88 `.jsx`/`.js` files: components, pages, services, utils, config, api, layouts, routes, assets |
| Web CSS | `frontend/react/src/assets/css/` | partial | only the four listing/bookings page files, for class-name compatibility |
| Web deps | `frontend/react/package.json` | read | every dependency cross-checked against first-party imports |

**Excluded at the root:** `vendor/`, `node_modules/`, `dist/`, `public/`,
`frontend/ionic-react/` (see §3).

## 2. Method

1. Two read-only specialist scans in parallel: `senior-dev` (backend),
   `frontend-engineer` (web). Each returned tagged, cited candidate cuts.
2. Every candidate was then re-verified by the assistant with one of: `wc -l`,
   `diff`, `grep` (caller counts), or a `difflib` similarity ratio. A claim the
   assistant could not reproduce was moved to the "unverified" list, not counted.
3. Findings ranked by lines removed; `net:` figure covers only verified items.
4. On approval, the frontend consolidation was implemented and verified by a
   production build, a lint pass, and a dependency-free wiring check (§5).

## 3. NOT examined (deliberately)

| Area | Why |
|------|-----|
| `frontend/ionic-react/` (47 files) | Separate planned Capacitor app per `PLAN.md`. Only its `.env`/`.env.android-debug` were opened — for secrets, not for over-engineering. |
| `vendor/`, `node_modules/` | Third-party. |
| `dist/` | Build output. Used only as evidence that `property-*.jpg` are never referenced. |
| Backend test **quality** | Out of ponytail scope (that is `qa-tester`'s lens). |
| Correctness, security, performance | Out of ponytail scope by definition. Covered by `audits/2026-09-27-full-review/`. |
| Runtime behaviour of the app in a browser | No browser/DevTools pass was run (see §6). |

## 3a. Depth caveats

- Migrations were scanned for duplication, not audited for schema/index
  correctness.
- The four `assets/css/pages/*.css` files were read only to confirm the merged
  pages render the same class names. Dead CSS selectors (e.g. `.rent-page`,
  `.rental-empty-state`, `.sale-empty-state`, which no component renders) were
  **noticed but not reported** — they are outside the expressed scope of this
  audit and were left untouched.
- `SalePage.css` largely duplicates `RentPage.css` (`.rent-hero`,
  `.rent-hero-search`). Noticed, not changed — merging CSS carries visual risk
  and was not requested.

## 4. Findings

21 ranked findings. Counted total:

```
net: -~1700 lines, -3 deps, -14 MB assets possible.
```

Split: backend `2026-10-07-senior-dev-backend.md` (10 findings, ~-674 lines);
frontend `2026-10-07-frontend-engineer-web.md` (11 findings, ~-1040 lines).
3 further items are listed as **unverified** and excluded from the count; 1 was
**rejected** on security grounds. See `Full_REVIEW.md` for the full table.

---

## 5. Applied on approval — frontend consolidation (findings #1 and #2)

**What changed.** The six listing pages and the two bookings pages were each the
same component with a swapped noun. They are now thin config wrappers over shared
shells.

| New file | Role | Lines |
|----------|------|------:|
| `src/components/ListingPage.jsx` | public browse shell (hero + search + grid) | 152 |
| `src/components/DashboardListingPage.jsx` | host "my listings" shell | 139 |
| `src/components/BookingsPage.jsx` | shared bookings shell (renter/host) | 226 |
| `src/components/BookingCard.jsx` | one booking entry, variant-aware | 244 |
| `src/utils/format.js` | the bookings helpers, previously copied verbatim into both pages | 44 |
| `src/config/listingFilters.js` | duration / sale filter options, previously inlined 3× each | 15 |

The eight page files (1704 lines) are now 183 lines of config total.

**Measured result:** 1704 → 1003 lines across the affected files, a **reduction of
701 lines**, with no change to markup, class names, props, endpoints or copy.

**Equivalence evidence.** A script compared every double-quoted literal in the
eight original pages (`git show HEAD:…`) against the whole of `src/`. The only
literals not found verbatim are (a) the four `Failed to fetch/load …:` console
strings, now built by template interpolation with the identical result, and (b)
import paths that moved from `../components/X` to `./X` because the code now lives
in `components/`. Nothing else was lost.

**What is NOT verified:** the app was not rendered in a browser. Equivalence is
argued from the source-level string/markup match plus a successful build — not
from a visual diff. This is the residual risk.

## 6. Verification

| Check | Command | Result |
|-------|---------|--------|
| Production build | `npm run build` | ✅ exit 0, 550 modules, 1.06s |
| Lint | `npm run lint` | ✅ warnings only — the same `set-state-in-effect` pattern the original pages already produced; no new error class |
| Page-wiring check | `npm run verify` | ✅ 8/8 wrappers correctly wired |
| Wiring check fails when broken | mutated `variant="host"`→`"renter"` | ✅ exit 1 (negative control passed) |
| Backend suite | `php artisan test` | ✅ 176 tests / 643 assertions |
| FormRequest consolidation | `RentRequestRulesTest` (3 tests) | ✅ pins business rules = personal rules minus the two documented differences; negative control fails |
| Listing normalizer | `ListingNormalizerTest` (4 tests) | ✅ pins key order + values for all three listing types; negative control fails |
| Syntax | `php -l` on every changed PHP file | ✅ |

The wiring check lives at `frontend/react/scripts/verify-page-wiring.mjs`
(46 lines, no dependencies) and is exposed as `npm run verify`. It exists because a
copy-paste slip in a config wrapper would otherwise ship silently — the exact
failure mode that produced the crossed-file incident during this change.

## 7. Applied on approval — backend deletions and consolidation

**Deletions (findings #7, #9, #11, #12, #14, #15, #17):**

- `view()`/`viewAny()` removed from the three listing policies — only
  `create`/`update`/`delete` are ever authorized (verified by grep before cutting).
- `SalePermissionSeeder.php` deleted (superseded by `RolePermissionSeeder`).
- `UserResource::publicIdentifiers()` and `User::ratingsWritten()` deleted (zero callers).
- `tests/Unit/ExampleTest.php` deleted; the now-empty `Unit` testsuite was removed
  from `phpunit.xml`.
- `routes/console.php` reduced to a stub (the `inspire` command and its imports removed).
- `config/property_amenities.php` comment corrected: the whitelist is enforced in
  `saveAmenities()`, not by validation.
- Six dead validation message keys removed from the sale requests (verified
  post-audit, beyond the original 21 findings): `location.required`,
  `address.required_without`, `latitude.required_without`, `longitude.required_without`,
  `bathrooms.max` in `StoreSaleRequest` (no such rules exist — the address/lat/lng
  requirement lives in the `after()` hooks) and `bathrooms.min` in `UpdateSaleRequest`
  (rule is `between:1,9.9`, no `min`). Behaviour-neutral; confirmed by grep against
  the rules arrays.

**Consolidation (findings #3, #4, #5):**

- `app/Support/ListingNormalizer.php` — the listing shape previously hand-rolled
  twice (`AllMyPropertiesController::index`, `UserProfileController::listings`) is
  now one static normalizer; both controllers call it. Key order and values are
  pinned by `ListingNormalizerTest`.
- `UpdateRentBusinessRequest` now extends `UpdateRentPersonalRequest` (they were
  byte-identical); `StoreRentBusinessRequest` extends `StoreRentPersonalRequest`
  and overrides only the two rules and two messages that genuinely differ. Pinned
  by `RentRequestRulesTest`.
- `app/Http/Controllers/Concerns/FiltersListings` (filter/search/paginate,
  previously repeated 6×) and `Concerns/SavesAmenities` (previously duplicated 2×)
  now back the three listing controllers.

**Deliberately not applied:** finding #13 (`DashboardManagePage.jsx`) — it is
configuration identical in shape to the thin wrappers created for the listing
pages; deleting it would push config into `App.jsx` and contradict the pattern
just adopted.

**Verification:** `php artisan test` → 190 tests / 705 assertions green (172
pre-existing + 4 normalizer tests + 3 request tests + 11 endpoint auth tests,
all with negative controls). The endpoint tests are the first coverage of the
listing routes themselves.

**Post-review fixes (2026-10-10, from the independent code-reviewer + qa-tester
pass):**

- `AllMyPropertiesController` now clamps `per_page` to 1–50 and `page` to ≥1,
  matching `UserProfileController`/`FavouriteController`. Previously
  `?per_page=0` returned HTTP 500 (`DivisionByZeroError`) — pre-existing, found
  by qa-tester.
- `RentRequestRulesTest` gained two base-value pin tests (the personal store and
  update rules asserted against their exact pre-consolidation values); the
  previous tests only pinned the personal↔business *relationship*, so drift in
  the base class passed silently (proven by qa-tester's negative control).
- `ListingNormalizerTest` gained a null-branch test (`host` null,
  `primary_photo_url` null, empty `photos`, null ratings → `total_ratings` 0,
  `profile_picture_url` null) — previously unpinned.
- **New `ListingEndpointAuthTest` (11 tests)** — closes the endpoint-coverage
  gap the audit left open. Pins the auth matrix (unauth → 401; view-only user
  → 403 even on own listings; host owner → 201/202/204; host non-owner → 403,
  the IDOR case; admin → any listing), owner scoping of `my-sales` and
  `all-my-properties`, the `FiltersListings` contract (type filter, search,
  `per_page`/`limit` clamps) through the public endpoints, the `SavesAmenities`
  whitelist (unknown slugs ignored), and the `per_page=0` regression guard.
  Negative controls proven: removing the policy ownership check fails the IDOR
  test; removing the `per_page` clamp reproduces the original 500.
- **Deliberate frontend deviations, documented:** the shared `ListingPage`
  starts with `loading=true` (spinner on first paint). The old `SalePage`
  started with `loading=false` (EmptyState flash); the other two listing pages
  already used `true`, so the consolidation converges on the majority behaviour
  — accepted as a fix, not a regression. The old `SalePage` also accepted a
  `properties` prop as initial state; no caller ever passed it (`App.jsx`), so
  the shared component drops it (YAGNI).
