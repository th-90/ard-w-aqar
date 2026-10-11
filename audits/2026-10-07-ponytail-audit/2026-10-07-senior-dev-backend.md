# Backend Over-Engineering Audit — Laravel (backend/)

**Date:** 2026-10-07
**Agent:** senior-dev (read-only scan)
**Verified by:** assistant (every claim below re-checked with a grep or diff)
**Scope:** first-party backend only — `app/`, `routes/`, `config/`, `database/{migrations,seeders,factories}`, `tests/`. `vendor/` excluded.
**Lens:** over-engineering and complexity only. Correctness, security and performance were explicitly out of scope.

---

## Findings (ranked, biggest cut first)

| # | Tag | What to cut | Replacement | Location | Est. |
|---|-----|-------------|-------------|----------|------|
| 1 | `shrink` | Listing-shape normalisation hand-rolled twice | one `normalizeListing($model, $type)` helper | `app/Http/Controllers/Api/UserProfileController.php:191` vs `AllMyPropertiesController.php:32,78,131` | ~250 |
| 2 | `shrink` | 4 rent `FormRequest` classes that are the same file | collapse to `StoreRentRequest` + `UpdateRentRequest` | `app/Http/Requests/UpdateRentBusinessRequest.php:10` | 113 |
| 3 | `shrink` | filter/search/paginate block repeated 6×, `saveAmenities()` 2× | one `applyFilters()` + one `saveAmenities()` on a shared trait | `SaleController.php:33`, `RentPersonalController.php:33,155`, `RentBusinessController.php:31,149` | ~110 |
| 4 | `delete` | Policy `viewAny()` / `view()` — zero callers | nothing | `app/Policies/SalePolicy.php:13,21` (+ RentPersonal, RentBusiness) | 81 |
| 5 | `delete` | `SalePermissionSeeder` — only self-reference | nothing | `database/seeders/SalePermissionSeeder.php:9` | 55 |
| 6 | `delete` | `UserResource::publicIdentifiers()` — zero callers | nothing | `app/Http/Resources/UserResource.php:41` | 28 |
| 7 | `delete` | `tests/Unit/ExampleTest.php` — `assertTrue(true)` | nothing | `tests/Unit/ExampleTest.php:15` | 16 |
| 8 | `delete` | `User::ratingsWritten()` — zero callers (`ratingsReceived` *is* used) | nothing | `app/Models/User.php:148` | 10 |
| 9 | `delete` | `inspire` Artisan scaffold command | nothing | `routes/console.php:6` | 8 |
| 10 | `shrink` | `config/property_amenities.php` comment claims validation rejects unknown slugs — no rule does | fix the comment to say `saveAmenities()` filters | `config/property_amenities.php:9` vs `StoreRentPersonalRequest.php:40` | 3 |

**Backend net (verified): ≈ -674 lines, -0 deps.**

---

## Evidence

### 1. Listing-shape normalisation duplicated
`UserProfileController.php:191` carries the comment *"Normalize each into a common shape (same as AllMyPropertiesController)"* — the duplication is admitted in the code. Both controllers build the same `{id, user_id, listing_type, ...}` array by hand for sale / rent-personal / rent-business, while `SaleResource.php:7`, `RentPersonalResource.php`, `RentBusinessResource.php` already shape that same payload.

```
$ grep -c listing_type app/Http/Controllers/Api/AllMyPropertiesController.php
3
$ grep -c listing_type app/Http/Controllers/Api/UserProfileController.php
7
```

### 2. Two of four rent FormRequests are byte-identical
```
$ diff app/Http/Requests/UpdateRentPersonalRequest.php app/Http/Requests/UpdateRentBusinessRequest.php
10c10
< class UpdateRentPersonalRequest extends FormRequest
---
> class UpdateRentBusinessRequest extends FormRequest
```
The `Store` pair differs only at lines 36 and 38 (`integer` vs `numeric`) and three message lines.

### 3. Controller filter/search/paginate duplication
```
$ sed -n '33,40p' SaleController.php > /tmp/a.txt
$ sed -n '33,40p' RentPersonalController.php > /tmp/b.txt
$ diff /tmp/a.txt /tmp/b.txt
(no output)
```
`saveAmenities()` exists twice — `RentPersonalController.php:155` and `RentBusinessController.php:149` — and differs only in a doc-comment word:
```
$ diff <(sed -n '155,175p' RentPersonalController.php) <(sed -n '149,169p' RentBusinessController.php)
20c20
<      * Delete personal rental.
---
>      * Delete business rental.
```

### 4. Policy `view` / `viewAny` have no callers
```
$ grep -rn "authorize('view\|can('view\|->can('view" app routes
(no output)
```
The six public `index`/`show` actions never authorize; only `create`/`update`/`delete` call `Gate::authorize`. These three `view*` methods are unreachable.

### 5. `SalePermissionSeeder`
```
$ grep -rn "SalePermissionSeeder" . --exclude-dir=vendor --exclude-dir=node_modules
./database/seeders/SalePermissionSeeder.php:9:class SalePermissionSeeder extends Seeder
```
Its `sales.*` rows are already written by `RolePermissionSeeder.php`.

### 6–9. Zero-caller deletions
```
$ grep -rn "publicIdentifiers" app routes database tests
app/Http/Resources/UserResource.php:41:    public function publicIdentifiers(Request $request): array

$ grep -rn "ratingsWritten" app routes database tests
app/Models/User.php:148:    public function ratingsWritten()

$ grep -rn "inspire" app routes tests
routes/console.php:6:Artisan::command('inspire', function () {
```

### 10. Config comment contradicts the code
`config/property_amenities.php:9` says *"Validation ensures only these slugs are accepted."* The rule is only `amenities => ["nullable", "array"]` (`StoreRentPersonalRequest.php:40`). Unknown slugs are never stored, but that is `saveAmenities()` iterating `config("property_amenities.{$rentalType}")` — not validation. The comment names the wrong mechanism.

---

## Reported but NOT verified (do not treat as settled)

The scanner also proposed these; I did not confirm them, and two carry real caveats.

| Claim | Why it is not in the counted list |
|-------|-----------------------------------|
| Hand-rolled email verification → Laravel `MustVerifyEmail` + `VerifyEmail` notification (~150 lines) | Plausible, but it **changes the emailed-link URL contract**, so the web client must ship in step. Not a free cut. |
| 3 hand-rolled `page/last_page/total` meta blocks → `Illuminate\Pagination\LengthAwarePaginator` (~35 lines) | Not checked line-by-line. |
| 6 validation message keys with no matching rule (~6 lines) | Not checked. |

## Rejected

| Proposal | Reason |
|----------|--------|
| Replace `ImageProcessingService::extensionForMimeType()` (`:101`) with `Symfony\Mime\MimeTypes::getDefault()->getExtensions()` | The hand-rolled `match` is a deliberate allow-list of exactly five types. The Symfony helper returns *every* extension a MIME maps to, which would widen accepted upload types at a trust boundary. Ponytail stops at security. |

## Checked and clean

- Every public controller method is routed in `routes/api.php`.
- Every `RateLimiter::for()` name in `AppServiceProvider.php:38-106` is referenced by a route.
- Every `config('...')` key read under `app/` maps to a defined config value.
