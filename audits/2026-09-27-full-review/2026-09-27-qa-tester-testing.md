# Backend Test Suite Audit — 2026-09-27

**Scope:** `backend/tests/` (Feature + Unit), `backend/phpunit.xml`, `SKILLS.md` lessons
**Suite result:** 170 tests, 602 assertions, all passing (4.1s)

---

## Summary Table

| # | Finding | Severity | Location |
|---|---------|----------|----------|
| 1 | **Vacuous assertion pattern**: `data_get($body, 'data.user.has_password')` on `/listings` endpoint — path does not exist; test guarded by `$this->assertNotEmpty($response->json('data'))` but body-level check is the real fix | High (known, fixed in SetPasswordTest) | `tests/Feature/SetPasswordTest.php:234-258` |
| 2 | **Vacuous assertion pattern**: `??` vs `array_key_exists` for redacted fields — `data_get($body, 'data.user.has_password', '<absent>')` treats `null` as absent | Medium | `tests/Feature/SetPasswordTest.php:331-335` |
| 3 | **ExtraUsersSeeder not regression-tested** — shares cleanup logic with DemoSeeder but no idempotency test; cannot run in isolation (expects `user2@awa.com`/`user3@awa.com` not created by current seeders) | Medium | `ROADMAP.md:109-111` |
| 4 | **No frontend tests** (web React + Vite, mobile Ionic + Capacitor) — 0 tests, 0 assertions | High | `frontend/react/`, `frontend/ionic-react/` |
| 5 | **No E2E tests** — no Cypress, Playwright, or Dusk | High | — |
| 6 | **Mutation testing not automated** — documented in SKILLS.md as manual practice only | Medium | `SKILLS.md:62-96` |
| 7 | **Unit test coverage is effectively zero** — only `ExampleTest::test_that_true_is_true()` | Medium | `tests/Unit/ExampleTest.php:12-15` |
| 8 | **Test hermeticity fixed but fragile** — `phpunit.xml` pins all social auth keys with `force="true"`, but any new env var must be manually added | Low (process risk) | `backend/phpunit.xml:44-52` |
| 9 | **`ExampleTest` in Feature mixes validation tests with a trivial homepage check** — `test_the_application_returns_a_successful_response` asserts only 200 on `/` | Low | `tests/Feature/ExampleTest.php:17-22` |
| 10 | **`ForceHttpsTest` uses `$this->app->detectEnvironment()` override** — tests middleware behaviour but does not exercise the actual `TrustProxies` / `ForceHttps` middleware stack | Low | `tests/Feature/ForceHttpsTest.php:11,20,28,36,44,52` |

---

## Detail

### 1. Vacuous Assertion: Wrong Response Shape on `/listings` Endpoint

**File:** `tests/Feature/SetPasswordTest.php:234-258`

The test `test_the_public_listings_endpoint_does_not_leak_the_password_flag` originally asserted:

```php
$this->assertFalse(data_get($body, 'data.user.has_password'));
```

But `GET /api/users/{id}/listings` returns a **list of listings with a nested `host` object** — there is no `data.user` at all. `data_get()` returned the default `'<absent>'` (falsy), so the assertion passed against a body that never contained the key.

**How it was caught:** Documented in `SKILLS.md:13-58` — the author mutated the code and watched the test fail to prove the vacuity.

**Current state:** The test now guards with `$this->assertNotEmpty($response->json('data'))` (line 248) and asserts on the serialised body:

```php
$this->assertStringNotContainsString('has_password', $body);
$this->assertStringNotContainsString('linked_providers', $body);
$this->assertStringNotContainsString('password_set_at', $body);
```

**Verdict:** Fixed in this test, but the pattern (`data_get` on a path that may not exist) is a recurring trap. The body-level `assertStringNotContainsString` is the robust form; the dotted-path form should be avoided for security assertions.

---

### 2. Vacuous Assertion: `??` vs `array_key_exists` for Redacted Fields

**File:** `tests/Feature/SetPasswordTest.php:331-335`

```php
$this->assertContains(
    data_get($body, 'data.user.has_password', '<absent>'),
    [null, '<absent>'],
    'a third party can see whether this account has a password'
);
```

`data_get(..., '<absent>')` returns `'<absent>'` for both a missing key **and** a key whose value is `null`. A correctly-redacted field (present but `null`) is indistinguishable from an absent field. The test in `test_a_linked_provider_is_visible_to_its_owner_and_to_no_one_else` (lines 295-303) correctly uses `array_key_exists`:

```php
foreach (['linked_providers', 'has_password'] as $field) {
    $this->assertTrue(
        array_key_exists($field, $seen),
        "expected {$field} to be present-but-null, not absent"
    );
    $this->assertNull($seen[$field], ...);
}
```

**Verdict:** The `test_another_signed_in_user_does_not_see_the_password_flag` test (line 331) uses the weaker form. It should be rewritten to use `array_key_exists` + `assertNull` to distinguish "redacted" from "missing".

---

### 3. ExtraUsersSeeder Not Regression-Tested

**Reference:** `ROADMAP.md:109-111`

> `ExtraUsersSeeder` shares the same cleanup logic but is **not yet regression-tested**: it also expects `user2@awa.com` / `user3@awa.com`, which the current seeders do not create, so it cannot run in isolation yet.

`DemoSeederIdempotencyTest` (lines 20-30) runs `DatabaseSeeder::class` twice and asserts no duplication or orphans. `ExtraUsersSeeder` is not exercised by any test. If its cleanup logic diverges or breaks, there is no signal.

**Recommendation:** Add `ExtraUsersSeederIdempotencyTest` mirroring `DemoSeederIdempotencyTest`, or extend the existing test to run both seeders in sequence.

---

### 4. No Frontend Tests (Web or Mobile)

**Web:** `frontend/react/` — React 19 + Vite, 0 tests
**Mobile:** `frontend/ionic-react/` — Ionic React 9 + Capacitor 8, 0 tests

No unit, integration, or component tests exist for either frontend. Critical paths (social auth buttons, callback landing page, set-password flow, connected accounts UI, profile forms, listing CRUD, booking flows) are untested.

**Risk:** The web `SocialAuthCallbackPage` (redeems single-use code over XHR, scrubs query, guards against StrictMode double-exchange) and `ConnectedAccounts` (link/unlink, set-password prompt) have no automated verification.

---

### 5. No E2E Tests

No Cypress, Playwright, Laravel Dusk, or equivalent. Critical user journeys (registration → email verification → login → listing create → booking → rating) have no end-to-end coverage.

---

### 6. Mutation Testing Not Automated

**SKILLS.md:62-96** documents mutation testing as a **manual practice**:

> A test that has never been seen to fail is a rumour. Break the code deliberately and check the test notices.

Worked example: relaxing the Apple key check from "is it a P-256 EC key" to "is it an EC key" — **all 23 tests still passed** because the only "wrong key" fixture was RSA (which already fails the EC check). A P-384 key would have sailed through. The fix was generating a P-384 fixture (`openssl ecparam -name secp384r1 -genkey -noout -out tests/Fixtures/ec_p384_key.pem`).

**Current state:** No infection.php, no CI step, no automated mutation runs. The practice is documented but not enforced.

**Unobservable mutations documented (SKILLS.md:88-94):**
- Dropping `->unique()` from `linkedProviders()` — a user cannot hold two rows for one provider, so no input reaches it
- Adding a field to `publicIdentifiers()` — that helper is not what builds the public `host` object (the controller hand-builds it), so the mutation touches dead code

These should remain documented as "cannot be caught by tests" rather than papered over.

---

### 7. Unit Test Coverage Effectively Zero

**File:** `tests/Unit/ExampleTest.php:12-15`

```php
public function test_that_true_is_true(): void
{
    $this->assertTrue(true);
}
```

One test, one assertion. No domain logic, no service classes, no rules, no models tested in isolation.

**Feature tests** (`tests/Feature/ExampleTest.php`) contain 4 tests but 2 are validation tests for `StoreSaleRequest`/`UpdateSaleRequest` — these are request-class tests, not unit tests.

---

### 8. Test Hermeticity: Fixed but Fragile

**File:** `backend/phpunit.xml:44-52`

All social auth env vars are pinned with `force="true"`:

```xml
<env name="SOCIAL_AUTH_ENABLED" value="false" force="true"/>
<env name="SOCIAL_AUTH_GOOGLE_CLIENT_SECRET" value="" force="true"/>
...
<env name="SOCIAL_AUTH_APPLE_PRIVATE_KEY" value="" force="true"/>
```

**Why this matters (SKILLS.md:100-122):** Without these, configuring Google for real caused **five tests to fail on the developer's machine** while passing in CI (which has no credentials). A suite that passes only because the developer's machine is clean is a broken signal.

**Fragility:** Any new env var introduced by a feature must be manually added to `phpunit.xml` with `force="true"`. There is no automated check that all `env()` calls in config files are pinned.

**Mitigation in place:** `test_the_committed_env_example_ships_no_real_social_credentials` (SocialAuthConfigTest:253-273) reads `.env.example` directly — the file that actually ships — rather than trusting runtime config (which phpunit.xml pins).

---

### 9. ExampleTest Mixes Trivial and Real Tests

**File:** `tests/Feature/ExampleTest.php`

- `test_the_application_returns_a_successful_response` (line 17-22): asserts only `$response->assertStatus(200)` on `/` — vacuous, tests nothing
- `test_image_extensions_are_derived_from_supported_mime_types` (line 24-36): real unit test for `ImageProcessingService`
- `test_sale_creation_requires_bounded_location_data` (line 38-84): validation tests for `StoreSaleRequest`
- `test_sale_updates_reject_partial_or_out_of_range_coordinates` (line 86-107): validation tests for `UpdateSaleRequest`

**Recommendation:** Move the validation tests to a dedicated `SaleRequestValidationTest`; delete or replace the homepage test with a meaningful contract test.

---

### 10. ForceHttpsTest Does Not Exercise Middleware Stack

**File:** `tests/Feature/ForceHttpsTest.php`

Tests override `$this->app->detectEnvironment()` and make requests, but the `ForceHttps` middleware (likely in `app/Http/Middleware/ForceHttps.php`) reads the request's `isSecure()` which depends on trusted proxies. The tests do not verify the actual middleware chain — they test the environment detection logic only.

---

## Edge Cases Covered (Verified)

The suite **does** cover an extensive set of security-relevant edge cases. These are well-tested and not gaps:

| Area | Edge Cases Covered (test names) |
|------|--------------------------------|
| **Social auth state** | tamper, expiry, provider-mismatch, unknown provider, garbage, disabled-after-mint |
| **Social auth tokens** | wrong signing key (RSA vs EC), wrong audience, nonce mismatch, subject mismatch (id_token vs userinfo), expired token, missing access_token, empty code, empty JWKS |
| **Social auth emails** | unverified email (boolean `false` and string `"true"` both rejected), case-insensitive collision, lowercase normalisation |
| **Account security** | generic phone error (no enumeration), fingerprint audit (SHA-256 only), throttle (10/min), hash-only storage, single-use, expiry, forged signature, identical forgot responses, token revocation (all tokens), weak password, invalid token, email_verified exposure, browser redirects |
| **Validation (Finding K)** | 18/18 probes: bedrooms (TINYINT 127), bathrooms (WholeOrHalf: 1.3/1.7 rejected, 2.5 accepted), price (DECIMAL 99999999.99), area (UINT 4294967295), roommates, floors, apartments, sales.type required |
| **DemoSeeder idempotency** | Runs twice, asserts identical dependent counts + zero orphans (photos, amenities, favourites, ratings) |
| **Impersonation** | permission gate, self/equal-role rejection, 4h JWT+DB expiry, revocation, audit without PII, normal login unaffected |
| **Social auth preflight** | 23 tests: wrong key type (RSA), wrong curve (P-384), truncated key, lost newlines, base64 not PEM, file path, cached config warning, secret non-leakage |

---

## Gaps Not Yet Addressed

| Gap | Impact | Effort |
|-----|--------|--------|
| ExtraUsersSeeder idempotency test | Seeder regression undetected | Low (mirror DemoSeederIdempotencyTest) |
| Frontend unit/component tests (web) | Social auth UI, forms, listings untested | Medium (Vitest + React Testing Library) |
| Frontend unit/component tests (mobile) | Ionic components, Capacitor plugins untested | Medium (Vitest + Ionic Testing) |
| E2E tests | Critical journeys untested | High (Playwright or Cypress) |
| Mutation testing automation | Tests not proven to fail | Medium (Infection + CI) |
| Unit tests for services/rules | Domain logic only tested via HTTP | Medium (extract from Feature tests) |
| `phpunit.xml` env var drift detection | New env vars unpinned silently | Low (custom check or `phpunit --check-env`) |

---

## Recommendations (Priority Order)

1. **Add `ExtraUsersSeederIdempotencyTest`** — 30 min, closes a known seeder gap
2. **Rewrite `test_another_signed_in_user_does_not_see_the_password_flag`** to use `array_key_exists` + `assertNull` — 10 min, fixes vacuous assertion pattern
3. **Set up Vitest** for both frontend apps — start with `SocialAuthButtons`, `SocialAuthCallbackPage`, `ConnectedAccounts`, `SetPasswordPage`
4. **Add Playwright E2E** for registration → verification → login → listing create → booking
5. **Add Infection (mutation testing) to CI** — start with social auth verification services (highest security value)
6. **Extract unit tests** from `ExampleTest` validation tests into `SaleRequestValidationTest`
7. **Add a `phpunit.xml` drift check** — script that greps `env(` in `config/*.php` and verifies each is pinned with `force="true"`

---

## Evidence Commands

```bash
# Suite count
cd /home/admin/AGY/ard-w-aqar/backend && ./vendor/bin/phpunit --list-tests 2>&1 | grep -c '^ - Tests'
# → 170

cd /home/admin/AGY/ard-w-aqar/backend && ./vendor/bin/phpunit 2>&1 | tail -1
# → Tests: 170, Assertions: 602

# Vacuous assertion pattern locations
grep -n "data_get.*has_password" /home/admin/AGY/ard-w-aqar/backend/tests/Feature/SetPasswordTest.php
# → 246 (fixed), 331 (weak form)

grep -n "array_key_exists" /home/admin/AGY/ard-w-aqar/backend/tests/Feature/SetPasswordTest.php
# → 296 (correct form)

# ExtraUsersSeeder reference
grep -n "ExtraUsersSeeder" /home/admin/AGY/ROADMAP.md
# → 103, 109, 110

# Frontend test directories (empty)
ls /home/admin/AGY/frontend/react/tests 2>/dev/null || echo "none"
ls /home/admin/AGY/frontend/ionic-react/tests 2>/dev/null || echo "none"

# phpunit.xml env pins
grep 'force="true"' /home/admin/AGY/ard-w-aqar/backend/phpunit.xml
# → 21 lines (all social auth + core)
```

---

**Audit written by:** qa-tester agent
**Date:** 2026-09-27
**File:** `audits/2026-09-27-qa-tester-testing.md`