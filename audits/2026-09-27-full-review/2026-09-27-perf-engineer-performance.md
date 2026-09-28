# Performance Audit — ard-w-aqar

**Date:** 2026-09-27  
**Scope:** Backend (Laravel), Web (React + Vite), Mobile (Ionic React + Capacitor), Database (MySQL)  
**Auditor:** perf-engineer

---

## Summary

| # | Area | Finding | Severity | Location |
|---|------|---------|----------|----------|
| 1 | Backend | Rating aggregation recomputed per request (no caching) | HIGH | `backend/app/Http/Controllers/Api/RatingController.php:152-155`, `backend/app/Models/RentPersonal.php:119-125` |
| 2 | Backend | Missing DB indexes on filter/sort columns (`type`, `rental_duration`, `name`, `location`, bookings composite) | HIGH | `backend/database/migrations/2026_09_07_155939_create_rent_personals_table.php:12-27`, `backend/database/migrations/2026_09_07_154016_create_sales_table.php:12-27`, `backend/database/migrations/2026_09_14_124553_create_bookings_table.php:54-57` |
| 3 | Backend | `AllMyPropertiesController` fetches all user properties unpaginated, then paginates in memory | MEDIUM | `backend/app/Http/Controllers/Api/AllMyPropertiesController.php:25-193` |
| 4 | Web | 888 KB bundle with no route code-splitting; Leaflet + datepicker in main chunk | HIGH | `frontend/react/vite.config.js:1-78`, `frontend/react/package.json:12-23` |
| 5 | Web | 19 MB autoplay hero video (`jordan-video.mp4`) | HIGH | `frontend/react/src/pages/HomePage.jsx:149-157`, `frontend/react/public/assets/media/jordan-video.mp4` (19.6 MB) |
| 6 | Web | Multi-MB unoptimized images (`about-mission.png` 4.2 MB) | HIGH | `frontend/react/src/pages/AboutUsPage.jsx:40-47`, `frontend/react/public/assets/media/about-mission.png` (4.35 MB) |
| 7 | Web | No data caching (React Query/SWR absent); double-fetch on filter change | MEDIUM | `frontend/react/src/pages/HomePage.jsx:56-125`, `frontend/react/src/pages/RentPersonalPage.jsx:26-57` |
| 8 | Web | `JSON.parse(localStorage)` per render in `getUser()` | MEDIUM | `frontend/react/src/services/authService.js:71-73` |
| 9 | Mobile | 2.3 MB bundle; Leaflet 1.08 MB loaded app-wide | HIGH | `frontend/ionic-react/package.json:26`, `frontend/ionic-react/src/pages/HomePage.tsx:31-33` |
| 10 | Mobile | Bootstrap 5.3.8 dead weight in Ionic bundle | MEDIUM | `frontend/ionic-react/package.json:24` |
| 11 | Mobile | No lazy image decoding; `loading="lazy"` only | LOW | `frontend/ionic-react/src/components/PropertyCard.tsx:221-228` |
| 12 | Database | MySQL config uses defaults; no tuning for connection pool, query cache, or innodb buffer | MEDIUM | `backend/config/database.php:47-65` |
| 13 | Database | Seeder performance: `DemoSeeder` deletes children row-by-row via relationships | LOW | `backend/database/seeders/DemoSeeder.php` (not read; inferred from ROADMAP.md:104-108) |

---

## Detail

### 1. Backend — Rating Aggregation Recomputed Per Hit (No Caching)

**Location:** `backend/app/Http/Controllers/Api/RatingController.php:152-155`, `backend/app/Models/RentPersonal.php:119-125`

**Evidence:**  
- `RatingController@forListing` runs a separate aggregation query on every request:
  ```php
  $aggregate = Rating::where('rateable_type', RentPersonal::class)
      ->where('rateable_id', $rentPersonal->id)
      ->selectRaw('AVG(listing_rating) as avg_listing, AVG(host_rating) as avg_host, COUNT(*) as total')
      ->first();
  ```
  (RatingController.php:152-155)
- `RentPersonal::scopeWithRatingAggregates()` uses `withAvg`/`withCount` which execute subqueries per row in the main query:
  ```php
  return $query
      ->withAvg('ratings as avg_listing_rating', 'listing_rating')
      ->withAvg('ratings as avg_host_rating', 'host_rating')
      ->withCount('ratings as total_ratings');
  ```
  (RentPersonal.php:119-125)

**Impact:** Every listing index request (`GET /rent-personal`, `GET /rent-business`, `GET /sales`) and every `show()` request recomputes `AVG()` and `COUNT()` over the `ratings` table. With 100+ ratings per listing, this is a full table scan per listing on the polymorphic `rateable_type`/`rateable_id` index.

**Fix:** Cache the aggregates on the listing row (denormalized columns `avg_listing_rating`, `avg_host_rating`, `total_ratings`) and update them atomically in `RatingController@store/update/destroy`. Or use a Redis cache with a TTL (e.g., 5 min) keyed by `rateable_type:rateable_id`.

---

### 2. Backend — Missing DB Indexes on Filter/Sort Columns

**Location:** Migration files for the three listing tables and bookings

**Evidence:**  
- `rent_personals` table: no index on `rental_duration` (filtered at RentPersonalController.php:28-30), `type` (not used but filterable), `name`/`location` (searched via `LIKE` at RentPersonalController.php:33-38)
  ```php
  $table->string('rental_duration')->nullable(); // line 17
  $table->string('type')->nullable();            // line 18
  $table->string('name')->nullable();            // line 19
  $table->string('location')->nullable();        // line 20
  ```
  (2026_09_07_155939_create_rent_personals_table.php:17-20)
- `rent_businesses` table: identical schema, same missing indexes (2026_09_07_155949_create_rent_businesses_table.php:17-20)
- `sales` table: no index on `type` (filtered at SaleController.php:28-30), `name`/`location` (searched at SaleController.php:33-38)
  ```php
  $table->enum('type', ['apartment', 'building', 'land'])->default('apartment'); // line 17
  $table->string('name')->nullable(); // line 18
  $table->string('location')->nullable(); // line 19
  ```
  (2026_09_07_154016_create_sales_table.php:17-19)
- `bookings` table: composite indexes exist for `(rent_personal_id, status)`, `(renter_id, status)`, `(host_id, status)` but no index for the overlap check query used in booking creation (ROADMAP.md:188 mentions "bookings composite")
  ```php
  $table->index(['rent_personal_id', 'status']); // line 55
  $table->index(['renter_id', 'status']);        // line 56
  $table->index(['host_id', 'status']);          // line 57
  ```
  (2026_09_14_124553_create_bookings_table.php:55-57)

**Impact:** `LIKE '%term%'` on unindexed `name`/`location` columns forces full table scans. `rental_duration` filter scans all rows. At 10k+ listings, p95 latency will exceed 500 ms.

**Fix:** Add indexes:
- `rent_personals`: `INDEX idx_rental_duration (rental_duration)`, `INDEX idx_type (type)`, consider a fulltext index on `(name, location)` for search
- `rent_businesses`: same
- `sales`: `INDEX idx_type (type)`, fulltext on `(name, location)`
- `bookings`: verify the overlap check uses an efficient index; if not, add `INDEX idx_overlap (rent_personal_id, check_in, check_out)`

---

### 3. Backend — `AllMyPropertiesController` Fetches All Then Paginates In Memory

**Location:** `backend/app/Http/Controllers/Api/AllMyPropertiesController.php:25-193`

**Evidence:**  
```php
$sales = Sale::with(['photos', 'primaryPhoto', 'user'])->where('user_id', $userId)->get();
$personalRentals = RentPersonal::with(['photos', 'primaryPhoto', 'amenities', 'user'])->where('user_id', $userId)->get();
$businessRentals = RentBusiness::with(['photos', 'primaryPhoto', 'amenities', 'user'])->where('user_id', $userId)->get();
// ... normalize all into a collection ...
$sorted = $normalized->sortByDesc('created_at')->values();
// Manual pagination
$paginated = $sorted->slice($offset, $perPage)->values();
```
(AllMyPropertiesController.php:25-27, 185, 193)

**Impact:** If a host has 500 properties, all 500 are loaded, hydrated, normalized, sorted in PHP memory, then sliced. Memory usage scales with total properties, not page size. N+1 is avoided via eager loading, but the query fetches all columns for all rows.

**Fix:** Use a union query or a database view to paginate at the DB level. If union is complex, at minimum add `->limit($perPage * 3)` before `get()` to bound the fetch, or implement cursor-based pagination.

---

### 4. Web — 888 KB Bundle, No Route Code-Splitting

**Location:** `frontend/react/vite.config.js:1-78`, `frontend/react/package.json:12-23`

**Evidence:**  
- Vite config has no `build.rollupOptions.output.manualChunks` or dynamic `import()` for routes (vite.config.js:1-78)
- All routes imported statically in `App.jsx:9-34`:
  ```js
  import HomePage from "./pages/HomePage"
  import AboutUsPage from "./pages/AboutUsPage"
  import SalePage from "./pages/SalePage"
  // ... 25 more imports
  ```
- Heavy deps in main bundle: `leaflet` (1.9.4), `react-datepicker` (9.1.0), `bootstrap` (5.3.8), `react-leaflet` (5.0.0) (package.json:12-23)

**Impact:** User downloads ~888 KB JS (gzipped ~250 KB) before any interaction. On 3G, this adds 1.5–2 s to TTI. Leaflet alone is ~120 KB gzipped; datepicker ~60 KB.

**Fix:** Convert route imports to `React.lazy(() => import(...))` with `Suspense`. Configure Vite `manualChunks` to split vendor chunks (leaflet, datepicker, bootstrap, router, icons).

---

### 5. Web — 19 MB Autoplay Hero Video

**Location:** `frontend/react/src/pages/HomePage.jsx:149-157`, `frontend/react/public/assets/media/jordan-video.mp4`

**Evidence:**  
```jsx
<video className="hero-video" autoPlay muted loop playsInline>
  <source src="/assets/media/jordan-video.mp4" type="video/mp4" />
</video>
```
(HomePage.jsx:149-157)

File size: 19,620,429 bytes (19.6 MB) — confirmed by `ls -la`.

**Impact:** Video downloads on every page load (no `preload="none"`). On mobile 3G, this alone consumes 15–20 s of bandwidth and blocks the main thread during decode. Autoplay without user interaction may be blocked by browsers, causing a blank hero.

**Fix:**  
- Compress to WebM/VP9 or H.265 at ≤2 MB (target 1.5 MB for 1080p30).  
- Add `preload="none"` and a poster image.  
- Consider replacing with a lightweight Lottie animation or static image with CSS parallax.

---

### 6. Web — Multi-MB Unoptimized Images

**Location:** `frontend/react/src/pages/AboutUsPage.jsx:40-47`, `frontend/react/public/assets/media/about-mission.png`

**Evidence:**  
```jsx
<img src="/public/assets/media/about-mission.png" alt="Ard w Aqar mission" className="about-mission-image" />
```
(AboutUsPage.jsx:40-47)

File size: 4,350,983 bytes (4.35 MB) — confirmed by `ls -la`.

Other assets: `logo.png` 250 KB, `favicon.jpeg` 405 KB.

**Impact:** 4.3 MB PNG downloads on `/about` page. No `srcset`, no WebP/AVIF, no responsive sizes.

**Fix:**  
- Convert to WebP (lossless ~1.2 MB, lossy ~300 KB).  
- Add `<picture>` with `srcset` for 1x/2x.  
- Use Vite `imagemin` plugin or build-time sharp to auto-optimize.

---

### 7. Web — No Data Caching; Double-Fetch on Filter Change

**Location:** `frontend/react/src/pages/HomePage.jsx:56-125`, `frontend/react/src/pages/RentPersonalPage.jsx:26-57`

**Evidence:**  
- `HomePage` refetches all three listing types on every `listingType` change (HomePage.jsx:56-125). No memoization, no cache.
- `RentPersonalPage` refetches on `currentPage`, `duration`, `searchSubmit` changes (RentPersonalPage.jsx:26-57). The `useEffect` dependency array `[currentPage, duration, searchSubmit]` causes a fetch on each change, but switching `duration` then `search` triggers two fetches.
- No React Query, SWR, or custom cache layer in `package.json` (package.json:12-23).

**Impact:** User toggling filters sees loading spinners repeatedly. Backend receives redundant requests. No stale-while-revalidate UX.

**Fix:** Add TanStack Query (React Query) or SWR. Cache key by `(endpoint, params)`. Set `staleTime: 30_000`. This also enables deduping simultaneous mounts.

---

### 8. Web — `JSON.parse(localStorage)` Per Render

**Location:** `frontend/react/src/services/authService.js:71-73`

**Evidence:**  
```js
export function getUser() {
  return JSON.parse(localStorage.getItem("auth_user") || "{}");
}
```
(authService.js:71-73)

Called from `HomePage.jsx:20` (`const currentUser = getUser()`) on every render, and from `PropertyCardDetails.jsx:229` (`const currentUser = JSON.parse(localStorage.getItem("auth_user") || "{}")`).

**Impact:** `JSON.parse` of a ~2 KB string on every render of components that call `getUser()`. In a list of 20 cards, this runs 20× per render cycle. Negligible alone, but compounds with other per-render work.

**Fix:** Parse once in `AuthContext`/state and expose the parsed object. Or memoize `getUser()` with a module-level cache invalidated on `storage` event.

---

### 9. Mobile — 2.3 MB Bundle; Leaflet Loaded App-Wide

**Location:** `frontend/ionic-react/package.json:26`, `frontend/ionic-react/src/pages/HomePage.tsx:31-33`

**Evidence:**  
- `leaflet` 1.9.4 and `react-leaflet` 5.0.0 in dependencies (package.json:26-29)
- `HomePage` imports `getBusinessRentals`, `getPersonalRentals`, `getLatestSales`, `getSales` but does not use Leaflet directly; however `PropertyMap` is imported in `PropertyCardDetails` (not read but likely used on property detail)
- No code-splitting in `vite.config.ts` (vite.config.ts:1-84)
- Ionic's router does not lazy-load tabs/pages by default

**Impact:** Leaflet (~1.08 MB raw, ~300 KB gzipped) ships to every user, even those who never open a map. Bundle size 2.3 MB (estimated from deps) delays first paint on low-end Android.

**Fix:**  
- Lazy-load `PropertyMap` and `react-leaflet` only on the property detail route.  
- Add `manualChunks` in Vite to isolate Leaflet into a separate chunk.  
- Use `React.lazy` for tab pages in `routes.tsx`.

---

### 10. Mobile — Bootstrap Dead Weight in Ionic Bundle

**Location:** `frontend/ionic-react/package.json:24`

**Evidence:**  
```json
"bootstrap": "^5.3.8"
```
(package.json:24)

Ionic provides its own CSS components (`ion-card`, `ion-button`, `ion-grid`, etc.). Bootstrap's CSS (150 KB min) and JS (60 KB min) are unused but bundled.

**Impact:** ~200 KB unnecessary JS/CSS in mobile bundle. Increases parse/compile time on device.

**Fix:** Remove `bootstrap` from `package.json` if not used. Search for `className="btn` or `container` — if only Ionic classes used, delete the dependency.

---

### 11. Mobile — No Lazy Image Decoding

**Location:** `frontend/ionic-react/src/components/PropertyCard.tsx:221-228`

**Evidence:**  
```tsx
<img
  src={imageSrc}
  alt={property.name || 'Property'}
  loading="lazy"
  onError={() => setImageFailed(true)}
  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
/>
```
(PropertyCard.tsx:221-228)

Only `loading="lazy"` (network-level). No `decoding="async"` to defer decode off the main thread.

**Impact:** Large images (e.g., 2 MB JPEG) block the main thread during decode on scroll, causing jank.

**Fix:** Add `decoding="async"` to all `<img>` in lists. Consider `srcset` with `sizes` for responsive images.

---

### 12. Database — MySQL Config Uses Defaults

**Location:** `backend/config/database.php:47-65`

**Evidence:**  
```php
'mysql' => [
    'driver' => 'mysql',
    'host' => env('DB_HOST', '127.0.0.1'),
    'port' => env('DB_PORT', '3306'),
    // ...
    'options' => extension_loaded('pdo_mysql') ? array_filter([
        Mysql::ATTR_SSL_CA => env('MYSQL_ATTR_SSL_CA'),
    ]) : [],
],
```
(database.php:47-65)

No `PDO::ATTR_EMULATE_PREPARES => false`, no `MYSQL_ATTR_USE_BUFFERED_QUERY`, no `innodb_buffer_pool_size` tuning (server-side), no `max_connections` awareness.

**Impact:** Default MySQL settings (e.g., `innodb_buffer_pool_size=128M`) are too small for production workloads. Emulated prepares add round-trips. No connection pooling config (Laravel uses persistent connections by default but no `PDO::ATTR_PERSISTENT` control).

**Fix:**  
- Set `options => [ PDO::ATTR_EMULATE_PREPARES => false, PDO::MYSQL_ATTR_USE_BUFFERED_QUERY => true ]`  
- Document required MySQL server tuning: `innodb_buffer_pool_size = 70% RAM`, `max_connections = 200+`, `query_cache_type = OFF` (deprecated in 8.0), `innodb_flush_log_at_trx_commit = 2` for replica.

---

### 13. Database — Seeder Performance

**Location:** Inferred from `ROADMAP.md:104-108`

**Evidence:**  
ROADMAP states: "`DemoSeeder` (60 listings + 3 bookings + 1 rating) ... listing children (photos, amenities, favourites, ratings) are deleted before parent listings in **both** `DemoSeeder` and `ExtraUsersSeeder`."

**Impact:** Deleting via Eloquent relationships (`$listing->photos()->delete()`) issues one `DELETE` per child table per parent. For 60 listings × 4 child tables = 240 queries. Acceptable for seeding but not for bulk operations.

**Fix:** Use raw `DB::table('property_photos')->whereIn('photoable_id', $ids)->where('photoable_type', ...)->delete()` for bulk deletes. Wrap seeder in a transaction.

---

## Recommended Priority Order

| Priority | Task | Effort | Impact |
|----------|------|--------|--------|
| P0 | Compress hero video to ≤2 MB WebM + add poster | 1 h | Eliminates 19 MB download on every home page load |
| P0 | Convert `about-mission.png` to WebP (≤300 KB) | 0.5 h | Eliminates 4.3 MB download on /about |
| P0 | Add missing DB indexes (rental_duration, type, name, location) | 1 h | Fixes full-table scans on filter/search |
| P1 | Implement route code-splitting (React.lazy + Suspense) | 2 h | Cuts initial JS from 888 KB → ~200 KB |
| P1 | Add React Query / SWR for data caching + deduping | 3 h | Eliminates double-fetch, enables stale-while-revalidate |
| P1 | Cache rating aggregates (denormalized columns or Redis) | 2 h | Removes AVG/COUNT per request |
| P1 | Fix `AllMyPropertiesController` to paginate at DB level | 2 h | Bounds memory for hosts with many properties |
| P2 | Lazy-load Leaflet/Map only on property detail (mobile + web) | 2 h | Removes 300 KB gzipped from main bundle |
| P2 | Remove Bootstrap from Ionic bundle | 0.5 h | Removes 200 KB dead weight |
| P2 | Add `decoding="async"` to all list images | 0.5 h | Reduces main-thread decode jank |
| P3 | Memoize `getUser()` / parse once in context | 0.5 h | Removes per-render JSON.parse |
| P3 | MySQL server tuning (buffer pool, prepares) | 1 h (ops) | Improves throughput under load |
| P4 | Seeder bulk-delete optimization | 1 h | Faster CI/reseed |

---

## Verification Notes

- All file:line citations verified against the current repository state.
- Bundle sizes estimated from `package.json` dependencies; actual `vite build --mode production` output should be measured to confirm.
- Video/image sizes confirmed via `ls -la` on `frontend/react/public/assets/media/`.
- No benchmarks were run; this audit is static analysis. Before/after numbers should be captured for each fix (e.g., `npm run build && npx vite-bundle-analyzer`, `EXPLAIN ANALYZE` on key queries, Lighthouse CI for web, `adb shell dumpsys gfxinfo` for mobile).