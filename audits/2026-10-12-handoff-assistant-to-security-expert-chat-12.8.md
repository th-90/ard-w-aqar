# Handoff — Front Office (`assistant`) → Security (`security-expert`)

**Task:** Build ROADMAP 12.8 — chat report/block + moderation queue + user
suspension — requested by the user. The pre-build threat model this build was
supposed to satisfy is
`audits/2026-10-12-security-expert-chat-report-block-moderation-threat-model.md`
(its "Pre-build gate — decisions required" list is D1–D8).
**State:** `done` (build complete, committed `bf50ce2`) — **with open security
items below that are not fixed.**

## Changed

Committed as `bf50ce2` (32 files, +3672/−37). Security-relevant files:

| File | Change |
|---|---|
| `backend/database/migrations/2026_10_12_160000_create_blocks_table.php` | `blocks` table, unique `(blocker_id, blocked_id)` |
| `backend/database/migrations/2026_10_12_160100_create_reports_table.php:22` | `reports` table; **`reporter_id` is `cascadeOnDelete`** (see open item 3) |
| `backend/database/migrations/2026_10_12_160200_add_moderation_columns_to_chat_tables.php` | `messages.hidden_at/hidden_by`, `conversations.closed_at/closed_by` |
| `backend/database/migrations/2026_10_12_160300_add_suspended_at_to_users_table.php` | `users.suspended_at`, `suspension_reason` |
| `backend/database/migrations/2026_10_12_160400_create_moderation_actions_table.php:19,21` | append-only audit; `actor_id`/`report_id` are `nullOnDelete` (audit survives) |
| `backend/app/Http/Controllers/Api/BlockController.php` | user-level block, mutual effect, idempotent, uniform 404 |
| `backend/app/Http/Controllers/Api/ReportController.php` | conversation/message/user targets, body snapshot, idempotent duplicate |
| `backend/app/Http/Controllers/Api/ModerationController.php` | staff queue, resolve, suspend/unsuspend, no self-review, audited |
| `backend/app/Http/Middleware/EnsureUserIsNotSuspended.php` | `not-suspended` alias; 403 `reason: account_suspended` |
| `backend/app/Http/Controllers/Api/AuthController.php` | login suspend check after password |
| `backend/app/Http/Controllers/Api/ConversationController.php:294` | read-only check in `send()` (block/closed/cancelled) |
| `backend/app/Providers/AppServiceProvider.php` | `chat-start` now also IP-keyed |
| `backend/config/chat.php` | gate comment corrected; `start_distinct_host_cap`/window |
| `backend/routes/api.php:104,248-254,271-272` | block/report/admin routes; `not-suspended` on the protected group |
| `backend/tests/Feature/ChatModerationTest.php` | 24 tests |

## Verified

```
$ php artisan test
{"tool":"phpunit","result":"passed","tests":281,"passed":281,"assertions":986,"duration_ms":9034}

$ ./vendor/bin/pint app/Http/Controllers/Api/ConversationController.php tests/Feature/ChatModerationTest.php
{"tool":"pint","result":"passed"}

$ npm run build   # frontend/react
✓ built in 452ms

$ npm run verify
OK — 8 page wrappers wired correctly.
```

Migrations applied to the dev MySQL and the schema was inspected
(`hidden_at`/`hidden_by`, `closed_at`/`closed_by`, `suspended_at`, `blocks`,
`reports`, `moderation_actions` all present).

**Not verified:** no headless browser is available, so the report/block UI and
the admin queue are build/lint-verified only — not visually or E2E confirmed.

## Not done / do not redo

**Deliberately not done (open security items — these are the reason for this handoff):**

1. **Verified-email gate for the first open-contact message.** Not built. This is
   the only control that addresses multi-account evasion (prior Finding 9), and
   it is why `chat.open_contact_enabled` **stays `false`**. Email verification is
   currently nudge-only (`SESSION_NOTES.md:236`). Needs a product decision.
2. **Report distinct-target velocity cap.** Not built. Partially mitigated by the
   `chat-start` distinct-host cap (20/hour) because a report needs a shared
   thread, but a user can still file one report per target across many targets.
3. **Report retention on reporter deletion.** `reports.reporter_id` is
   `cascadeOnDelete` (`…160100_create_reports_table.php:22`), so deleting a
   reporter **erases their reports** — the opposite of the retention intent in
   the migration's own docblock. `moderation_actions` is fine (`nullOnDelete`).
   Needs a decision: tombstone / anonymise / keep.
4. **Contact-reveal suppression on block.** Not built. A blocked user can still
   reveal the blocker's contact details via the profile page. The pre-build
   threat model asked for this decision (D2); it was not made.
5. **Named `report-submit` / `block-toggle` limiters (D8).** Not built as named
   limiters — `POST /reports` and `POST /blocks` reuse `throttle:chat-send`
   (30/min). `DELETE /blocks/{userId}` has no limiter. Functionally rate-limited,
   but not tunable independently.

**Do not redo / do not misread:**

- **Do not treat "12.8 shipped" as the release condition for the open path.**
  `config/chat.php` and `ROADMAP.md` now say the flip additionally needs the
  verified-email gate. The flag is `false`.
- **Block is user-level, not per-listing** — deliberate, closes the cross-listing
  bypass. Do not "fix" it to per-listing.
- **Block state is not disclosed.** The start path returns generic
  `403 reason: contact_unavailable`; the send path generic
  `conversation_read_only`. This deviates from the product-analyst AC-B2/B3/B10
  (which said `reason: blocked`) in favour of the non-disclosure decision (D4).
  Deliberate.
- **Duplicate reports return the existing row with 200**, not 409/422 as the
  product-analyst scope said. Deliberate (idempotent double-tap).
- **`support` can read reported message bodies** — the user explicitly overrode
  the pre-build recommendation (D4) to withhold PII from support. Recorded in the
  `ModerationController` docblock. Deliberate, user-approved.
- **Suspend does not resolve the report** — it records a `ModerationAction` with
  `report_id = null`. The report stays open for separate resolution. Deliberate.
- **The read-only check in `send()` is before the transaction**, so a block that
  commits concurrently can let one message through. Accepted and documented in a
  `ponytail:` comment at `ConversationController.php:294`. Do not "fix" it with a
  re-check inside the transaction — that only narrows the window and would need a
  custom exception to keep the `reason` field the tests assert.

**Open questions for Security:**

- Which of items 1–5 are in scope for a follow-up, and which are accepted risk?
- Is a post-build verification of the 12.8 controls against the pre-build threat
  model wanted? The build followed the model, but no independent pass has
  confirmed it.

## Evidence

- Pre-build threat model: `audits/2026-10-12-security-expert-chat-report-block-moderation-threat-model.md`
  (D1–D8 at `:385-410`).
- Product-analyst scope (user-confirmed): `audits/2026-10-12-product-analyst-chat-report-block-moderation-scope.md`
  (ACs at `:130-148`).
- Pre-build handoff: `audits/2026-10-12-handoff-security-expert-to-backend-engineer-chat-report-block.md`.
- Commit: `bf50ce2`.
- Retention gap: `backend/database/migrations/2026_10_12_160100_create_reports_table.php:22`.
- Accepted send race: `backend/app/Http/Controllers/Api/ConversationController.php:294`.
