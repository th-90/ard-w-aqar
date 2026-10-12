# Handoff — Security → Build (backend-engineer)

**Task:** Threat-model the proposed change that opens `contact_info` (email + phone) on `GET /users/{id}/profile` to any authenticated user, and return the guardrails required if it proceeds. Requested by the user (Front Office).
**State:** `done` (review complete) — implementation is **blocked on the human decision**; it must not start until the owner accepts the guardrails in Finding 1/2/3 of the report.

## Changed

No application code was edited — this is a read-only review by design.

| File | Change |
|---|---|
| `audits/2026-10-12-security-expert-profile-contact-exposure.md` | New review report (threat model, findings, ranked guardrails). |
| `audits/2026-10-12-handoff-security-expert-to-backend-engineer-profile-contact.md` | This handoff. |

## Verified

All claims are live-checked against the running dev server on :8000 unless noted.

```
$ php artisan route:list --path=users --json   # (one line per route, `middleware` array)
api/users/{id}/profile | ['api', 'Illuminate\Auth\Middleware\Authenticate:api', 'Illuminate\Routing\Middleware\ThrottleRequests:300,1']
api/users/{id}/listings| ['api', 'Illuminate\Routing\Middleware\ThrottleRequests:300,1']

$ curl -i http://127.0.0.1:8000/api/users/1/profile      # no token
HTTP/1.1 401 Unauthorized
{"message":"Unauthenticated."}

# Enumeration as authenticated user id 5 (seeded host1):
id=1..4  http=404 "This user does not have a public profile."
id=5     http=200 contact_info={'email':'host1@demo.test','phone_number':'+962791110001'}   # self
id=6..9  http=200 contact_info=None                                                        # gate works today
id=10    http=404 "User not found."
id=9999  http=404 "User not found."

# Public existence oracle already present, no auth:
GET /api/users/1/listings    -> 200
GET /api/users/9999/listings -> 404 {"message":"User not found."}

# Probe token revoked after the review:
POST /api/auth/logout -> {"message":"Logout Successful."}
GET  /api/users/5/profile (revoked token) -> 401
```

Throttle keying evidence — `vendor/laravel/framework/src/Illuminate/Routing/Middleware/ThrottleRequests.php:224-233` keys on `$request->user()->getAuthIdentifier()` when a user is present. Guard-consistency evidence — `vendor/laravel/framework/src/Illuminate/Auth/AuthManager.php:206-213` (`shouldUse()`).

## Not done / do not redo

**Deliberately not done:**
- The proposed `canViewContact` change was **not implemented** — product decision is the owner's; security reports, it does not patch.
- Guardrails 1–8 in the report were **not built**. They are a proposal for Build after the human decision, not a completed change.
- No test was added or modified (`tests/Feature/SetPasswordTest.php` only pins `has_password`/`linked_providers`, `:295`).

**Do not redo:**
- Do **not** treat `throttle:300,1` as an enumeration control. It is per authenticated user id, so each account gets its own 300/min bucket and additional accounts get fresh buckets. Lowering the group limit would degrade every authenticated endpoint (`routes/api.php:100`); use a dedicated named limiter on the profile route instead.
- Do **not** assume the existing gate is tested — `grep -rn "contact_info" backend/tests` returns nothing.
- Do **not** collapse the two 404 messages as a "fix": account existence is already public via `GET /users/{id}/listings` (`routes/api.php:47`, controller `:112-118`). It is cosmetic only.
- Remember `users.phone_number` is now **nullable** (social sign-ups); any exposure logic must handle null without conflating it with "not permitted".
- `canViewContact`'s `if (! $viewer) return false` (`UserProfileController.php:94-96`) must stay — `show` sits one move away from the public group where its neighbour `listings` lives.

**Open questions for backend-engineer / product owner:**
- Opt-out model: nullable boolean vs `contact_visibility` enum with DB default `private`? Security recommends the enum + fail-closed default.
- Is `phone_number` in scope for public exposure at all, or email only? Security recommends email-only unless phone is explicitly opted in.

## Evidence

Full citations, severity reasoning and the ranked guardrail list are in `audits/2026-10-12-security-expert-profile-contact-exposure.md`. Key `file:line` anchors: `UserProfileController.php:80-85` (contact_info), `:90-103` (`canViewContact`), `:47-65` (profile-existence gate), `:94-96` (anonymous guard); `routes/api.php:100` / `:150` (auth + throttle); `AppServiceProvider.php:37-38,46-56` (TTL + limiters); `BookingController.php:306-310` (prior decision to exclude contact data); `UpdateProfileRequest.php:54-60` (phone uniqueness); `UserResource.php:49-82` (adjacent fields exposed).
