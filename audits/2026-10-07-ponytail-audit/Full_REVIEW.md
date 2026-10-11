# Ponytail Audit — Ard W Aqar

**Date:** 2026-10-07
**Scope:** Whole-repo over-engineering / complexity audit. `backend/` (Laravel) and `frontend/react/` (React + Vite). `vendor/`, `node_modules/`, `dist/` excluded.
**Agents:** `senior-dev` (backend), `frontend-engineer` (frontend) — both read-only scans.
**Method:** each specialist proposed cuts; the assistant then re-verified every counted finding with a grep, diff, or `difflib` ratio.

> **Status 2026-10-07:** findings **#1–#12 and #14–#21 are APPLIED** — the frontend
> consolidation (−701 lines, build + lint + wiring check green) and the backend
> deletions + consolidation (`ListingNormalizer`, FormRequest merge, controller
> traits; 176 tests green). **#13 is deliberately skipped** — see [`COVERAGE.md`](COVERAGE.md) §7.
> Details and evidence: [`COVERAGE.md`](COVERAGE.md).

> **Out of scope by design:** correctness bugs, security holes, performance. This audit reports complexity only. Those areas are covered by `audits/2026-09-27-full-review/`.

---

## Executive Summary

The codebase is not badly structured — it is *duplicated*. The recurring pattern is the same file written twice (or six times) with an identifier or a noun changed, plus a layer of exports, models and seeders that nothing calls. Almost every cut below is a deletion or a parameterisation; none is an architecture change.

| Area | Findings | Est. lines cut | Deps | Assets |
|------|----------|---------------|------|--------|
| Backend (`backend/`) | 10 | ~674 | 0 | 0 |
| Frontend (`frontend/react/`) | 11 | ~1040 | -3 | -14 MB |
| **Total** | **21** | **~1700** | **-3** | **-14 MB** |

```
net: -~1700 lines, -3 deps, -14 MB assets possible.
```

---

## Ranked Findings (both areas, biggest cut first)

| # | Area | Tag | What to cut | Location | Est. |
|---|------|-----|-------------|----------|------|
| 1 | front | `shrink` | 6 listing pages → 2 parameterised components (rent pairs are 0.92 identical) | `pages/{RentPersonal,RentBusiness,Sale,…}Page.jsx` | ~500 |
| 2 | front | `shrink` | Bookings renter/host views are 73% identical | `DashboardBookingsPage.jsx`, `DashboardHostBookingsPage.jsx` | ~420 |
| 3 | back | `shrink` | Listing-shape normalisation hand-rolled twice | `UserProfileController.php:191` / `AllMyPropertiesController.php` | ~250 |
| 4 | back | `shrink` | 4 rent `FormRequest`s; `Update` pair byte-identical but for the class name | `app/Http/Requests/UpdateRent*Request.php:10` | 113 |
| 5 | back | `shrink` | filter/search/paginate repeated 6×, `saveAmenities()` 2× | `SaleController.php:33`, `Rent*Controller.php:33/155/31/149` | ~110 |
| 6 | front | `delete` | 10 dead service exports, 84 lines | `services/{rent,sale,auth,propertyFavourite,rating}Service.js` | 84 |
| 7 | back | `delete` | Policy `viewAny()` / `view()` — zero callers | `app/Policies/*.php` | 81 |
| 8 | front | `shrink` | `formatDate`/`formatMoney`/`getStatusBadgeClass` rewritten 3–4× | `DashboardBookingsPage.jsx:115`, `DashboardHostBookingsPage.jsx:110`, +2 | ~60 |
| 9 | back | `delete` | `SalePermissionSeeder` — superseded by `RolePermissionSeeder` | `database/seeders/SalePermissionSeeder.php:9` | 55 |
| 10 | front | `delete` | `utils/permissions.js` — "NOT YET WIRED UP" | `src/utils/permissions.js:2` | 28 |
| 11 | back | `delete` | `UserResource::publicIdentifiers()` — zero callers | `UserResource.php:41` | 28 |
| 12 | back | `delete` | `tests/Unit/ExampleTest.php` — `assertTrue(true)` | `tests/Unit/ExampleTest.php:15` | 16 |
| 13 | front | `delete` | `DashboardManagePage.jsx` — 14-line wrapper | `src/pages/DashboardManagePage.jsx:4` | 14 |
| 14 | back | `delete` | `User::ratingsWritten()` — zero callers | `User.php:148` | 10 |
| 15 | back | `delete` | `inspire` Artisan scaffold | `routes/console.php:6` | 8 |
| 16 | front | `yagni` | 4 module-internal consts needlessly exported | `leafletIcons.js:7`, `config/amenities.js:12,27`, `imageValidation.js:198` | 4 |
| 17 | back | `shrink` | Amenities config comment names the wrong mechanism | `config/property_amenities.php:9` | 3 |
| 18 | front | `delete` | dead prop `resourceLabel` | `ResourceWorkspace.jsx:345` | 1 |
| 19 | front | `native` | `lucide-react` never imported | `package.json:16` | -1 dep |
| 20 | front | `delete` | `@types/react`, `@types/react-dom` (0 first-party TS files) | `package.json:25,26` | -2 deps |
| 21 | front | `delete` | 6 unreferenced JPGs (0 refs incl. `dist/`) | `src/assets/media/property-1..6.jpg` | -14 MB |

Tag legend — `delete:` dead code, replacement is nothing · `shrink:` same logic, fewer lines · `yagni:` one-implementation abstraction · `native:` the platform already does it · `stdlib:` stdlib already does it.

---

## Verification — what is proven and what is not

**Proven (re-checked by the assistant):**
line counts (`wc -l`), the byte-identical `UpdateRent*Request` diff, the byte-identical search block across controllers, `saveAmenities()` differing by one doc word, the zero-caller greps for all 10 dead exports and all dead backend members, the 0.732 / 0.922 / 0.913 similarity ratios, the zero references to `lucide-react`, `property-*.jpg` and `@types/*`, and the absence of first-party `.ts`/`.tsx` files.

**Reported by a specialist, NOT verified — do not treat as settled:**
- Hand-rolled email verification → Laravel `MustVerifyEmail` (~150 lines, backend). Plausible, but it **changes the emailed-link URL contract**, so the web client must ship in step. Not a free cut.
- 3 hand-rolled pagination-meta blocks → `LengthAwarePaginator` (~35 lines, backend).
- 6 validation message keys with no matching rule (~6 lines, backend).

These are excluded from the `net:` figure above.

**Rejected:**
- Replacing `ImageProcessingService::extensionForMimeType()` with `Symfony\Mime\MimeTypes` — the hand-rolled `match` is a deliberate five-type allow-list; the Symfony helper returns *every* extension a MIME maps to, widening accepted uploads at a trust boundary. Security outranks the line saving.

**Deliberately not cut:**
- `frontend/ionic-react/` (12.3k lines, duplicates the web service layer 1:1) — a planned Capacitor app per `PLAN.md`, with `android/` present. A platform requirement, not speculative generality.

---

## Suggested order of attack

1. **Deletions first (safe, zero behaviour change):** #6, #7, #9, #10, #11, #12, #13, #14, #15, #18, #19, #20, #21. These need no review and can land independently.
2. **Then the two big parameterisations:** #1 and #2 (~920 lines, all frontend). Pure refactors — no behaviour change — but they touch the most-used pages, so they want a visual regression pass.
3. **Last, the backend consolidation:** #3 and #5 share a shape (a `normalizeListing()` helper and a shared controller trait). Do them together; they overlap the same controllers.

No change here alters an API contract, a database schema, or an auth decision.
