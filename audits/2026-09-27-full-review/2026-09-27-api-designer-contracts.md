# API Contract Audit — ard-w-aqar Backend

**Date:** 2026-09-27  
**Agent:** api-designer  
**Scope:** `backend/routes/api.php`, `backend/app/Http/Controllers/Api/`, `backend/app/Http/Resources/`, `backend/app/Http/Requests/`

---

## Summary

| # | Finding | Severity | Location |
|---|---------|----------|----------|
| 1 | No API versioning in URL — breaking changes cannot be managed safely | **Critical** | `routes/api.php:1` |
| 2 | Inconsistent error envelope — some endpoints return `message` only, others `message` + `errors` + `data` | **High** | `bootstrap/app.php:59-64`, `AuthController.php:60-62`, `PasswordResetController.php:94-99` |
| 3 | Rate limit headers (`X-RateLimit-*`, `Retry-After`) not verified on responses | **High** | `AppServiceProvider.php:46-117` |
| 4 | Public listing endpoints lack cursor-based pagination — offset pagination is unstable under concurrent writes | **Medium** | `SaleController.php:48-52`, `RentPersonalController.php:48-52`, `RentBusinessController.php:46-50` |
| 5 | `/my-properties` and `/users/{id}/listings` return different shapes for the same listing types | **Medium** | `AllMyPropertiesController.php:30-182`, `UserProfileController.php:189-343` |
| 6 | Social auth endpoints return 302 redirects (HTML) instead of JSON for `start`/`callback` — breaks API clients | **Medium** | `routes/api.php:72-75`, `SocialAuthController.php:67-90`, `SocialAuthController.php:96-135` |
| 7 | Booking creation uses `lockForUpdate()` but no idempotency key — retries can double-book | **Medium** | `BookingController.php:88-154` |
| 8 | `UserResource` exposes `role_id` (internal FK) in all responses | **Low** | `UserResource.php:84-85` |
| 9 | `per_page` clamp inconsistent: 50 for listings, 100 for `limit` param, 12 default | **Low** | `SaleController.php:42-50`, `RentPersonalController.php:41-50` |
| 10 | No `ETag`/`If-None-Match` or `Last-Modified` for cacheable GET endpoints | **Low** | All GET controllers |

---

## Detail

### 1. No API Versioning in URL — Breaking Changes Cannot Be Managed Safely

**Severity:** Critical  
**Location:** `routes/api.php:1`

The entire API is mounted at `/api` with no version segment (`/api/v1/...`). Laravel's default `RouteServiceProvider` prefixes `api` but there is no explicit versioning strategy documented or implemented.

**Impact:**
- Any field rename, removal, or shape change is a breaking change with no migration path.
- Clients cannot opt into a new version; they break silently.
- The `SocialAuthController` feature flag (`providers->offered()`) at `SocialAuthController.php:57-61` is the only versioning-like mechanism, but it only gates *reachability*, not *contract stability*.

**Recommendation:**
- Adopt explicit versioning: `/api/v1/` in the route prefix.
- Define a deprecation policy (e.g., 6 months, sunset header).
- Document additive-only changes as safe; all others require a new version.

---

### 2. Inconsistent Error Envelope

**Severity:** High  
**Locations:**
- `bootstrap/app.php:59-64` — `SocialAuthException` renders `{ message, reason }` at 422
- `AuthController.php:60-62` — Unique constraint returns `{ message }` at 422
- `AuthController.php:83-86` — Invalid credentials returns `{ message }` at 401
- `PasswordResetController.php:94-99` — Reset failure returns `{ message, errors: { email: [...] } }` at 422
- `BookingController.php:95-98` — Self-booking returns `{ message }` at 403
- `BookingController.php:113-117` — Conflict returns `{ message }` at 409
- `RatingController.php:38-41` — Auth failure returns `{ message }` at 403
- Validation failures (FormRequest) return Laravel default: `{ message, errors: { field: [...] } }` at 422

**Observation:** There is no single envelope. A client must handle at least three shapes:
1. `{ message }` — most 401/403/409/422
2. `{ message, reason }` — social auth failures
3. `{ message, errors: { field: [...] } }` — validation
4. `{ message, data: { email_verified } }` — email verification success/failure (`EmailVerificationController.php:82-86`)

**Recommendation:**
- Adopt one envelope for *all* errors, e.g.:
  ```json
  {
    "error": {
      "code": "VALIDATION_FAILED|UNAUTHORIZED|FORBIDDEN|CONFLICT|RATE_LIMITED|NOT_FOUND|SERVER_ERROR",
      "message": "Human-readable",
      "details": { "field": ["..."] } // optional, only for validation
    }
  }
  ```
- Implement a global exception renderer in `bootstrap/app.php` or a custom `Handler` to enforce it.

---

### 3. Rate Limit Headers Not Verified on Responses

**Severity:** High  
**Location:** `AppServiceProvider.php:46-117`

Rate limiters are defined per-route (e.g., `throttle:login`, `throttle:300,1`) but **no test or evidence confirms the standard headers are present on responses**:
- `X-RateLimit-Limit`
- `X-RateLimit-Remaining`
- `Retry-After` (on 429)

Laravel's `ThrottleRequests` middleware *should* add these automatically, but:
- The `throttle:300,1` group at `routes/api.php:26` uses a simple string limiter, not a named `RateLimiter::for()` — it may not emit headers.
- Named limiters (`login`, `register`, etc.) use `Limit::perMinute()` which *does* emit headers, but this has not been verified.

**Evidence gap:** No integration test or `curl -i` output cited showing headers on a 200 or 429 response.

**Recommendation:**
- Add a test asserting `X-RateLimit-Limit` and `X-RateLimit-Remaining` on a successful response.
- Assert `Retry-After` on a 429 response.
- Consider moving the public `throttle:300,1` to a named limiter for consistency.

---

### 4. Public Listing Endpoints Use Offset Pagination — Unstable Under Concurrent Writes

**Severity:** Medium  
**Locations:**
- `SaleController.php:48-52`
- `RentPersonalController.php:48-52`
- `RentBusinessController.php:46-50`

All three public `index()` methods use `->paginate($perPage)` (offset/limit). The sort is `latest('id')` which is stable *only if* no rows are inserted between pages. Under concurrent writes, a client paging through results will see duplicates or gaps.

**Additional issue:** The `limit` parameter (for homepage) at `SaleController.php:42-46` bypasses pagination entirely and returns a raw collection — no `meta` envelope, no links.

**Recommendation:**
- Adopt cursor pagination (`cursorPaginate()`) for all public listings with a stable, unique sort key (e.g., `created_at, id`).
- Return a consistent envelope: `{ data: [...], meta: { next_cursor, prev_cursor, per_page, total } }`.
- Deprecate the `limit` parameter or make it return the same envelope.

---

### 5. `/my-properties` and `/users/{id}/listings` Return Different Shapes for Same Listing Types

**Severity:** Medium  
**Locations:**
- `AllMyPropertiesController.php:30-182` — `index()` returns normalized shape with `_type`, `listing_type`, `rental_type`, `rental_duration`, `host` object
- `UserProfileController.php:189-343` — `listings()` returns *identical* normalized shape but built via a different code path (union query + manual hydration)

**Observation:** The two controllers duplicate ~150 lines of normalization logic (`AllMyPropertiesController.php:32-181` vs `UserProfileController.php:192-342`). They produce *visually identical* JSON but:
- `AllMyPropertiesController` uses Eloquent `get()` + collection sort + manual pagination
- `UserProfileController` uses a union query for keys, then hydrates each type separately, then sorts + paginates

**Risk:** Drift is inevitable. A field added to one will be missing from the other.

**Recommendation:**
- Extract a `ListingNormalizer` service/class used by both.
- Or: make `/my-properties` a thin wrapper around `/users/{id}/listings` with `id=auth()->id()`.

---

### 6. Social Auth `start`/`callback` Return 302 Redirects (HTML) — Breaks API Clients

**Severity:** Medium  
**Locations:**
- `routes/api.php:72-75` — `Route::match(['get', 'post'], '/social/{provider}/start' ...)` and `callback`
- `SocialAuthController.php:67-90` — `start()` returns `redirect()->away(...)`
- `SocialAuthController.php:96-135` — `callback()` returns `redirect()->away(...)`

**Problem:** These are mounted under `/api/auth/social/...` but return **302 redirects to the provider** (start) or **302 to the web frontend** (callback). An API-only client (mobile app, third-party) cannot follow these — they expect JSON.

The comment at `SocialAuthController.php:70-71` acknowledges this: *"Both are navigations, not API calls, so they answer with a 302 rather than JSON."*

**But:** They live under `/api/`. An API contract should not require a browser.

**Recommendation:**
- Move browser-only endpoints to `/web/auth/social/...` or a non-`/api` prefix.
- For API clients, provide a JSON `start` that returns `{ authorization_url, state }` and let the client open the URL in a system browser / ASWebAuthenticationSession.
- Keep `callback` as a web route; the exchange endpoint (`POST /api/auth/social/exchange`) is already JSON and correct.

---

### 7. Booking Creation Uses `lockForUpdate()` But No Idempotency Key — Retries Can Double-Book

**Severity:** Medium  
**Location:** `BookingController.php:88-154`

The `store()` method:
1. Locks the listing row: `lockForUpdate()` at line 91
2. Checks for conflict with `findConflict(..., lock: true)` at line 106-111 (also locks)
3. Creates the booking

**Gap:** No idempotency key (e.g., `Idempotency-Key` header) is accepted or checked. If the client retries the request (network timeout, 5xx), the transaction runs again. The conflict check *will* find the booking just created (status `confirmed`) and return 409 — **but only if the first request committed**. If the first request is still in-flight, the second may also pass the check and create a duplicate.

**Evidence:** The `findConflict` at line 241-253 filters `status IN ('pending', 'confirmed')`. A booking created in a parallel transaction with `lockForUpdate` will be visible *after* commit. Without a unique constraint on `(rent_personal_id, check_in, check_out, renter_id)` or an idempotency key, a race window exists.

**Recommendation:**
- Add a unique database index: `(rent_personal_id, check_in, check_out, renter_id)` where status in ('pending','confirmed').
- Accept `Idempotency-Key` header; store it on the booking or a separate table; return 409 if replayed with same key.
- Document the retry contract: "Safe to retry with same idempotency key; without it, duplicates are possible."

---

### 8. `UserResource` Exposes `role_id` (Internal FK) in All Responses

**Severity:** Low  
**Location:** `UserResource.php:84-85`

```php
'role' => $this->role->slug ?? 'user',
'role_id' => $this->role_id,
```

`role_id` is a surrogate key with no meaning to the client. The `role` slug is the stable identifier. Exposing `role_id` leaks schema internals and couples clients to the database.

**Recommendation:** Remove `role_id` from the resource. Keep only `role` (slug).

---

### 9. `per_page` Clamp Inconsistent: 50 for Listings, 100 for `limit` Param, 12 Default

**Severity:** Low  
**Locations:**
- `SaleController.php:42-50` — `limit` clamped 1-100; `per_page` clamped 1-50, default 12
- `RentPersonalController.php:41-50` — same
- `RentBusinessController.php:40-49` — same
- `UserProfileController.php:119-120` — `per_page` clamped 1-50, default 12
- `FavouriteController.php:189` — `per_page` clamped 1-50, default 12
- `RatingController.php:142-143` — `per_page` clamped 1-50, default 10
- `BookingController.php:174` — hardcoded `paginate(10)` (no clamp)

**Observation:** Three different defaults (12, 10), two different max clamps (50, 100), and one endpoint with no clamp. The `limit` parameter (non-paginated) allows up to 100, which is a DoS vector if abused.

**Recommendation:**
- Standardize: `per_page` default 20, max 50 everywhere.
- Remove `limit` parameter or align its clamp with `per_page`.
- Add a `PaginationConfig` value object or config file to enforce consistency.

---

### 10. No `ETag`/`If-None-Match` or `Last-Modified` for Cacheable GET Endpoints

**Severity:** Low  
**Scope:** All public GET endpoints (`/sales`, `/rent-personal`, `/rent-business`, `/users/{id}/listings`, `/users/{id}/profile`, `/my-bookings`, `/host-bookings`, `/favourites`, etc.)

**Observation:** No conditional request headers are emitted or honored. Clients cannot cache safely; every request hits the application and database.

**Recommendation:**
- Add `ETag` (hash of response body or `updated_at` + `id`) to collection and single-resource responses.
- Honor `If-None-Match` / `If-Modified-Since` with 304.
- Start with high-traffic public endpoints (`/sales`, `/rent-personal`, `/rent-business`).

---

## Versioning & Breaking Changes Assessment

| Aspect | Status | Risk |
|--------|--------|------|
| URL versioning | ❌ Absent | Critical — no migration path |
| Feature flag for social auth | ✅ Present (`providers->offered()`) | Low — only gates reachability |
| Additive-only changes documented | ❌ No | Medium — no policy |
| Deprecation headers (`Sunset`, `Deprecation`) | ❌ No | Medium |
| Changelog / version manifest | ❌ No | Medium |

**Social auth feature flag:** At `SocialAuthController.php:57-61`, `index()` returns `$this->providers->offered()`. When empty, clients hide buttons. This is a *runtime* flag, not a versioning mechanism. It prevents 404s on disabled providers but does not protect against contract changes.

---

## Idempotency & Safety Assessment

| Endpoint | Idempotency Key | Race Protection | Token Revocation on Credential Change |
|----------|-----------------|-----------------|---------------------------------------|
| `POST /bookings` | ❌ No | `lockForUpdate()` on listing + conflict check | N/A |
| `POST /auth/social/exchange` | ❌ No | Exchange code is single-use, hashed, 2-min TTL (`AccountResolver::issueExchangeCode`) | N/A |
| `POST /auth/password/reset` | ❌ No | Laravel's token is single-use | ✅ Revokes all tokens (`PasswordResetController.php:80-82`) |
| `POST /auth/password/set` | ❌ No | N/A (authenticated) | ✅ Revokes all tokens (`SetPasswordController.php:68-70`) |
| `POST /auth/social/{provider}/link` | ❌ No | State token single-use, bound to user | N/A |
| `DELETE /auth/social/{provider}/link` | ❌ No | N/A | N/A |

**Key finding:** Only password reset/set revoke tokens. Social exchange codes are single-use by design (hashed, deleted on redeem). Booking creation has a race window without a unique constraint or idempotency key.

---

## Rate Limiting Headers — Verification Needed

| Limiter | Key | Limit | Headers Expected? |
|---------|-----|-------|-------------------|
| `login` | `ip|email` | 5/min | Yes (named limiter) |
| `register` | `ip` | 3/min | Yes |
| `profile-update` | `user:{id}` | 10/min | Yes |
| `email-verification` | `user:{id}` | 3/min | Yes |
| `email-verification-confirm` | `ip` | 10/min | Yes |
| `password-forgot` | `ip|email` | 3/min | Yes |
| `password-reset` | `ip` | 5/min | Yes |
| `social-auth-start` | `ip` | 20/min | Yes |
| `social-auth-callback` | `ip|provider` | 30/min | Yes |
| `social-auth-exchange` | `ip` | 10/min | Yes |
| `password-set` | `user:{id}` | 5/min | Yes |
| `social-auth-manage` | `user:{id}` | 10/min | Yes |
| Public listings (`throttle:300,1`) | `ip` | 300/min | **Unknown** — string limiter |

**Action required:** Run `curl -i` against each endpoint and verify `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After` (on 429). The public `throttle:300,1` at `routes/api.php:26` is a string-based limiter; Laravel may not emit headers for it.

---

## Positive Observations (What Works Well)

1. **Resource gating via `withContact()` / `withoutSensitive()`** — `UserResource.php:11-25` cleanly separates public vs. self/admin views. Used correctly in `AuthController.php:70`, `UserProfileController.php:68`, `BookingController.php:306-322`.

2. **Explicit field whitelists in `formatBooking()`** — `BookingController.php:274-325` uses `includePayout`, `includeRenter`, `includeListing` flags with inline whitelists. No accidental leakage of `email`, `phone_number`, or `payment_intent_id`.

3. **Authorization via Policies + Gates** — `SaleController.php:87,126,141` uses `Gate::authorize('create/update/delete', $model)`. Policies exist (`SalePolicy`, `RentPersonalPolicy`, `RentBusinessPolicy`).

4. **Validation requests are focused** — `StoreRatingRequest.php:22-24` explicitly documents that `rater_id`, `host_id`, `booking_id` are *server-derived*, not client input.

5. **Password reset/set both revoke all tokens** — `PasswordResetController.php:80-82`, `SetPasswordController.php:68-70`. Prevents session fixation after credential change.

6. **Social auth state tokens are hashed, single-use, short TTL** — `SocialState` service (referenced in `SocialAuthController.php:49,72,108,180`). PKCE used for non-Apple providers.

7. **Image upload verification** — `PropertyPhotoController.php:109-133`, `ProfilePictureController.php:64-82` verify MIME + decode as image before processing. Strips EXIF.

8. **No mass assignment on sensitive fields** — `AuthController.php:55` sets `password_set_at` directly (not via `fill()`). `UserResource` gates `has_password`, `linked_providers` behind `withContact()`.

---

## Recommended Action Order

1. **P0** — Add `/api/v1/` prefix; define versioning policy.
2. **P0** — Unify error envelope; add global exception renderer.
3. **P1** — Verify rate limit headers on all limiters; fix public `throttle:300,1`.
4. **P1** — Add unique constraint on bookings + idempotency key support.
5. **P2** — Migrate public listings to cursor pagination.
6. **P2** — Extract `ListingNormalizer` to deduplicate `AllMyPropertiesController` / `UserProfileController`.
7. **P3** — Move social `start`/`callback` out of `/api/` or add JSON mode.
8. **P3** — Standardize `per_page` defaults/clamps; remove `limit` or align.
9. **P4** — Remove `role_id` from `UserResource`.
10. **P4** — Add `ETag`/`Last-Modified` to cacheable GET endpoints.

---

## Files Cited

- `backend/routes/api.php`
- `backend/app/Http/Controllers/Api/AuthController.php`
- `backend/app/Http/Controllers/Api/SaleController.php`
- `backend/app/Http/Controllers/Api/RentPersonalController.php`
- `backend/app/Http/Controllers/Api/RentBusinessController.php`
- `backend/app/Http/Controllers/Api/BookingController.php`
- `backend/app/Http/Controllers/Api/SocialAuthController.php`
- `backend/app/Http/Controllers/Api/UserProfileController.php`
- `backend/app/Http/Controllers/Api/AllMyPropertiesController.php`
- `backend/app/Http/Controllers/Api/PasswordResetController.php`
- `backend/app/Http/Controllers/Api/EmailVerificationController.php`
- `backend/app/Http/Controllers/Api/FavouriteController.php`
- `backend/app/Http/Controllers/Api/RatingController.php`
- `backend/app/Http/Controllers/Api/PropertyPhotoController.php`
- `backend/app/Http/Controllers/Api/ProfilePictureController.php`
- `backend/app/Http/Controllers/Api/SetPasswordController.php`
- `backend/app/Http/Resources/UserResource.php`
- `backend/app/Http/Resources/SaleResource.php`
- `backend/app/Http/Resources/RentPersonalResource.php`
- `backend/app/Http/Resources/RentBusinessResource.php`
- `backend/app/Http/Requests/StoreSaleRequest.php`
- `backend/app/Http/Requests/RegisterationRequest.php`
- `backend/app/Http/Requests/LoginRequest.php`
- `backend/app/Http/Requests/SetPasswordRequest.php`
- `backend/app/Http/Requests/UpdateProfileRequest.php`
- `backend/app/Http/Requests/StoreRatingRequest.php`
- `backend/app/Http/Requests/StoreRentPersonalRequest.php`
- `backend/app/Http/Requests/StoreRentBusinessRequest.php`
- `backend/app/Http/Requests/UpdateRentPersonalRequest.php`
- `backend/app/Http/Requests/UpdateRentBusinessRequest.php`
- `backend/app/Http/Requests/UpdateSaleRequest.php`
- `backend/app/Providers/AppServiceProvider.php`
- `backend/bootstrap/app.php`
- `backend/app/Exceptions/SocialAuthException.php`