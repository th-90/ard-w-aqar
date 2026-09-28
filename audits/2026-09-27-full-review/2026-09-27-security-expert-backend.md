# Security Audit — ard-w-aqar Backend (Laravel)

**Date:** 2026-09-27  
**Scope:** Full backend audit — authentication, authorization, input validation, data exposure, rate limiting, and infrastructure hardening  
**Auditor:** security-expert agent

---

## Summary

| # | Severity | Area | Finding |
|---|----------|------|---------|
| 1 | **High** | AuthZ | Impersonation token returned in response body; no revocation endpoint for admin to kill active impersonation sessions |
| 2 | **High** | AuthZ | `support` role can update any listing but **cannot create/delete** — inconsistent with "support" semantics; no audit log for support modifications |
| 3 | **Medium** | AuthN | Passport personal access tokens: 24h TTL with **no refresh token rotation**; stolen token valid for full window |
| 4 | **Medium** | Data Exposure | Public `/users/{id}/listings` returns `host` object with `first_name`, `last_name`, `profile_picture_url` — acceptable, but `UserResource::withoutSensitive()` still includes `role` and `role_id` on public reads |
| 5 | **Medium** | Input Validation | `video_url` validation allows `youtube.com/live/...` and `youtube.com/vi/...` paths — broader than documented "watch/embed/shorts" |
| 6 | **Low** | Rate Limiting | `social-auth-start` (20/min/IP) and `social-auth-callback` (30/min/IP+provider) are generous for unauthenticated endpoints that hit external providers |
| 7 | **Low** | Config | `APP_DEBUG=false` default in `config/app.php:42` but `.env.example` sets `APP_DEBUG=false` — correct, but no runtime assertion in production boot |
| 8 | **Low** | File Upload | Property photos accept `heic/heif` MIME types but `ImageProcessingService::extensionForMimeType` maps them to `heic`/`heif` extensions — GD driver cannot process HEIC; fallback to raw upload stores unprocessed file |
| 9 | **Info** | AuthZ | Role hierarchy enforced in impersonation, role editing, and user deletion — consistent and tested |
| 10 | **Info** | AuthN | Social auth: no provider tokens stored; state encrypted with APP_KEY; PKCE for Google; JWKS verification with cache rotation; exchange codes single-use, hashed, 2-min TTL |
| 11 | **Info** | Data Exposure | Email verification tokens stored as SHA-256 only, single-use, signed URLs, 60-min TTL; password reset revokes all tokens on success |
| 12 | **Info** | Injection | All queries via Eloquent; Form Requests validate all input; custom rules for YouTube URL and bathroom values |

---

## Detail

### 1. Impersonation Token Returned in Response Body; No Admin Revocation Endpoint

**Severity:** High  
**Location:** `app/Http/Controllers/Api/AuthController.php:253-258`, `routes/api.php:209`

**Path:**  
An authenticated `super_admin` calls `POST /api/admin/impersonate/{userId}` → receives a bearer token in the JSON response body (`token` field). The token is also logged via `Log::info` (line 247-251) with `audit_id`, `impersonator_id`, `target_user_id` — **not the token itself**, which is correct. However, the token travels over HTTPS in the response body and may be captured in browser dev tools, proxy logs, or client-side logging.

**Impact:**  
If the impersonator's session is compromised (XSS, malicious browser extension, shoulder surfing), the attacker gains a valid 4-hour impersonation token for the target user. There is **no endpoint for an admin to list or revoke active impersonation tokens** — only the impersonator can revoke their own via `POST /api/auth/logout` (which revokes *their* token, not the impersonation token). The `ImpersonationAudit` record stores the `access_token_id` but no API exposes it for revocation.

**Reproduction:**
```bash
# As super_admin
curl -X POST -H "Authorization: Bearer <super_admin_token>" \
  https://api.example.test/api/admin/impersonate/123
# Response includes: {"token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9...", "expires_at": "..."}
```

**Recommended Fix:**  
- Do not return the token in the response body. Instead, issue a **short-lived, one-time exchange code** (like the social auth flow) that the admin client redeems via a separate endpoint. This keeps the token out of browser history, dev tools, and proxy logs.
- Add `DELETE /api/admin/impersonate/{auditId}` for admins to revoke active impersonation sessions, checking `users.impersonate_admin` permission.
- Consider binding impersonation tokens to the impersonator's IP or user-agent (with graceful degradation for mobile).

---

### 2. Support Role Can Update Any Listing But Cannot Create/Delete; No Audit Log

**Severity:** High  
**Location:** `database/seeders/RolePermissionSeeder.php:109-116`, `app/Policies/SalePolicy.php:50-53`, `app/Policies/RentPersonalPolicy.php:50-53`, `app/Policies/RentBusinessPolicy.php:50-53`

**Path:**  
The `support` role has `sales.update`, `rent_personal.update`, `rent_business.update` permissions but **not** `create` or `delete`. Policies allow support to update any listing (`$user->role->slug === 'support' && $user->hasPermission('...update')` → `true`). No audit log is written when support modifies a listing.

**Impact:**  
A support agent can silently modify any user's listing (price, description, location, video URL) without leaving an audit trail. This is a **privilege escalation path** if a support account is compromised. The asymmetry (update but not create/delete) is also confusing — if support is trusted to edit, why not create? If not trusted to create, why trusted to edit?

**Reproduction:**
```bash
# As support user
curl -X PUT -H "Authorization: Bearer <support_token>" \
  -d '{"price": 1}' \
  https://api.example.test/api/sales/999
# Succeeds even though support does not own sale 999
```

**Recommended Fix:**  
- Add an audit log entry (new `listing_audits` table or extend `ImpersonationAudit` pattern) for every support-initiated update, recording: `actor_id`, `target_listing_type`, `target_listing_id`, `changes_json`, `ip`, `user_agent`.
- Re-evaluate whether `support` should have `update` on all listings. Consider restricting to `view` only, or requiring a `support.ticket_id` reference for each modification.
- If `update` is required, grant `create` and `delete` for consistency, or document the rationale explicitly in the seeder comments.

---

### 3. Passport Personal Access Tokens: 24h TTL, No Refresh Rotation

**Severity:** Medium  
**Location:** `app/Providers/AppServiceProvider.php:33-38`

**Path:**  
`Passport::personalAccessTokensExpireIn(now()->addHours(24))` and `Passport::tokensExpireIn(now()->addHours(24))` set a 24-hour expiry for all tokens. The login endpoint (`AuthController.php:89`) uses `createToken()` which issues a **personal access token**. There is **no refresh token flow** — clients must re-authenticate with email/password when the token expires (handled by a 401 interceptor on the frontend).

**Impact:**  
A stolen access token is valid for up to 24 hours. No automatic rotation, no token binding to device/IP, no way to detect concurrent use from different locations. The 401 interceptor mitigates UX impact but does not reduce the attack window.

**Reproduction:**  
Steal a token (e.g., via XSS on the frontend, or compromised client device) → use it for up to 24 hours from issuance.

**Recommended Fix:**  
- Reduce TTL to **1–2 hours** for personal access tokens. The frontend already handles 401 → re-login.
- Implement a **refresh token flow** (Passport supports `password` grant with refresh tokens) so short-lived access tokens (15–30 min) can be rotated without user interaction.
- Add optional **token binding**: store `user_agent` hash and/or IP prefix on token creation; reject if mismatch (configurable per environment).
- Add a `GET /api/auth/tokens` endpoint so users can see and revoke their own active sessions.

---

### 4. Public `/users/{id}/listings` Returns `host` Object with PII-Adjacent Fields

**Severity:** Medium  
**Location:** `app/Http/Controllers/Api/UserProfileController.php:223-230`, `236-242`, `294-300`, `332-338`

**Path:**  
The public listings endpoint (`GET /api/users/{id}/listings`, no auth required) returns each listing with a `host` object containing `id`, `first_name`, `last_name`, `profile_picture_url`. This is by design (the host's name and photo are part of the listing card). However, `UserResource::withoutSensitive()` (used at line 68 for the profile endpoint) still includes `role` and `role_id` on public reads.

**Impact:**  
Low direct risk — names and profile photos are intended to be public for hosts. But `role` and `role_id` leak internal privilege information (e.g., reveals if a host is also an `admin` or `support` account). An attacker can enumerate all users with listings and map role distribution.

**Reproduction:**
```bash
curl https://api.example.test/api/users/1/listings
# Response includes: "host": {"id": 1, "first_name": "John", "last_name": "Doe", "profile_picture_url": "..."}
# And on the profile endpoint: "role": "admin", "role_id": 4
```

**Recommended Fix:**  
- In `UserResource::publicIdentifiers()` (line 41-60), **exclude `role` and `role_id`** — they are not needed for the public host card.
- Keep `role`/`role_id` only in `toArray()` when `withContact()` is called (i.e., for the authenticated user or admin viewers).

---

### 5. YouTube URL Rule Allows Broader Paths Than Documented

**Severity:** Medium  
**Location:** `app/Rules/YouTubeUrl.php:42-49`

**Path:**  
The `YouTubeUrl` rule accepts paths matching `/(embed|shorts|live|vi)/<id>` (line 45) in addition to `/watch?v=<id>` and `youtu.be/<id>`. The comment (lines 9-11) says only `watch`, `embed`, `shorts` are allowed — `live` and `vi` are undocumented extensions.

**Impact:**  
`youtube.com/live/<id>` and `youtube.com/vi/<id>` are valid YouTube URLs but may not be intended for property tour videos. `vi/` is an internal thumbnail endpoint; `live/` is for live streams. Accepting them expands the attack surface for URL validation bypasses (e.g., if YouTube changes `live/` behavior).

**Reproduction:**
```php
// These pass validation but may not be intended:
'video_url' => 'https://youtube.com/live/abc123'
'video_url' => 'https://youtube.com/vi/abc123'
```

**Recommended Fix:**  
- Restrict to documented paths: `watch`, `embed`, `shorts` only. Remove `live` and `vi` from the regex at line 45.
- Update the comment to match the implementation, or update the implementation to match the comment.

---

### 6. Social Auth Start/Callback Rate Limits Are Generous for Unauthenticated Endpoints

**Severity:** Low  
**Location:** `app/Providers/AppServiceProvider.php:86-96`

**Path:**  
`social-auth-start`: 20/min/IP. `social-auth-callback`: 30/min/IP+provider. Both are unauthenticated and trigger outbound HTTP requests to Google/Apple.

**Impact:**  
An attacker can burn the target's IP quota (20 start requests/min, 30 callbacks/min) causing legitimate users on the same NAT to be rate limited. More critically, each `start` request generates a new encrypted state token (stored only client-side), and each `callback` attempt hits the provider's token endpoint — this could be used to amplify requests against Google/Apple (though the provider's own rate limits would apply).

**Recommended Fix:**  
- Reduce `social-auth-start` to **10/min/IP** (sufficient for legitimate use: a user clicks "Sign in with Google" once per session).
- Reduce `social-auth-callback` to **10/min/IP+provider**.
- Consider adding a **per-session nonce** (stored in a short-lived cache) so a `start` request consumes a slot that the corresponding `callback` must present, preventing unbounded callback attempts without a prior `start`.

---

### 7. No Runtime Assertion That `APP_DEBUG=false` in Production

**Severity:** Low  
**Location:** `config/app.php:42`, `.env.example:4`

**Path:**  
`config/app.php:42` sets `'debug' => (bool) env('APP_DEBUG', false)`. `.env.example` has `APP_DEBUG=false`. However, there is **no boot-time check** that throws if `APP_DEBUG=true` and `APP_ENV=production`.

**Impact:**  
If a deployment accidentally sets `APP_DEBUG=true` in production, stack traces, SQL queries, and environment details leak in error responses. Laravel's default exception handler respects `APP_DEBUG`, but a missing guard means the mistake is silent until an error occurs.

**Recommended Fix:**  
Add in `AppServiceProvider::boot()`:
```php
if (app()->environment('production') && config('app.debug')) {
    throw new \RuntimeException('APP_DEBUG must be false in production');
}
```

---

### 8. HEIC/HEIF Uploads Fall Back to Raw Unprocessed Files

**Severity:** Low  
**Location:** `app/Services/ImageProcessingService.php:101-110`, `app/Http/Controllers/Api/PropertyPhotoController.php:51-53`, `111-133`

**Path:**  
`PropertyPhotoController` accepts `heic,heif` MIME types (line 51). `ImageProcessingService::extensionForMimeType` maps them to `heic`/`heif` extensions (lines 107-108). However, the GD driver used by Intervention Image v4 **cannot decode HEIC/HEIF**. `verifyImage()` (line 93) will throw, triggering the catch block at line 115-133 which logs a warning and **falls back to storing the raw uploaded file** without EXIF stripping, resizing, or watermarking.

**Impact:**  
An attacker can upload a HEIC file containing a malicious payload (or just a large unprocessed image). The file bypasses all processing: no EXIF stripping, no resize to 800px max, no watermark, no re-encoding. The raw file is served directly to users.

**Reproduction:**
```bash
# Create a 50MB HEIC file (or a PHP script renamed to .heic with heic MIME)
curl -X POST -H "Authorization: Bearer <token>" \
  -F "type=sale" -F "id=1" -F "photos[]=@malicious.heic" \
  https://api.example.test/api/photos/upload
# File stored raw, served as-is
```

**Recommended Fix:**  
- **Remove `heic,heif` from allowed MIME types** in `PropertyPhotoController.php:51` and `ProfilePictureController.php:37` until a HEIC-capable processor (e.g., `imagick` driver or `libheif` CLI) is integrated.
- Or, reject HEIC at validation with a clear message: "HEIC/HEIF not supported; please convert to JPEG/PNG/WebP."
- If HEIC support is required, use Intervention Image v4 with the `Imagick` driver (requires `ext-imagick` and `libheif`), and add a test confirming EXIF stripping works.

---

### 9. Role Hierarchy Enforced Consistently Across Impersonation, Role Editing, User Deletion

**Severity:** Info (Positive Finding)  
**Location:** `app/Http/Controllers/Api/AuthController.php:192-207` (impersonation), `274-305` (role edit), `341-356` (user delete)

**Observation:**  
All three admin operations use the same `$roleRank` array (`user=1, support=2, admin=3, super_admin=4`) and enforce:
- Cannot act on self
- Cannot act on equal or higher role
- `admin` cannot edit/delete `super_admin`
- Only `super_admin` can promote to `super_admin`
- `super_admin` cannot change another `super_admin`'s role

Tests in `ImpersonationAuthorizationTest.php` cover all boundaries. This is a **well-implemented, defense-in-depth pattern**.

---

### 10. Social Auth: No Provider Tokens Stored; State Encrypted; PKCE; JWKS Verification

**Severity:** Info (Positive Finding)  
**Location:** `app/Services/SocialAuth/SocialState.php`, `app/Services/SocialAuth/GoogleProvider.php`, `app/Services/SocialAuth/AppleProvider.php`, `app/Services/SocialAuth/Jwks.php`, `app/Services/SocialAuth/AccountResolver.php`, `app/Services/SocialAuth/SocialAuthCodes.php`

**Observation:**  
- **No provider access/refresh tokens stored** — only the provider's `sub` (subject ID) and email are persisted in `social_accounts`.
- **State parameter** is encrypted with `APP_KEY` (Laravel's `Crypt::encryptString`), includes nonce, PKCE verifier, provider, client, link intent, and 10-min TTL. Verified on callback with `hash_equals` for provider matching.
- **PKCE (S256)** used for Google; Apple explicitly opts out (Apple rejects PKCE on web authorize) but uses `nonce` + `form_post` response mode.
- **JWKS verification** with 1-hour cache, automatic refetch on unknown `kid` (key rotation handling).
- **Exchange codes**: 64-char random, stored as SHA-256 hash only, 2-min TTL, single-use via conditional `UPDATE ... WHERE used_at IS NULL`.
- **Account resolution**: Never auto-links on email match; requires explicit link flow from authenticated session; refuses if provider identity already belongs to another account.

All flows covered by `SocialAuthFlowTest.php` (869 lines).

---

### 11. Email Verification & Password Reset: Hash-Only Storage, Single-Use, Signed Links, Token Revocation

**Severity:** Info (Positive Finding)  
**Location:** `app/Http/Controllers/Api/EmailVerificationController.php`, `app/Models/EmailVerificationToken.php`, `app/Http/Controllers/Api/PasswordResetController.php`, `tests/Feature/AccountSecurityTest.php`

**Observation:**  
- **Email verification**: 64-char random token → SHA-256 stored in `email_verification_tokens.token_hash` (unique index). Signed URL via Laravel's signed route middleware. Token deleted on verification (single-use). Expired tokens rejected. Tests confirm hash-only storage and single-use (`AccountSecurityTest.php:108-136`).
- **Password reset**: Uses Laravel's built-in `Password` broker (tokens in `password_reset_tokens` table). `forgot` returns identical response for known/unknown emails (prevents enumeration). `reset` revokes **all** user's Passport tokens on success (`PasswordResetController.php:80-82`). Tests confirm identical responses and full token revocation (`AccountSecurityTest.php:172-197`, `199-239`).

---

### 12. SQL Injection: All Queries Via Eloquent; Form Requests Validate All Input

**Severity:** Info (Positive Finding)  
**Location:** All controllers, Form Requests

**Observation:**  
- No raw SQL (`DB::raw`, `whereRaw` with user input) found in controllers.
- All mutating endpoints use Form Requests (`StoreSaleRequest`, `UpdateSaleRequest`, etc.) with explicit validation rules.
- Custom rules (`YouTubeUrl`, `WholeOrHalf`) implement `ValidationRule` interface, no `eval` or dynamic code.
- Mass assignment protected by `$fillable` on all models (`User`, `Sale`, `RentPersonal`, `RentBusiness`, `SocialAccount`, etc.).
- `User` model `$hidden` includes `password`, `remember_token`, `password_set_at`.

---

## Additional Observations (Not Findings)

### CORS Configuration
`config/cors.php:21-30` allows only:
- `http://localhost:5173`, `http://127.0.0.1:5173` (web dev)
- `http://localhost:8100`, `http://127.0.0.1:8100` (Ionic dev)
- `capacitor://localhost` (Android WebView)
- `http://localhost` (iOS WKWebView)
- Pattern `^http://192.168.\d{1,3}.\d{1,3}:(5173|8100)$` for LAN mobile testing

`supports_credentials: false` (line 53) — correct for Bearer token auth. **Production must replace dev origins with real domains before launch.**

### ForceHttps Middleware
`app/Http/Middleware/ForceHttps.php:11-17` returns **426 Upgrade Required** for non-HTTPS requests outside:
- `testing` environment
- `local` environment on `localhost`, `127.0.0.1`, `::1`, or RFC1918 private ranges (10.x, 172.16-31.x, 192.168.x)

Tested in `ForceHttpsTest.php`. Correct behavior.

### File Upload Validation
- Profile pictures: 5MB, 4000px max, `jpg/jpeg/png/webp` only, verified via `ImageProcessingService::verifyImage()` (decodes as image, checks dimensions).
- Property photos: 5MB, 4000px max, `jpg/jpeg/png/webp/heic/heif` (see Finding #8 for HEIC issue), same verification.
- Both strip EXIF via Intervention Image save at 80% quality.
- Filenames randomized: `user-{id}-{timestamp}-{random}.{ext}` or `{timestamp}-{random}.{ext}`.

### Mass Assignment Protection
All models define `$fillable`. `User` model excludes `email_verified_at`, `password_set_at`, `role_id` from `$fillable` — these are set directly in controllers/services (e.g., `AuthController.php:55`, `AccountResolver.php:213`). `SocialAccount` uses mutators to enforce provider allow-list and URL scheme.

### Error Message Leakage
- `APP_DEBUG=false` by default.
- Validation errors return field-specific messages without stack traces.
- Social auth errors always return generic `error=generic` to browser (no provider error details leaked).
- Password reset/forgot return identical messages for known/unknown emails.

---

## Recommendations Priority Order

1. **Fix Finding #1** — Impersonation token in response body; add admin revocation endpoint.
2. **Fix Finding #2** — Support role update permissions + audit logging.
3. **Fix Finding #3** — Reduce Passport token TTL; implement refresh token flow.
4. **Fix Finding #4** — Remove `role`/`role_id` from `UserResource::publicIdentifiers()`.
5. **Fix Finding #5** — Restrict YouTube URL rule to documented paths.
6. **Fix Finding #6** — Tighten social auth rate limits.
7. **Fix Finding #7** — Add production `APP_DEBUG` guard.
8. **Fix Finding #8** — Remove HEIC/HEIF from allowed upload types until processor supports them.

---

## Files Audited (Cited in This Report)

- `app/Http/Controllers/Api/AuthController.php`
- `app/Http/Controllers/Api/SaleController.php`
- `app/Http/Controllers/Api/RentPersonalController.php`
- `app/Http/Controllers/Api/RentBusinessController.php`
- `app/Http/Controllers/Api/SocialAuthController.php`
- `app/Http/Controllers/Api/EmailVerificationController.php`
- `app/Http/Controllers/Api/PasswordResetController.php`
- `app/Http/Controllers/Api/ProfilePictureController.php`
- `app/Http/Controllers/Api/PropertyPhotoController.php`
- `app/Http/Controllers/Api/UserProfileController.php`
- `app/Http/Middleware/ForceHttps.php`
- `app/Http/Requests/*.php` (10 Form Requests)
- `app/Policies/*.php` (3 Policies)
- `app/Models/User.php`, `SocialAccount.php`, `EmailVerificationToken.php`, `SocialAuthCode.php`, `ImpersonationAudit.php`, `Sale.php`, `RentPersonal.php`, `RentBusiness.php`
- `app/Rules/YouTubeUrl.php`, `WholeOrHalf.php`
- `app/Services/SocialAuth/*.php` (8 files)
- `app/Services/ImageProcessingService.php`
- `app/Providers/AppServiceProvider.php`
- `config/auth.php`, `passport.php`, `cors.php`, `sanctum.php`, `social_auth.php`, `app.php`
- `routes/api.php`
- `database/migrations/*.php` (key tables)
- `database/seeders/RolePermissionSeeder.php`
- `tests/Feature/*.php` (AccountSecurityTest, SocialAuthFlowTest, ImpersonationAuthorizationTest, ForceHttpsTest, RegistrationTest, SetPasswordTest)

---

**End of Report**