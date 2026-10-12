# ROADMAP 12.8 — Report / Block + Moderation Gate for Pre-Booking Contact — Scope & Specification

**Agent:** `product-analyst` · **Date:** 2026-10-12 · **Repo:** `/home/admin/AGY/ard-w-aqar`
**Status:** SPEC ONLY — awaiting user confirmation. No code written, `ROADMAP.md` not edited.
**Task:** scope `ROADMAP.md:314` (`12.8 [Phase 2] report/block + moderation gate for pre-booking contact`) into a concrete, testable specification.

**Inputs read (evidence base):**
- `project-docs/ROADMAP.md:274-315` (P5.1 chat scope + task table), `:261-265` (P4 remaining)
- `audits/2026-10-12-security-expert-in-app-chat-threat-model.md` (Findings 1, 2, 8, 9, 12)
- `audits/2026-10-12-product-analyst-in-app-chat-scope.md` (v1 scope + AC style)
- `audits/2026-10-12-api-designer-in-app-chat-contract.md` (HTTP contract conventions)
- `backend/config/chat.php`, `backend/app/Http/Controllers/Api/ConversationController.php`,
  `backend/app/Models/Conversation.php`, `Message.php`, `User.php`, `Role.php`, `Permission.php`,
  `HostVerification.php`, `backend/routes/api.php`, `backend/app/Providers/AppServiceProvider.php`,
  `backend/bootstrap/app.php`, `backend/database/seeders/RolePermissionSeeder.php`,
  `backend/database/migrations/2026_10_12_140000_create_conversations_table.php`,
  `2026_10_12_140100_create_messages_table.php`, `2026_10_11_213638_create_host_verifications_table.php`,
  `frontend/react/src/pages/DashboardAdminPage.jsx`, `frontend/react/src/services/hostVerificationService.js`,
  `frontend/react/src/layouts/DashboardLayout.jsx`

---

## Summary — decisions, worst-first by impact on the work

| # | Decision | Recommendation | Impact if different | Evidence |
|---|----------|----------------|---------------------|----------|
| D1 | **Is the web admin moderation UI in scope?** | **Yes — required.** A queue nobody can operate is not moderation; the gate cannot be responsibly flipped without it. | +1–1.5 dev days; without it the gate stays off | `DashboardAdminPage.jsx:38-39` (existing review UI), `hostVerificationService.js:23,31,39` |
| D2 | **Does the gate include the cheap-account mitigation (Finding 9)?** | **Partially — add a distinct-target velocity cap on `chat-start`; flag verified-email enforcement as a separate decision.** | Verified-email enforcement changes onboarding; +1–2 days and a product decision | `AppServiceProvider.php:80-84` (current per-user key), threat model Finding 9 |
| D3 | **Is "suspend user" a v1 moderation action?** | **No — defer.** It needs a user-status column + login enforcement + an appeals/reversibility decision; block+close+hide already makes the open path moderatable. | +2–3 days and touches the auth path | no `status`/`suspended` column exists (verified: `grep` over `database/migrations/*users*` returned nothing) |
| D4 | **Block visibility to the blocked user** | **Neutral read-only** ("This conversation is closed."), not an explicit "you were blocked" label. | Small UX; explicit label is a retaliation vector | threat model Finding 9 (cheap accounts) |
| D5 | **Report targets** | **Conversation, Message, User.** Listing reports deferred (separate moderation domain). | Listing reports add a second queue + workflow | `ROADMAP.md:261-265` (report/block is chat-scoped) |
| D6 | **Support role in the queue** | **Read-only** (view + read reported content); only `admin`/`super_admin` resolve. Mirrors HostVerification exactly. | Letting support dismiss is a small privilege increase | `HostVerificationController.php:79` vs `:109,139` |
| D7 | **Does blocking hide the blocker's listings?** | **No.** Listings stay public; block is about contact, not visibility. | Hiding listings is a larger, separate feature | `ConversationController.php:102` (listings resolved independently of any block) |

**Judgement:** 12.8 is worth doing and is the correct gate for the open path. It is **not** a large feature — the morph schema and the booking-gated path already shipped (`ROADMAP.md:307-312`), so this is report/block + a moderation queue on top of an existing pattern (`HostVerificationController`). The one thing that must not be skipped is D1: shipping the API without the admin UI would leave the gate unflippable and the work half-done.

---

## Goal

A host receiving unsolicited contact on an open-contact listing can **block** the sender and **report** the abuse, and a moderator can **review and act** on that report — so that `chat.open_contact_enabled` can be safely flipped to `true` and the long-term-personal / `rent_business` / `sale` contact paths (`ROADMAP.md:280-286`) can ship.

---

## Non-goals (strict — the scope guard)

- **No automated content scanning / ML moderation / keyword filtering.** Human review only.
- **No appeals workflow.** A resolved report is final in v1.
- **No email or push notifications** for reports, blocks, or moderation actions — no notification infrastructure exists (`ROADMAP.md:291-292`; `config/mail.php` is `log`).
- **No Ionic UI.** Web-first, matching 12.6/12.7 (`ROADMAP.md:312-313`).
- **No listing reports.** Listing quality/fraud moderation is a different queue and workflow.
- **No pre-emptive blocking.** Block is only available from a conversation you participate in (no user-search surface).
- **No block-hides-listings.** Listings remain public.
- **No user suspension** (deferred — D3).
- **No "warn user" action** — a warning with no delivery channel is theatre.
- **No user-facing message edit/delete.** Messages stay append-only (`Message.php:13-17`); moderation *hides*, it does not delete.
- **No general conversation browser for moderators.** A moderator sees only the reported content, not arbitrary threads (privacy non-goal).
- **No public report counts / reputation / trust scores.**
- **No change to the booking-gated short-term path's behaviour** beyond block enforcement.

---

## Proposed solution

### 1. Block semantics

**Who can block whom.** Any authenticated user may block another user **with whom they share at least one conversation**. The block endpoint takes a `user_id`; the server verifies a conversation exists between the two (`Conversation::hasParticipant`-style check, `Conversation.php:87-90`). This prevents arbitrary blocking and avoids a user-search surface. Self-block is rejected.

**One-way action, mutual effect.** A block is directional (`blocker_id` → `blocked_id`) but its effect on messaging is mutual: once A blocks B, **neither** can message the other. A block that let the blocker keep messaging would be a one-way harassment channel.

**Existing conversation.** On block, the shared conversation becomes **read-only for both parties** and is **hidden from the blocker's inbox**. The blocked user still sees the thread, read-only, with a neutral label (D4). Read-only is *derived* from the block state (like `isReadOnly()` derives from the booking today, `Conversation.php:107-116`), so unblocking restores writability without a second stored flag.

**Listings.** The blocked user can still see the blocker's listings (D7). Block is a contact control, not a visibility control.

**Unblock.** Allowed. `DELETE /blocks/{user_id}` removes the row; messaging is restored (a new thread can be started, and the existing thread becomes writable again because read-only is derived).

**New threads.** A block prevents the blocked user from starting a thread on **any** listing owned by the blocker — not just the one they were talking about. This is the person-level property the threat model demanded (Finding 3a: "the gate protects the listing, not the person"). Enforced at `POST /conversations` (`ConversationController.php:94-184`).

### 2. Report taxonomy

**What can be reported.** `Conversation`, `Message`, `User` (D5). A `Message` report carries its conversation context; a `User` report requires a shared conversation. Listing reports are out of scope.

**Reason categories** (fixed whitelist, stored as a string enum):
`spam`, `harassment`, `fraud_or_scam`, `inappropriate_content`, `other`.

**Free-text details.** Optional, max 1000 chars (mirrors `HostVerificationController.php:152`). **Required when `reason = other`** — an "other" report with no explanation is unactionable.

**Duplicate reports.** One **open** report per `(reporter, target)`. A second report on the same target while the first is open is rejected (409/422). After the first is resolved, the reporter may report again if the abuse continues. Enforced application-side inside a transaction (MariaDB 10.4 has no partial unique index; the race is low-impact and accepted).

**Authorization.** Reporting a conversation/message requires participation (uniform 404 for non-participants, preserving the existing `resolve()` guard, `ConversationController.php:337-353`). Reporting a user requires a shared conversation. `reporter_id` is server-derived; `status`/`reviewed_by`/`reviewed_at` are never client-supplied.

### 3. Moderation actions

**Actions (v1):**
- **Dismiss** — close the report with no enforcement.
- **Hide message** — soft-hide the reported message (`hidden_at`/`hidden_by`); excluded from the feed and previews for both participants, **retained in the DB** for evidence (Finding 8: retention is a security control).
- **Close conversation** — set `closed_at`/`closed_by`; the thread becomes read-only for both, mirroring the cancelled-booking read-only state.

**Deferred:** suspend user (D3), warn user (no delivery channel).

**Who may do what** (mirrors HostVerification exactly, D6):
- `support` — `GET /admin/reports` (read-only queue + reported content).
- `admin`, `super_admin` — all of the above **plus** resolve (dismiss / hide / close).
- Everyone else — 403.

**Web admin UI: in scope (D1).** A "Reports" section in the existing `DashboardAdminPage.jsx`, mirroring the host-verification section (`DashboardAdminPage.jsx:38-39,95-120`; `hostVerificationService.js:23,31,39`). API-only would leave the gate unflippable.

**Privacy of the queue.** The queue returns the **reported content only** — the reported message (or, for a conversation report, a bounded tail of that conversation) plus participant/listing metadata. It is not a general conversation browser. Message bodies are PII (Finding 7); the queue is their access boundary.

### 4. The gate

`chat.open_contact_enabled` (`config/chat.php:23`) is an **operator-controlled env flag** (`CHAT_OPEN_CONTACT_ENABLED`). 12.8 does **not** flip it automatically; it delivers the controls and records the flip as an explicit, verified step.

**The gate is satisfied when all of the following are true:**
1. Block exists and is enforced at **both** thread-start and send, at the **person** level (any listing owned by the blocker).
2. Report exists for conversation/message/user, with participation + duplicate guards.
3. Moderators can dismiss / hide a message / close a conversation, with role gates.
4. The **web admin UI** exists so moderators can actually work the queue (D1).
5. Tests cover every rejection path (block, report, moderation authz).
6. **Recommended addition:** a distinct-target velocity cap on `chat-start` (D2) — without it, one account can still open a thread with every host (Finding 2/9).

**Explicitly not part of the gate (flagged, D2):** verified-email enforcement for the first outbound open-contact message. It is the only control that addresses multi-account evasion (Finding 9), but it changes onboarding and needs a separate product decision.

**Note:** flipping the flag also resolves threat-model Finding 12 — long-term personal rentals become open-contact, so the "unsatisfiable gate" disappears.

### 5. Acceptance criteria

Style matches `audits/2026-10-12-product-analyst-in-app-chat-scope.md:105-118`.

**Block**
- **AC-B1** Given a participant in a conversation, when they block the counterpart, then a block row is created and the conversation becomes read-only for both parties.
- **AC-B2** Given A has blocked B, when B attempts to start a conversation on **any** listing owned by A, then 403 `reason: blocked`.
- **AC-B3** Given A has blocked B, when B attempts to send a message in an existing shared conversation, then 403 `reason: blocked`.
- **AC-B4** Given A has blocked B, when A opens their inbox, then the conversation with B is not listed.
- **AC-B5** Given A has blocked B, when B opens the conversation, then it is visible and read-only (no new messages).
- **AC-B6** Given A has blocked B, when A unblocks B, then a new thread can be started and the existing thread is writable again.
- **AC-B7** Given A has blocked B, when B views A's listings, then they are still visible.
- **AC-B8** Given a user, when they attempt to block a user they share no conversation with, then the request is refused.
- **AC-B9** Given a user, when they attempt to block themselves, then 422.
- **AC-B10** Given A has blocked B, when A attempts to send a message to B, then 403 `reason: blocked` (mutual effect).

**Report**
- **AC-R1** Given a participant, when they report a conversation/message/user they share, then a report row is created with `reporter_id` = auth and `status` = open.
- **AC-R2** Given a non-participant, when they report a conversation or message, then 404 (uniform — no existence oracle).
- **AC-R3** Given a reporter with an open report on a target, when they report the same target again, then the request is refused.
- **AC-R4** Given `reason = other` and no details, when submitted, then 422.
- **AC-R5** Given an invalid reason, when submitted, then 422.
- **AC-R6** Given a report payload containing `status`/`reviewed_by`/`reporter_id`, when submitted, then those values are ignored (server-derived).

**Moderation**
- **AC-M1** Given a `support` user, when they GET `/admin/reports`, then 200.
- **AC-M2** Given a `support` user, when they attempt to resolve a report, then 403.
- **AC-M3** Given an `admin`, when they dismiss a report, then `status` = dismissed and `reviewed_by`/`reviewed_at` are set.
- **AC-M4** Given an `admin`, when they hide a reported message, then it is excluded from the feed and previews for both participants but still present in the DB.
- **AC-M5** Given an `admin`, when they close a conversation, then it is read-only for both participants.
- **AC-M6** Given a non-staff user, when they GET `/admin/reports`, then 403.
- **AC-M7** Given an already-resolved report, when resolved again, then 422 (state guard, mirroring `HostVerificationController.php:115-119`).

**Gate**
- **AC-G1** Given `open_contact_enabled = false`, when a user starts a thread on a sale / rent_business / long-term-personal listing, then 403 `reason: open_contact_not_available` (existing behaviour preserved, `ConversationController.php:138-146`).
- **AC-G2** Given `open_contact_enabled = true` and no block, when a signed-in non-owner starts a thread on an open-contact listing, then 201.
- **AC-G3** Given `open_contact_enabled = true` and a block exists, when the blocked user starts a thread, then 403 `reason: blocked`.
- **AC-G4** Given a blocked user who holds a confirmed booking on the blocker's short-term listing, when they attempt to send, then 403 `reason: blocked` (block overrides the booking gate).

### 6. Data and model impact

**New table `blocks`**
```
id
blocker_id   FK users cascade
blocked_id   FK users cascade
timestamps
UNIQUE (blocker_id, blocked_id)
INDEX  (blocked_id)          -- reverse lookup ("who blocked me")
```

**New table `reports`**
```
id
reporter_id        FK users cascade
reportable_type    string(191)   -- Conversation | Message | User (morph)
reportable_id      unsignedBigInteger
reason             string        -- spam | harassment | fraud_or_scam | inappropriate_content | other
details            text nullable -- max 1000, required when reason = other
status             string default 'open'  -- open | dismissed | actioned
reviewed_by        FK users nullable nullOnDelete   -- mirrors host_verifications
reviewed_at        timestamp nullable
resolution_note    text nullable
timestamps
INDEX (reportable_type, reportable_id)
INDEX (status, created_at)                 -- queue ordering
INDEX (reporter_id, reportable_type, reportable_id)  -- duplicate check
```
`reportable_id` is a plain unsigned big integer (morph target, no FK) so a report survives target deletion — evidence retention (Finding 8). `reviewed_by` mirrors `host_verifications` (`2026_10_11_213638_create_host_verifications_table.php`).

**Changed table `messages`**
```
hidden_at   timestamp nullable
hidden_by   FK users nullable nullOnDelete
```
Hidden messages are excluded from `messages()` (`ConversationController.php:205-244`), `latestMessage` previews (`Conversation.php:75-78`), and unread counts.

**Changed table `conversations`**
```
closed_at   timestamp nullable
closed_by   FK users nullable nullOnDelete
```
`Conversation::isReadOnly()` (`Conversation.php:107-116`) is extended to return true when `closed_at` is set **or** a block exists between the participants, in addition to the cancelled-booking rule.

**No change** to `users` (suspension deferred, D3). **No change** to the existing `conversations`/`messages` FKs.

### 7. Edge cases and risks

- **Block vs. booking gate.** A blocked user with a valid booking must still be refused (AC-G4). Block is checked before/independently of the booking gate.
- **Block vs. cancelled-booking read-only.** Both produce read-only; the reason slug must distinguish them (`blocked` vs `conversation_read_only`).
- **Race on block + send.** A message sent concurrently with a block may land. Acceptable (low impact); the next send is refused. Do not add locking for v1.
- **Race on duplicate report.** Two simultaneous reports can create two rows (no partial unique index on MariaDB 10.4). Accepted; the queue shows both.
- **Hidden message in a preview.** The inbox `last_message` preview must skip hidden messages and fall back to the previous visible one, or show null.
- **Report on a message in a conversation the reporter later leaves/blocks.** The report persists; the moderator still sees the reported content.
- **Deleted target.** A report whose target is hard-deleted (cascade, Finding 8) dangles; the report row and `details` survive. Known limitation, tied to the separate Finding 8 retention task.
- **PII in the queue.** Message bodies are plaintext PII (Finding 7). The queue is the access boundary; `support` read access must be a deliberate decision (D6). Never log bodies.
- **Moderator over-reach.** No endpoint may return a conversation the moderator was not asked to review (privacy non-goal).
- **Self-report / self-block.** Both rejected.
- **Blocking a moderator/admin.** Allowed (a user may block anyone they share a conversation with); it does not affect staff access to the queue.
- **`isReadOnly()` is shipped code.** Extending it changes an existing method used by `send()` (`ConversationController.php:254`) and `formatConversation()` (`:451`); the change must be covered by tests for all three read-only causes.
- **Gate flip is irreversible in effect.** Once open contact is on, messages cannot be un-sent (Finding 1). The flip must follow verification, not precede it.

### 8. Open questions — decisions needing explicit user confirmation

Ordered by how much the answer changes the work.

1. **Web admin UI in scope? (D1)** — *Highest impact.* **Default: yes.** Without it the gate cannot be flipped. Confirm before build; it is +1–1.5 days.
2. **Does the gate include Finding 9 mitigation? (D2)** — **Default: add a distinct-target velocity cap on `chat-start`; do not enforce verified email in 12.8.** Verified-email enforcement changes onboarding and needs its own decision. Confirm whether the gate is allowed to flip with per-user limits only.
3. **Suspend user in v1? (D3)** — **Default: no, defer.** Confirm, because a moderator who cannot suspend a clear scammer may consider the gate incomplete.
4. **Support role: read-only or can dismiss? (D6)** — **Default: read-only** (mirrors HostVerification). Confirm.
5. **Block visibility to the blocked user (D4)** — **Default: neutral read-only.** Confirm the label.
6. **Report targets include listing? (D5)** — **Default: no.** Confirm.
7. **Block hides listings? (D7)** — **Default: no.** Confirm.

### 9. Effort

**6–8 dev days** (one full-stack dev, existing patterns, web-only, no new dependency, no suspend, no notifications).

| Sub-task | Estimate |
|---|---|
| 12.8.1 Block backend + tests | 1–1.5 d |
| 12.8.2 Report backend + tests | 1 d |
| 12.8.3 Moderation state + admin API + tests | 1.5–2 d |
| 12.8.4 Web admin UI (reports queue) | 1–1.5 d |
| 12.8.5 Web user UI (report/block) | 1 d |
| 12.8.6 Distinct-target `chat-start` cap + tests | 0.5 d |

**Assumptions that make this true:** reuse of the `HostVerificationController` queue pattern; reuse of the existing morph/whitelist/`reason`-slug conventions; no new dependency; web-only; no user suspension; no notification delivery. Each assumption broken adds days. Adding suspend (D3) adds ~2–3 days and touches the auth path; adding verified-email enforcement (D2) adds ~1–2 days and changes onboarding.

### 10. Proposed task breakdown (roadmap style)

Replace the single `12.8` row (`ROADMAP.md:314`) with:

| # | Task | Notes |
|---|------|-------|
| 12.8.1 | `blocks` table + `Block` model + block/unblock/list endpoints | person-level; requires a shared conversation; unique (blocker, blocked) |
| 12.8.2 | Block enforcement: start + send + inbox filter + `isReadOnly()` extension | 403 `reason: blocked`; any listing owned by the blocker; tests for every path |
| 12.8.3 | `reports` table + `Report` model + report endpoint (conversation/message/user) | participation + duplicate guards; `other` requires details; server-derived reporter/status |
| 12.8.4 | Moderation state: `messages.hidden_at/hidden_by`, `conversations.closed_at/closed_by` | soft-hide (retain evidence); feed/preview/unread exclusion; tests |
| 12.8.5 | Admin moderation API: `GET /admin/reports`, `POST /admin/reports/{id}/resolve` | support = read-only; admin/super_admin resolve; mirrors HostVerification role gates |
| 12.8.6 | Web admin UI: "Reports" queue in `DashboardAdminPage` | mirror host-verification section; dismiss / hide / close |
| 12.8.7 | Web user UI: report + block controls in the chat thread; blocked-users list | web-only (Ionic deferred, matching 12.7) |
| 12.8.8 | Distinct-target velocity cap on `chat-start` (Finding 9) | per-user distinct-host cap; register in `AppServiceProvider` |
| 12.8.9 | Flip `CHAT_OPEN_CONTACT_ENABLED` after verification | operator step, not code; record in ROADMAP; resolves Finding 12 |

**Suggested order:** 12.8.1 → 12.8.2 → 12.8.3 → 12.8.4 → 12.8.5 → 12.8.6 → 12.8.7 → 12.8.8 → 12.8.9. Block first (smallest, self-contained, immediately useful); report + moderation next; UI after the API; the cap and the flip last.

---

## Evidence rule

Every claim about existing code carries a `file:line` citation. Claims about "what exists" were verified by reading the files named in the evidence base, not assumed. Specifically verified: no `reports`/`blocks` table exists (`ls backend/database/migrations/` — only `conversations`/`messages` chat tables); no user suspension column exists (`grep` over `database/migrations/*users*` returned nothing); the open path is gated at `ConversationController.php:138-146`; the admin review-queue precedent is `HostVerificationController.php:77-166`; the role/permission system is `RolePermissionSeeder.php:58-62` + `User.php:92-99`. **No code was written and `ROADMAP.md` was not modified** — this report is the deliverable and is ready for the user's confirmation.
