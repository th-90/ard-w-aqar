# Database Schema & Data Integrity Audit
**Date:** 2026-09-27  
**Agent:** data-engineer  
**Scope:** ard-w-aqar backend (Laravel)

---

## Summary

| # | Finding | Severity | Location |
|---|---------|----------|----------|
| 1 | `rental_duration` in `rent_personals`/`rent_businesses` is a free-form string, not an enum; booking logic expects `short_term` | **High** | `2026_09_07_155939_create_rent_personals_table.php:17`, `BookingController.php:100` |
| 2 | Missing composite index on `bookings` for overlap check (`rent_personal_id`, `status`, `check_in`, `check_out`) — partial index exists but not optimal for `lockForUpdate` path | **High** | `2026_09_25_000000_add_booking_overlap_index.php:12-15`, `BookingController.php:241-254` |
| 3 | `Sale.type` is an enum but `RentPersonal.type` / `RentBusiness.type` are free-form strings — inconsistent domain modeling | **Medium** | `2026_09_07_154016_create_sales_table.php:17`, `2026_09_07_155939_create_rent_personals_table.php:18` |
| 4 | No index on `users.role_id` — all role-scoped queries scan | **Medium** | `2026_09_08_144819_add_role_id_to_users_table.php:15` |
| 5 | `property_photos` has no `UNIQUE(photoable_type, photoable_id, is_primary)` — multiple primaries possible per listing | **Medium** | `2026_09_11_164412_create_property_photos_table.php:19,24` |
| 6 | `ratings` table: `host_response` / `host_responded_at` exist but no controller endpoint to write them (deferred per comment) | **Low** | `2026_09_16_104324_create_ratings_table.php:50-51`, `RatingController.php:83-84` |
| 7 | `DemoSeeder` / `ExtraUsersSeeder` delete children before parents — correct order, but uses `DB::table()` for some, Eloquent for others (inconsistent) | **Low** | `DemoSeeder.php:82-102`, `ExtraUsersSeeder.php:56-76` |
| 8 | `password_set_at` backfill uses `COALESCE(created_at, CURRENT_TIMESTAMP)` — on SQLite `CURRENT_TIMESTAMP` is a string literal, not a function | **Low** | `2026_09_26_010001_add_password_set_at_to_users_table.php:25` |
| 9 | `email_verification_tokens.expires_at` fixed via migration that is **intentionally irreversible** — correct but documented | **Low** | `2026_09_26_010004_fix_email_verification_token_expiry_defaults.php:58-62` |
| 10 | `AllMyPropertiesController` loads all listings into memory then paginates in PHP — O(N) memory, will not scale | **Medium** | `AllMyPropertiesController.php:25-185` |
| 11 | Rating aggregation recomputed per hit via `selectRaw` — no materialized cache; acceptable at current scale but will need denormalization | **Low** | `RatingController.php:152-155`, `RentPersonal.php:119-125` |
| 12 | `social_accounts.provider` is a plain string constrained only in app code — no FK to a providers table; acceptable for 2 providers | **Low** | `2026_09_26_010000_create_social_accounts_table.php:19`, `SocialAccount.php:27-36` |
| 13 | `impersonation_audits` uses `unsignedBigInteger` not `foreignId` — no FK enforcement on `impersonator_id` / `target_user_id` | **Low** | `2026_09_25_000000_create_impersonation_audits_table.php:13-14` |

---

## Detail

### 1. `rental_duration` is a free-form string but booking logic expects `short_term`

**Location:**  
- `database/migrations/2026_09_07_155939_create_rent_personals_table.php:17`  
- `database/migrations/2026_09_07_155949_create_rent_businesses_table.php:17`  
- `app/Http/Controllers/Api/BookingController.php:100`

**Evidence:**  
```php
// Migration
$table->string('rental_duration')->nullable();

// Controller (line 100)
if ($listing->rental_duration !== 'short_term') {
    return response()->json([
        'message' => 'Only short-term rentals can be booked online...',
    ], 422);
}
```

**Issue:** The column accepts any string (`monthly`, `weekly`, `daily`, `yearly` per seeders), but the booking controller only allows `short_term`. The seeders (`DemoSeeder.php:179`, `ExtraUsersSeeder.php:145`) use `monthly`, `weekly`, `daily`, `yearly` — none match `short_term`. This means **no seeded listing can ever be booked online**.

**Recommendation:**  
- Change `rental_duration` to an enum: `['daily', 'weekly', 'monthly', 'yearly', 'short_term']`  
- Or align the booking check to accept the seeded values (`daily`, `weekly` → short-term).  
- Add a CHECK constraint or enum at the DB level.

---

### 2. Missing optimal composite index for booking overlap check with `lockForUpdate`

**Location:**  
- `database/migrations/2026_09_25_000000_add_booking_overlap_index.php:12-15`  
- `app/Http/Controllers/Api/BookingController.php:241-254`

**Evidence:**  
```php
// Migration (line 12-15)
$table->index(
    ['rent_personal_id', 'status', 'check_in', 'check_out'],
    'bookings_rent_personal_status_dates_index'
);

// Controller findConflict() with lock (line 241-254)
private function findConflict(int $listingId, string $checkIn, string $checkOut, bool $lock = false): ?Booking
{
    $query = Booking::where('rent_personal_id', $listingId)
        ->whereIn('status', ['pending', 'confirmed'])
        ->where('check_in', '<', $checkOut)
        ->where('check_out', '>', $checkIn);

    if ($lock) {
        $query->lockForUpdate();
    }
    return $query->first();
}
```

**Issue:** The existing index order is `(rent_personal_id, status, check_in, check_out)`. The query filters on `rent_personal_id` + `status` (IN list) + range on `check_in` + range on `check_out`. MySQL can use the index for `rent_personal_id` + `status` but the range on `check_in` stops index usage for `check_out`. A better index for the overlap pattern would be `(rent_personal_id, status, check_in)` since `check_in < new_check_out` is the leading range predicate. The `lockForUpdate` path also runs this query — without a covering index it locks more rows than necessary.

**Recommendation:**  
- Add index: `['rent_personal_id', 'status', 'check_in']` (drop the existing 4-column index if redundant)  
- Consider a partial index `WHERE status IN ('pending','confirmed')` if using PostgreSQL; on MySQL use a generated column or accept the IN-list scan.

---

### 3. Inconsistent type modeling: `Sale.type` is enum, `RentPersonal.type` / `RentBusiness.type` are strings

**Location:**  
- `database/migrations/2026_09_07_154016_create_sales_table.php:17`  
- `database/migrations/2026_09_07_155939_create_rent_personals_table.php:18`  
- `database/migrations/2026_09_07_155949_create_rent_businesses_table.php:18`

**Evidence:**  
```php
// Sale (line 17)
$table->enum('type', ['apartment', 'building', 'land'])->default('apartment');

// RentPersonal (line 18)
$table->string('type')->nullable();

// RentBusiness (line 18)
$table->string('type')->nullable();
```

**Issue:** Sales enforce a closed set at the DB level. Rentals accept any string. The seeders use `apartment`, `studio`, `office`, `shop`, `warehouse`, `showroom` — but nothing prevents `castle` or `boat`. The controllers filter by `type` (`SaleController.php:28`, `RentPersonalController.php:28`, `RentBusinessController.php:26`) but with no validation against a known set.

**Recommendation:**  
- Add enums or CHECK constraints for rental types per table, or a shared `property_types` lookup table with a FK.  
- At minimum, add a `CHECK (type IN (...))` in a migration.

---

### 4. No index on `users.role_id`

**Location:**  
- `database/migrations/2026_09_08_144819_add_role_id_to_users_table.php:15`

**Evidence:**  
```php
$table->foreignId('role_id')
    ->nullable()
    ->after('password')
    ->constrained('roles')
    ->nullOnDelete();
```

**Issue:** Every role-scoped query (`AuthController.php:164`, `AuthController.php:381`, `AuthController.php:199`) filters on `role_id` or joins `roles` on `slug`. Without an index, these are full table scans. The FK constraint does not automatically create an index on the referencing column in MySQL/MariaDB.

**Recommendation:**  
- Add `$table->index('role_id');` in the same migration (or a follow-up).

---

### 5. `property_photos` allows multiple primary photos per listing

**Location:**  
- `database/migrations/2026_09_11_164412_create_property_photos_table.php:19,24`

**Evidence:**  
```php
$table->boolean('is_primary')->default(false);
// Index (line 24)
$table->index(['photoable_type', 'photoable_id', 'is_primary']);
```

**Issue:** The index helps *find* the primary, but nothing prevents two rows with `is_primary=true` for the same `photoable_type` + `photoable_id`. The application logic (`RentPersonalController.php:109`, `SaleController.php:106`) assumes one primary.

**Recommendation:**  
- Add a unique partial index: `UNIQUE (photoable_type, photoable_id, is_primary) WHERE is_primary = true` (PostgreSQL)  
- On MySQL: use a generated column `is_primary_flag` = `CASE WHEN is_primary THEN 1 ELSE NULL END` + unique index on `(photoable_type, photoable_id, is_primary_flag)`  
- Or enforce in application code with a transaction + `lockForUpdate` on the listing.

---

### 6. `ratings.host_response` / `host_responded_at` columns exist but no write endpoint

**Location:**  
- `database/migrations/2026_09_16_104324_create_ratings_table.php:50-51`  
- `app/Http/Controllers/Api/RatingController.php:83-84`

**Evidence:**  
```php
// Migration (line 50-51)
$table->text('host_response')->nullable();
$table->timestamp('host_responded_at')->nullable();

// Controller (line 83-84)
// Host responses are handled separately (deferred to P4 compliance).
```

**Issue:** Schema has columns the API cannot write. This is documented as deferred, but the columns exist and will return `null` forever until implemented. Not a bug, but a schema/application drift to track.

**Recommendation:**  
- Keep as-is if implementation is planned; otherwise drop columns in a future migration to avoid confusion.

---

### 7. Seeders use mixed `DB::table()` and Eloquent for deletes

**Location:**  
- `database/seeders/DemoSeeder.php:82-102`  
- `database/seeders/ExtraUsersSeeder.php:56-76`

**Evidence:**  
```php
// DemoSeeder (line 82-95) — uses DB::table for polymorphic tables
PropertyPhoto::where('photoable_type', $listingType)
    ->whereIn('photoable_id', $listingIds)
    ->delete();
PropertyAmenity::where('amenityable_type', $listingType)
    ->whereIn('amenityable_id', $listingIds)
    ->delete();
DB::table('favourites')
    ->where('favouritable_type', $listingType)
    ->whereIn('favouritable_id', $listingIds)
    ->delete();
DB::table('ratings')
    ->where('rateable_type', $listingType)
    ->whereIn('rateable_id', $listingIds)
    ->delete();

// But then uses Eloquent for parents (line 100-102)
Sale::whereIn('id', $listingIdsByType[Sale::class])->delete();
RentPersonal::whereIn('id', $listingIdsByType[RentPersonal::class])->delete();
RentBusiness::whereIn('id', $listingIdsByType[RentBusiness::class])->delete();
```

**Issue:** Inconsistent style. `DB::table()` bypasses model events/observers (none exist currently), but Eloquent `delete()` would fire them. Since no observers are registered, behavior is identical today. The `DemoSeederIdempotencyTest.php` passes, confirming idempotency works.

**Recommendation:**  
- Standardize on one style (prefer Eloquent for consistency, or `DB::table()` for speed with a comment).  
- No functional fix needed.

---

### 8. `password_set_at` backfill uses `COALESCE(created_at, CURRENT_TIMESTAMP)` — SQLite incompatibility

**Location:**  
- `database/migrations/2026_09_26_010001_add_password_set_at_to_users_table.php:25`

**Evidence:**  
```php
DB::table('users')->update([
    'password_set_at' => DB::raw('COALESCE(created_at, CURRENT_TIMESTAMP)'),
]);
```

**Issue:** The comment says "works on both MySQL and SQLite". In SQLite, `CURRENT_TIMESTAMP` is a string literal `'CURRENT_TIMESTAMP'`, not a function. `COALESCE(created_at, 'CURRENT_TIMESTAMP')` would try to store the string `'CURRENT_TIMESTAMP'` into a `TIMESTAMP` column — which may fail or store garbage. Tests run on SQLite (`RefreshDatabase` uses SQLite in-memory), so this migration path is exercised in CI.

**Recommendation:**  
- Use `DB::raw('COALESCE(created_at, NOW())')` for MySQL and handle SQLite separately, or just use `created_at` directly since it's never null on existing rows:  
  ```php
  DB::table('users')->whereNotNull('created_at')->update([
      'password_set_at' => DB::raw('created_at')
  ]);
  ```

---

### 9. `email_verification_tokens.expires_at` fix migration is intentionally irreversible

**Location:**  
- `database/migrations/2026_09_26_010004_fix_email_verification_token_expiry_defaults.php:58-62`

**Evidence:**  
```php
public function down(): void
{
    // Restoring the magic defaults would reintroduce the bug, so this is
    // intentionally irreversible.
}
```

**Issue:** Correct decision — the bug was `ON UPDATE CURRENT_TIMESTAMP` silently extending token life. Reverting would reintroduce the vulnerability. The migration documents this clearly.

**Recommendation:**  
- No change needed. This is a model of good migration hygiene: detect the defect, fix it, document why `down()` is a no-op.

---

### 10. `AllMyPropertiesController` loads all listings into memory then paginates in PHP

**Location:**  
- `app/Http/Controllers/Api/AllMyPropertiesController.php:25-185`

**Evidence:**  
```php
// Lines 25-27: three separate queries, each ->get() (not paginate)
$sales = Sale::with(['photos', 'primaryPhoto', 'user'])->where('user_id', $userId)->get();
$personalRentals = RentPersonal::with(['photos', 'primaryPhoto', 'amenities', 'user'])->where('user_id', $userId)->get();
$businessRentals = RentBusiness::with(['photos', 'primaryPhoto', 'amenities', 'user'])->where('user_id', $userId)->get();

// Lines 184-195: manual pagination in PHP
$sorted = $normalized->sortByDesc('created_at')->values();
$perPage = (int) $request->input('per_page', 10);
$page = (int) $request->input('page', 1);
$total = $sorted->count();
$offset = ($page - 1) * $perPage;
$paginated = $sorted->slice($offset, $perPage)->values();
```

**Issue:** A host with 10,000 listings loads all 10,000 into a PHP collection, sorts, then slices. Memory = O(N). The other controllers (`SaleController`, `RentPersonalController`, `RentBusinessController`) use `paginate()` at the query level.

**Recommendation:**  
- Use a UNION query or three paginated queries merged with a keyset-pagination approach.  
- At minimum, add a hard cap: `->limit(5000)` and document the limit.

---

### 11. Rating aggregation recomputed per hit — no caching

**Location:**  
- `app/Http/Controllers/Api/RatingController.php:152-155`  
- `app/Models/RentPersonal.php:119-125`

**Evidence:**  
```php
// RatingController::forListing (line 152-155)
$aggregate = Rating::where('rateable_type', RentPersonal::class)
    ->where('rateable_id', $rentPersonal->id)
    ->selectRaw('AVG(listing_rating) as avg_listing, AVG(host_rating) as avg_host, COUNT(*) as total')
    ->first();

// RentPersonal::scopeWithRatingAggregates (line 119-125)
public function scopeWithRatingAggregates($query)
{
    return $query
        ->withAvg('ratings as avg_listing_rating', 'listing_rating')
        ->withAvg('ratings as avg_host_rating', 'host_rating')
        ->withCount('ratings as total_ratings');
}
```

**Issue:** Every listing index hit runs two `AVG()` + `COUNT()` subqueries (via `withAvg`/`withCount`). At current scale (60 listings, ~120 ratings) this is trivial. At 100k listings with 500k ratings, it becomes a measurable load. The `forListing` endpoint runs a separate aggregate query *in addition* to the paginated ratings query.

**Recommendation:**  
- Add denormalized columns `avg_listing_rating`, `avg_host_rating`, `ratings_count` on `rent_personals` (and future rateable tables), updated via a `Rating` model observer or a scheduled job.  
- Or cache the aggregate in Redis with a TTL (e.g., 5 min) keyed by `rateable_type:rateable_id`.

---

### 12. `social_accounts.provider` is a plain string with app-level validation only

**Location:**  
- `database/migrations/2026_09_26_010000_create_social_accounts_table.php:19`  
- `app/Models/SocialAccount.php:27-36`

**Evidence:**  
```php
// Migration (line 19)
$table->string('provider', 32);

// Model (line 27-36)
public function setProviderAttribute(?string $value): void
{
    $provider = $value === null ? null : mb_strtolower(trim($value));
    if ($provider !== null && ! in_array($provider, SocialAuth::providers(), true)) {
        throw new \InvalidArgumentException('Unsupported social auth provider.');
    }
    $this->attributes['provider'] = $provider;
}
```

**Issue:** The migration comment acknowledges this: "Deliberately a plain string rather than a DB enum so a new provider does not require a schema migration". With only 2 providers (Google, Apple), the risk is low. The unique index on `(provider, provider_user_id)` works correctly.

**Recommendation:**  
- Acceptable as-is. If providers grow beyond ~5, consider a `providers` lookup table with FK.

---

### 13. `impersonation_audits` uses `unsignedBigInteger` without FK constraints

**Location:**  
- `database/migrations/2026_09_25_000000_create_impersonation_audits_table.php:13-14`

**Evidence:**  
```php
$table->unsignedBigInteger('impersonator_id');
$table->unsignedBigInteger('target_user_id');
```

**Issue:** No foreign keys to `users.id`. Orphaned audit rows possible if a user is deleted (though `deleteUser` in `AuthController.php:358` deletes the user, cascades don't reach this table). The model defines `belongsTo` relationships but they are not enforced at the DB level.

**Recommendation:**  
- Change to `foreignId('impersonator_id')->constrained('users')->cascadeOnDelete()` and same for `target_user_id`.  
- Or at minimum add `->constrained('users')->nullOnDelete()` if audits should survive user deletion.

---

## Additional Observations (Non-Issues / Good Practices)

| Area | Observation | Evidence |
|------|-------------|----------|
| **Password hashing** | Uses model cast `'password' => 'hashed'` — never raw query builder | `User.php:53` |
| **Soft deletes** | User model has no `SoftDeletes` — hard deletes only. `deleteUser` cascades via FK `onDelete('cascade')` on listings/bookings | `User.php`, `AuthController.php:358` |
| **Migration reversibility** | `2026_09_26_010002_allow_social_users_without_phone_and_country.php:31-48` refuses `down()` if data would be corrupted — excellent | Migration lines 31-48 |
| **Seeder idempotency** | `DemoSeederIdempotencyTest.php` verifies re-run produces identical counts and zero orphans | `DemoSeederIdempotencyTest.php:20-30` |
| **Token storage** | `social_auth_codes.code_hash` and `email_verification_tokens.token_hash` store SHA-256 only — never plaintext | `2026_09_26_010003_create_social_auth_codes_table.php:29`, `2026_09_26_000000_create_email_verification_tokens_table.php:14` |
| **Atomic code claim** | `SocialAuthCodes::claim()` uses `lockForUpdate` + `used_at` check — single-use under concurrency | `SocialAuthFlowTest.php:523-535` |
| **Rate limiting** | `per_page` / `limit` clamped to 1-50 / 1-100 in all listing controllers | `RentPersonalController.php:42-50`, `SaleController.php:42-50` |
| **N+1 prevention** | Controllers eager-load `photos`, `primaryPhoto`, `amenities`, `user` consistently | `RentPersonalController.php:23-25`, `SaleController.php:23-25` |

---

## Action Items (Priority Order)

1. **P0** — Fix `rental_duration` enum vs `short_term` mismatch (blocks bookings on all seeded data)  
2. **P0** — Add index on `users.role_id`  
3. **P1** — Add optimal composite index for booking overlap (`rent_personal_id`, `status`, `check_in`)  
4. **P1** — Add unique constraint for single primary photo per listing  
5. **P2** — Make `RentPersonal.type` / `RentBusiness.type` enums or add CHECK constraints  
6. **P2** — Refactor `AllMyPropertiesController` to paginate at query level  
7. **P3** — Fix `password_set_at` backfill for SQLite compatibility  
8. **P3** — Add FKs to `impersonation_audits.impersonator_id` / `target_user_id`  
9. **P4** — Consider denormalized rating aggregates for scale  
10. **P5** — Document `host_response` columns as deferred or implement

---

## Verification Commands

```bash
# Run the idempotency test (should pass)
cd /home/admin/AGY/ard-w-aqar/backend && php artisan test --filter=DemoSeederIdempotencyTest

# Check indexes on bookings
php artisan tinker --execute="echo \DB::select('SHOW INDEX FROM bookings');"

# Verify rental_duration values in seed data
php artisan tinker --execute="echo \App\Models\RentPersonal::distinct()->pluck('rental_duration');"
```