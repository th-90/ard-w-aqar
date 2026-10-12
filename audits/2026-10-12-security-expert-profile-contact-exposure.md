# Security review — PII exposure in `GET /users/{id}/profile` (contact_info)

- **Date:** 2026-10-12
- **Reviewer:** `security-expert`
- **Scope:** `backend/app/Http/Controllers/Api/UserProfileController.php` (`show`, `canViewContact`) and `backend/routes/api.php` (`GET /users/{id}/profile:150`, neighbours `:44`, `:47`)
- **Nature:** threat model of a **proposed** change. No code was edited. The decision to open contact info to any authenticated user is taken as given; this report addresses its consequences.
- **Verdict:** The change is implementable, but **not as a one-line widening of `canViewContact`**. Widened as-is it converts a profile view into a bulk PII-harvest API for every active host and renter. Ship it only with, at minimum, per-user opt-out, a dedicated rate limit, and reveal logging.

---

## Summary

| # | Severity | Finding | Location |
|---|----------|---------|----------|
| 1 | **High** | Once contact info is opened to any authenticated user, `/users/{id}/profile` becomes a bulk email+phone harvest API over every host with a listing and every renter with a completed booking; one token reads the whole active user base. | `UserProfileController.php:80-85`, `:90-103`; `routes/api.php:150` |
| 2 | **Medium** | `throttle:300,1` is keyed **per authenticated user id**, so it does not limit harvesting at all — 300 reads/min/account, `18,000/hr`, and every additional account gets a fresh bucket. | `routes/api.php:100,150`; vendor `ThrottleRequests.php:224-233`; `AppServiceProvider.php:54-56` |
| 3 | **Medium** | `phone_number` is a materially higher-risk field than email: a stable, unique, globally-correlatable identifier that unlocks smishing/SIM-swap/social engineering, while the codebase deliberately excludes it from booking payloads. | `UserProfileController.php:83`; `BookingController.php:306-310`; `UpdateProfileRequest.php:54-60` |
| 4 | **Info** | Unauthenticated access is **not** possible. Route is `Authenticate:api`; live anonymous request returns `401`. `canViewContact`'s `if (! $viewer) return false` is correct defence-in-depth. | `routes/api.php:100,150`; `UserProfileController.php:94-96` |
| 5 | **Low** | The contact gate has **zero test coverage** — no test asserts `contact_info` is null for a third party, so the current redaction can regress silently when this change lands. | `tests/Feature/SetPasswordTest.php:295` (pins `linked_providers`/`has_password` only) |
| 6 | **Low** | `show` exposes an account-existence oracle via two different 404 messages — but this is already public via `/users/{id}/listings`, so the change adds no new exposure here. | `UserProfileController.php:36-40` vs `:61-65`; `routes/api.php:47` |

---

## Threat model (established before reviewing)

**Entry points**
- `GET /users/{id}/profile` — authenticated, `auth:api` + `throttle:300,1` (`routes/api.php:150` inside the group at `:100`).
- `GET /users/{id}/listings` (`routes/api.php:47`) and `GET /users/{id}/ratings` (`:44`) — **public**, `throttle:300,1` (group at `:27`). Neighbours, not the data source.
- Registration (`POST /auth/register`, `throttle:register`) is the only gate on obtaining the authenticated actor.

**Actors**
- Anonymous → cannot reach `show` (Finding 4).
- **Any registered account** — the actor that matters. Email verification is nudge-only and unenforced (`project-docs/SESSION_NOTES.md:236`), so an account costs only one registration.
- Self / `admin|support|super_admin` — the pre-change viewers (`UserProfileController.php:98-102`).

**Valuable data**
- `contact_info.email` and `contact_info.phone_number` (`UserProfileController.php:82-83`). Both are stored on `users` and both are returned to the account holder today (live-confirmed, see Finding 1). `phone_number` is unique (`UpdateProfileRequest.php:60`).

**Reachability gate**
- A profile is non-404 only when the target has ≥1 listing **or** ≥1 completed booking as renter (`UserProfileController.php:47-65`). This is the filter that decides who is harvestable — and it selects exactly the active marketplace (hosts + renters).

---

## Detail

### Finding 1 — High: bulk email+phone harvest over the active user base

**Location:** `backend/app/Http/Controllers/Api/UserProfileController.php:80-85` (the `contact_info` block) and `:90-103` (`canViewContact`); route `backend/routes/api.php:150`.

**Path:** Any registered account obtains a Passport token (`AuthController::login`, `AuthController.php:75-98`) and issues sequential `GET /api/users/{id}/profile`. The `canViewContact` branch at `:98-102` currently returns true only for self and `admin|support|super_admin`; the proposed change makes the `:80` ternary resolve to the contact array for every authenticated viewer.

**Reproduction (live, this host, server on :8000).** Logged in as seeded user id 5 (`host1@demo.test`), then enumerated ids 1–10 plus a missing id:

```
id=1  http=404 This user does not have a public profile.
id=2  http=404 This user does not have a public profile.
id=3  http=404 This user does not have a public profile.
id=4  http=404 This user does not have a public profile.
id=5  http=200 PROFILE contact_info={'email': 'host1@demo.test', 'phone_number': '+962791110001'}
id=6  http=200 PROFILE contact_info=None
id=7  http=200 PROFILE contact_info=None
id=8  http=200 PROFILE contact_info=None
id=9  http=200 PROFILE contact_info=None
id=10 http=404 User not found.
id=9999 http=404 User not found.
```

`contact_info=None` on ids 6–9 is the current gate working. The self-view returns the exact payload that the change would hand to every viewer — the shape the whole marketplace would be served:

```
"contact_info": {
    "email": "host1@demo.test",
    "phone_number": "+962791110001"
}
```

(User id 5 is the caller, so it is correctly populated; the same body on any of ids 6–9 would be the leak.)

**What can be harvested, and how cheaply:**
- Enumerating `id=1..N` partitions the user table into three states observable in one request each: **not found** (`:36-40`), **exists but hidden** (`:61-65`), and **exists with a public profile** (`:200`). Every id in the third state yields email + phone after the change.
- The third state = hosts with ≥1 listing **plus** renters with ≥1 completed booking (`:47-65`) — i.e. every active participant in the marketplace, not a fringe subset. In the 9-user seed, 5 ids (5–9) were in state three.
- Cost with one account: the limiter permits 300 reads/min per **user** (Finding 2), so the entire seed is enumerated in under 2 seconds and 100k users in under 6 hours. No pagination, no cursor, no per-target cost.

**Impact:** a single modest account produces a clean `id → {name, country, email, phone, role, email_verified}` table of the host/renter population. Email feeds credential-stuffing directly at the login endpoint (`AuthController.php:80` selects by email; login limiter 5/min per IP+email, `AppServiceProvider.php:46-52`) and targeted phishing/spam. Phone enables smishing, SIM-swap social engineering, and number-based account-recovery abuse (Finding 3). The response also carries `country`, `role`, `email_verified` and `created_at` (`UserResource.php:49-82`), so the harvest is a linkable identity graph, not just a contact list.

**Why High, not Critical:** an authenticated account is required, and the endpoint is deliberately being opened by product. The severity comes from scale and irreversibility (a leaked phone number cannot be rotated like a password), not from an auth bypass.

**Recommended fix (structural):** the bad state is "a user whose contact details are exposed to all authenticated viewers". Make it unrepresentable with a column, not a code path: add `users.contact_visibility` (enum `private|authenticated|public`, DB default `private`) consulted in one place inside `canViewContact`. A DB default that fails closed means a future controller that forgets the check returns nothing rather than everything. See guardrail ranking below.

---

### Finding 2 — Medium: `throttle:300,1` does not limit harvesting

**Location:** `backend/routes/api.php:100` (group) and `:150` (route); limiter behaviour from the framework.

**Evidence:**
- `php artisan route:list --path=users --json` reports for the route exactly `['api', 'Illuminate\Auth\Middleware\Authenticate:api', 'Illuminate\Routing\Middleware\ThrottleRequests:300,1']`.
- The throttle key is resolved in `vendor/laravel/framework/src/Illuminate/Routing/Middleware/ThrottleRequests.php:224-233`: `if ($user = $request->user()) { return $this->formatIdentifier($user->getAuthIdentifier()); }`. **When a user is present the limit is per user id, not per IP.**
- `AppServiceProvider.php:54-56` — registration is `3/min` per IP, and tokens live 24h (`AppServiceProvider.php:37-38`).

**Why it does not limit the harvest:** each account gets its own 300/min bucket. Registration at 3/min/IP means an attacker can bank ~4,320 accounts/day from one IP, each carrying a 24h token and each with an independent budget — the limiter scales *with* the attacker. Even a single account at 300/min is far above what a targeted harvest needs. It is a DoS guard (its stated purpose, `routes/api.php:24-25`), not an enumeration guard.

**Recommended fix:** a dedicated named limiter on this route only, e.g. `profile-contact` at 30–60/min keyed `user:{id}|ip:{ip}`, leaving the shared 300/min group untouched for normal traffic. Add a secondary cap on *distinct targets per viewer per window* if the data model allows tlogging, since sequential reads of distinct ids is the harvest signature. Do not simply lower the shared group limit — it is applied to every authenticated endpoint (`routes/api.php:100`) and would degrade the whole API to slow one route.

---

### Finding 3 — Medium: `phone_number` materially raises the impact versus email alone

**Location:** `UserProfileController.php:83`; uniqueness and treatment in `UpdateProfileRequest.php:54-60`, `RegisterationRequest.php:46-93`; deliberate exclusion in `BookingController.php:306-310`.

**Reasoning:**
- Phone is **unique** and enforced as an identity attribute (`UpdateProfileRequest.php:60` `Rule::unique('users','phone_number')`; registration rejects duplicates on it, `RegisterationRequest.php:87`). A phone number is a stable, globally-correlatable identifier that works across services; an email can be aliased per service, a phone largely cannot.
- Phone is **not** a login identifier here (`AuthController.php:80` logs in by email), so the change does not directly create an auth bypass. The added risk is offline/social: smishing, vishing, SIM-swap precursor OSINT, and abuse of any recovery flow that trusts a number. These attacks target the person, not this API, so no rate limiter on this endpoint mitigates them.
- The codebase already treats both fields as sensitive and deliberately keeps them out of host booking payloads: `BookingController.php:306-310` documents an explicit whitelist and states contact info "stays gated behind `/users/{id}/profile`". Opening the profile to all authenticated users widens that gate; it does not contradict the booking decision, but it does reverse the assumption that contact data is need-to-know.
- Email is also materially abusable (direct credential-stuffing at `AuthController.php:80`). The distinction is that email exposure is *fixable by the user* (change address, rotate password) whereas a leaked phone number cannot be rotated, only replaced.

**Recommended fix:** treat the two fields as separate permissions. Expose email to authenticated viewers only if the owner insists, but keep phone private by default with an explicit per-user opt-in — or omit phone from the profile entirely. Verify before exposing: a non-null, email-verified target (`UserResource.php:70`) at minimum.

---

### Finding 4 — Info: unauthenticated access is not possible (checked, nothing to report)

**Location:** `routes/api.php:100,150`; `UserProfileController.php:94-96`; guard config `config/auth.php:46-49`.

**Evidence:**
- `php artisan route:list --path=users --json` includes `Illuminate\Auth\Middleware\Authenticate:api` on `api/users/{id}/profile`.
- `curl -i http://127.0.0.1:8000/api/users/1/profile` (no token) →
  `HTTP/1.1 401 Unauthorized` … `{"message":"Unauthenticated."}`.
- `config/auth.php:46-49` — the `api` guard is `driver => passport`.
- `UserProfileController.php:94-96` — `if (! $viewer) { return false; }`. This is not bypassable: on an `auth:api` route the `Authenticate` middleware sets the default guard and user resolver (`vendor/laravel/framework/src/Illuminate/Auth/AuthManager.php:206-213`, `shouldUse()`), so `$request->user()` resolved inside the controller is the same Passport user — and an unauthenticated request never reaches the controller regardless.

**Note on why the early return is still worth keeping:** `show` is one line away from being moved into the public group (`routes/api.php:27-48`), where its neighbour `listings` (`:47`) already lives. If that refactor ever happens, `:94-96` is the last line of defence for `contact_info`. Leave it.

---

### Finding 5 — Low: no test pins the current contact gate

**Location:** `backend/tests/Feature/SetPasswordTest.php:295`; `grep -rn "contact_info" backend/tests` → no matches; `grep -rn "canViewContact" backend/tests` → no matches.

**Evidence:** the nearest leak test loops only `['linked_providers', 'has_password']` (`SetPasswordTest.php:295-304`) and asserts they are present-but-null for a third party. Nothing asserts `data.contact_info` is null for a non-self, non-admin viewer today.

**Impact:** the existing redaction is unpinned. When the proposed change lands, a mistake (e.g. returning contact for every viewer including anonymous, or dropping the null branch) ships with no failing test. This is a verifiability gap, not an active vulnerability.

**Recommended fix:** add a test asserting (a) a third-party viewer gets `contact_info: null` when the owner has not opted in, (b) self and admin still get it, and (c) an anonymous request 401s. Follow the existing shape at `SetPasswordTest.php:288-304` (assert the key is present-and-null, not merely absent) so the test cannot go vacuous.

---

### Finding 6 — Low: account-existence oracle via two 404 messages (pre-existing, already public)

**Location:** `UserProfileController.php:36-40` ("User not found.") vs `:61-65` ("This user does not have a public profile.").

**Evidence:** live enumeration distinguishes all three states — ids 1–4 → `"This user does not have a public profile."`, ids 10/9999 → `"User not found."` Both are HTTP 404.

**Why it is Low and not a new risk:** existence is already exposed without authentication by the public neighbour `GET /users/{id}/listings` (`routes/api.php:47`; controller `:112-118`): an existing user returns `200` (even with an empty list), a missing user returns `404 {"message":"User not found."}`. Live-verified: `http://127.0.0.1:8000/api/users/1/listings` → `200`, `.../users/9999/listings` → `404`. The distinct messages in `show` therefore add no capability. Collapsing them is cheap hygiene but not a fix for anything.

---

## Answers to the five questions

1. **Concrete exposure / harvest cost.** After the change, an authenticated attacker enumerates `id=1..N` and receives `email` + `phone_number` (`UserProfileController.php:80-85`) for every target whose profile is non-404 (`:47-65`) — hosts with ≥1 listing plus renters with ≥1 completed booking, i.e. the active marketplace. The generic per-user fields (`name`, `country`, `role`, `email_verified`, `created_at`; `UserResource.php:49-82`) make it a linkable identity graph. It is a flat, unpaginated `id` scan; one account reads 300 targets/min (Finding 2), so the seed is done in under 2s and a 100k table in under 6h.

2. **Does `throttle:300,1` limit harvesting?** No. It is keyed per authenticated user id (`ThrottleRequests.php:224-233`), so it caps each account at 300/min and grants each new account its own bucket; registration at 3/min/IP (`AppServiceProvider.php:54-56`) makes accounts cheap and 24h tokens (`:37-38`) make them durable. Recommend a dedicated `profile-contact` limiter (30–60/min, keyed `user:{id}|ip:{ip}`) on this route, plus distinct-target velocity tracking.

3. **Does phone change the risk materially?** Yes. It is a unique, stable identifier (`UpdateProfileRequest.php:60`) that enables smishing/SIM-swap/social-engineering against the person, is not a login credential here (`AuthController.php:80`) so endpoint hardening does not mitigate those offline attacks, and cannot be rotated the way an email can. The codebase already excludes it from booking payloads by explicit decision (`BookingController.php:306-310`). Treat phone as a separate, higher-class permission from email.

4. **Any unauthenticated path?** No. The route carries `Authenticate:api` (`route:list --json`); a live anonymous request returns `401 {"message":"Unauthenticated."}`. `canViewContact`'s `if (! $viewer) return false` (`:94-96`) is not bypassable and is worth retaining as defence-in-depth (Finding 4).

5. **Minimum guardrails, ranked by value-for-effort.** See below.

---

## Guardrails if the owner proceeds (ranked)

1. **Per-user opt-out / contact visibility — highest value, low effort.** Add `users.contact_visibility` (enum, DB default `private`) and consult it inside `canViewContact`. This is the structural fix: consent is what makes mass exposure defensible, and a DB default that fails closed survives future controllers that forget the check. Requires a self-service toggle in both clients (`frontend/react`, `frontend/ionic-react`).
2. **Per-field granularity — high value, low effort.** Do not bundle phone with email. Keep `phone_number` private by default (opt-in only); expose `email` alone if the owner insists. Phone is the field that enables attacks this endpoint cannot rate-limit (Finding 3).
3. **Dedicated rate limit + distinct-target cap — high value, trivial effort.** Named limiter `profile-contact` at 30–60/min keyed `user:{id}|ip:{ip}` in `AppServiceProvider` (`:46+`), attached at `routes/api.php:150` only; leave the shared 300/min group alone. Add a cap on distinct target ids per viewer per window — sequential distinct reads are the harvest signature.
4. **Audit logging on each contact reveal — high value, low effort.** Log viewer id, target id, IP and timestamp (no raw phone — hash it, as `UpdateProfileRequest.php:87-91` already does). This is the only control that makes a harvest detectable after the fact and is the enforcement arm of any opt-out.
5. **Regression test pinning redaction — medium value, low effort.** Add third-party-null / self-visible / anonymous-401 assertions (Finding 5) so the gate cannot regress silently.
6. **Require a verified viewer — medium value, low-to-medium effort.** Check `email_verified_at` on the viewer before returning contact. Value is capped because verification is currently nudge-only and unenforced (`SESSION_NOTES.md:236`); it only becomes a real barrier once verification is enforced.
7. **Harvest detection/alerting — medium value, medium effort.** Alert on velocity of distinct-target 200s per viewer, and on 404/200 scan patterns. Detection, not prevention; pairs with (4).
8. **Collapse the two 404 messages — low value, trivial effort.** Cosmetic; the existence oracle is already public via `listings` (Finding 6).

**Plain statement of the security-first position:** if the owner is not willing to accept (1), (3) and (4), the safer call is to keep `phone_number` off the profile entirely and expose email only — the codebase already treats contact data as need-to-know (`BookingController.php:306-310`). The feature can be cut without losing the product capability that matters most (letting a host email a renter); it cannot be un-leaked once harvested.

---

## Checked, found nothing

- **Unauthenticated reachability of `contact_info`** — checked; impossible (Finding 4).
- **`canViewContact` bypass through a null viewer** — checked; not bypassable, and the route rejects before the controller (Finding 4).
- **A second route exposing `contact_info`** — `grep -rn "contact_info|canViewContact" backend/app` returns only `UserProfileController.php:80,90`. `GET /users/{id}/profile` is the sole publisher (`route:list --path=users`).
- **`contact_info` leaking through the public neighbours** — `/users/{id}/listings` (`routes/api.php:47`) and `/users/{id}/ratings` (`:44`) return listing/rating shapes, not `UserResource`; no `contact_info` key. Confirmed live (`http=200`, no contact fields).

**Hygiene:** the probe Passport token created for this review was revoked via `POST /api/auth/logout` and verified dead (`GET /users/5/profile` → `401`). No code was modified.
