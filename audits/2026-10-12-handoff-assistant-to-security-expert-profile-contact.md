# Handoff — assistant → security-expert

**Task:** Owner reported "page for user profile is not loading"; root-caused to a web crash on `contact_info: null`, then the owner decided to reopen part of S8 as a fail-closed per-field contact-visibility opt-in. Implemented by the assistant.
**State:** `done` (feature shipped + tested); two of your recommended guardrails deliberately deferred — see below.

## Changed

| File | Change |
|---|---|
| `backend/database/migrations/2026_10_12_120000_add_contact_visibility_to_users_table.php` | New. Adds `users.show_email_publicly` / `show_phone_publicly`, both `boolean default false` (fail-closed). |
| `backend/app/Models/User.php:21-31,49-56` | Both flags added to `$fillable` and cast `boolean`. |
| `backend/app/Http/Resources/UserResource.php:70-76` | Flags exposed only through `withContact()` (self/privileged); `null` on public reads. |
| `backend/app/Http/Requests/UpdateProfileRequest.php:63-79` | `sometimes|boolean` rules for both flags. |
| `backend/app/Http/Controllers/Api/AuthController.php:123` | Both flags added to the `$allowedFields` whitelist in `updateProfile()`. |
| `backend/app/Http/Controllers/Api/UserProfileController.php:80,90-120` | `canViewContact()` replaced by `contactInfoFor()`: per-field; owner + `admin|support|super_admin` always see both; everyone else sees a field only if the owner opted in; returns `null` when neither is visible. |
| `backend/app/Providers/AppServiceProvider.php:64-75` | New `profile-contact` limiter: 60/min keyed `user:{id}|{ip}`. |
| `backend/routes/api.php:150-151` | `throttle:profile-contact` applied to `GET /users/{id}/profile`. |
| `backend/tests/Feature/ProfileContactVisibilityTest.php` | New. 9 tests: default-hidden, email-only, phone-only, both, self, admin, anonymous-401, settings persist, non-boolean 422. |
| `frontend/react/src/pages/PublicProfilePage.jsx:280-346` | **The actual bug fix.** Contact block wrapped in `{contact && (…)}` with per-field guards (was dereferencing `null`). |
| `frontend/react/src/pages/ProfileSettingsPage.jsx` | Two switches (email, phone) in the profile form; `handleChange` handles checkboxes; state seeded from `currentUser`. |
| `frontend/ionic-react/src/pages/AccountPage.tsx` | Same two `IonToggle`s in `EditProfileSheet`; state + payload wired. |
| `project-docs/ROADMAP.md` | S8 row annotated as partially reopened; "Contact PII" row superseded; P1 task 11 added. |

## Verified

```
$ php artisan test
{"tool":"phpunit","result":"passed","tests":225,"passed":225,"assertions":802,"duration_ms":6072}

$ php artisan test --filter=ProfileContactVisibilityTest
{"tool":"phpunit","result":"passed","tests":9,"passed":9,"assertions":25,"duration_ms":327}

$ npm run build   # frontend/react
✓ built in 572ms

$ npm run build   # frontend/ionic-react (tsc && vite build)
✓ built in 532ms
```

Live API against the seeded dev DB (host1 id=5, viewer = renter1):
```
default (no opt-in)      -> contact_info = None
email opt-in only        -> {'email': 'host1@demo.test', 'phone_number': None}
email + phone opt-in     -> {'email': 'host1@demo.test', 'phone_number': '+962791110001'}
self view                -> both fields
X-RateLimit-Limit: 60
```
host1's flags were reset to `false` after the check, so the seed is back to the fail-closed default.

## Not done / do not redo

**Deliberately not done:**
- **Per-reveal audit log** (your recommendation #4). Not implemented — no decision on retention/PII-in-logs, and it is a larger change than the feature itself.
- **Distinct-target-velocity cap** (part of your #3). Only the flat 60/min per user+IP limiter was added; a single account can still sweep ~60 distinct ids/min.
- **Verified-viewer requirement** (your #6). Any authenticated account, including a fresh self-registered one, can read opted-in contact details.
- **Phone hashing in any log** — moot until the audit log exists.

**Do not redo:**
- The reported "profile page not loading" was **not** a backend fault. The web component dereferenced `contact_info: null`; the Ionic twin already guarded it (`PublicProfilePage.tsx:554`). Do not go looking for a backend bug.
- The `401` for logged-out visitors is **intentional** — the route is auth-gated and the page renders a "Login Required" state. Do not "fix" it by moving the route to the public group.
- S8 was a deliberate closure; this reopen is an explicit owner decision recorded in `ROADMAP.md`. Do not treat the new exposure as an oversight.

**Open questions for security-expert:**
- Is 60/min per user+IP the right ceiling, or should it be lower / paired with a distinct-target cap before this is production-safe?
- Should the per-reveal audit log be a launch blocker for this feature, or tracked as follow-up?

## Evidence

- Security review this implements: `audits/2026-10-12-security-expert-profile-contact-exposure.md`.
- Your prior handoff: `audits/2026-10-12-handoff-security-expert-to-backend-engineer-profile-contact.md`.
- Owner decisions (this session): show contact to logged-in users; **both** fields; **separate** switches; **web + mobile**; default **private**; proceed and record as an S8 reopen.
