# Handoff — Security (`security-expert`) → Build (`backend-engineer`, with `data-engineer` for the report/block schema and `frontend-engineer` for the moderation UI)

**Task:** Pre-build threat model of the chat report/block/moderation feature
(ROADMAP 12.8), requested by the user. Findings report:
`audits/2026-10-12-security-expert-chat-report-block-moderation-threat-model.md`.
**State:** `done` (review complete) — but **gated**: this handoff carries scope
decisions the build must not make unilaterally.

## Changed

None. This was a read-only, pre-build review; no application code was written and
no existing file was edited.

| File | Change |
|---|---|
| — | none (read-only review) |

## Verified

```
$ ls backend/database/migrations/ | grep -i "report\|block"
none
```
```
$ grep -rln "class Report\|blocked_user\|user_blocks\|reports\b" \
    backend/app backend/database backend/routes \
    frontend/react/src frontend/ionic-react/src
backend/app/Models/SocialAccount.php
backend/app/Console/Commands/SocialAuthCheckCommand.php
backend/app/Services/SocialAuth/GoogleProvider.php
```
The three hits are unrelated (provider "reports"/OAuth "reports"); there is **no**
report/block feature. 12.8 is greenfield.

The gate default was verified in code:
```
$ grep -n "open_contact_enabled" backend/config/chat.php backend/app/Http/Controllers/Api/ConversationController.php
backend/config/chat.php:23:    'open_contact_enabled' => env('CHAT_OPEN_CONTACT_ENABLED', false),
backend/app/Http/Controllers/Api/ConversationController.php:138:        } elseif (! config('chat.open_contact_enabled')) {
```

## Not done / do not redo

**Deliberately not done:**
- No schema, controller, route, limiter, permission or UI was written — this is a
  threat model. Implementation is 12.8, owned by Build.
- The audit does **not** certify that flipping `config/chat.php:23` is safe. It
  states the opposite (Finding 1): 12.8 narrows prior Finding 1 but does not close
  it, because block is a per-user-id denylist defeated by a second account and
  report throughput scales with account count (`AppServiceProvider.php:54-56`,
  `SESSION_NOTES.md:236`).

**Do not redo / do not misread:**
- **Do not treat "12.8 has shipped" as the release condition for the open path.**
  `config/chat.php:17-19` currently reads as if it is. The flip must additionally
  bundle the prior Finding 9 mitigations (IP-keyed `chat-start` limit; verified
  email for the first open-contact message — which requires enabling enforcement,
  currently nudge-only per `SESSION_NOTES.md:236`).
- **Do not key block to a listing.** The cross-listing bypass (prior Finding 3a) is
  closed only by a **user↔user** block, checked in `store()` before *both* the
  booking-gated branch (`ConversationController.php:118-137`) and the open-contact
  branch (`:138-146`), and re-checked in `send()` inside its transaction
  (`:261-272`).
- **Do not expose report message-body snapshots to `support`.** The precedent is
  explicit: `host_verifications.view_pii` is granted to admin/super only and
  deliberately withheld from support (`RolePermissionSeeder.php:44-50,109,119-126`;
  `HostVerificationResource.php:21-24`). Reports need their own `reports.view_pii`.
- **Do not change the shipped `resolve()` behaviour** (`:337-353`) — the uniform
  404 is correct and tested (`tests/Feature/ConversationTest.php:271,284,312`).

**Open questions for Build / the product owner (blockers for a safe build):**
- Findings 1–8 in the audit; the eight pre-build decisions at the end of the report
  are the input list. In particular: flip condition (D1), block semantics (D2),
  report dedup/cap (D3), report-PII permission (D4), retention/erasure (D5),
  render-as-text (D6), moderator audit/self-review (D7), limiters (D8).

## Evidence

Full citations are in the audit report. Every claim above carries a `file:line`:
gate default `config/chat.php:23`; gate branch
`ConversationController.php:138`; register limiter `AppServiceProvider.php:54-56`;
verification nudge-only `SESSION_NOTES.md:236`; PII-gating precedent
`HostVerificationResource.php:21-24`, `RolePermissionSeeder.php:44-50,109,119-126`;
uniform 404 `ConversationController.php:337-353`; cascade delete
`database/migrations/2026_10_12_140100_create_messages_table.php`.
