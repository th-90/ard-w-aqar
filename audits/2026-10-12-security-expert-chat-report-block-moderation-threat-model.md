# Security review — Chat report / block / moderation (ROADMAP 12.8) — PRE-BUILD THREAT MODEL

- **Date:** 2026-10-12
- **Reviewer:** `security-expert`
- **Scope:** the *unbuilt* report / block / moderation feature for in-app chat
  (ROADMAP 12.8), before any code is written. No implementation was performed and
  no code was edited.
  - Prior threat model (read first): `audits/2026-10-12-security-expert-in-app-chat-threat-model.md`
  - Shipped chat: `backend/app/Http/Controllers/Api/ConversationController.php`,
    `backend/app/Models/Conversation.php`, `backend/app/Models/Message.php`,
    `backend/routes/api.php:216-238`, `backend/app/Providers/AppServiceProvider.php:76-99`
  - Gate: `backend/config/chat.php:23`
  - Role/permission system: `backend/app/Models/User.php:92-99`,
    `backend/database/seeders/RolePermissionSeeder.php`
  - Admin authz precedents: `backend/app/Http/Controllers/Api/HostVerificationController.php`,
    `backend/app/Http/Controllers/Api/AuthController.php:158-172,262-321`
- **Nature:** design review. 12.8 is greenfield — verified by
  `ls backend/database/migrations/ | grep -i "report\|block"` → `none`, and by a
  content search for report/block models, routes and tables across `backend/` and
  both frontends → nothing. Findings are pre-build **requirements**, each with the
  risk if omitted.
- **Verdict:** **12.8 narrows Finding 1; it does not close it, and it does not by
  itself make flipping `chat.open_contact_enabled` safe.** Report/block/moderation
  give the host *recourse* and let the host stop the *same* account, but the
  cheap-account multiplier (prior Finding 9: register 3/min/IP, email verification
  nudge-only) defeats both controls at scale. Block is a user-id denylist an
  attacker steps around with a second account; report dedup/velocity is the only
  thing standing between the feature and queue-DoS / competitive de-listing. The
  gate flip must bundle the Finding 9 mitigations or it is an unproven control.

---

## Summary — worst first

| # | Severity | Finding | Location |
|---|----------|---------|----------|
| 1 | **High** | 12.8 does not close prior Finding 1 and does **not** make the gate safe: block is a per-user-id denylist defeated by a second account, and report throughput scales linearly with account count. Flipping `open_contact_enabled` on the strength of 12.8 alone ships an evadable control. | `AppServiceProvider.php:54-56`; `SESSION_NOTES.md:236`; prior audit Findings 1, 9; `config/chat.php:23` |
| 2 | **High** | No report dedup / per-target velocity cap / anti-flood is specified. One account (or N cheap accounts) can flood the moderator queue as a DoS, bury genuine reports, and — if any threshold-based action is added — silence a legitimate host by false-reporting. | greenfield; precedent `UserProfileController.php:128-179`; `AppServiceProvider.php:80-99` |
| 3 | **High** | Reports snapshot message bodies (plaintext PII) into a **new** PII store outside the conversation-membership boundary. The `HostVerificationResource` precedent deliberately excludes `support` from PII; the report queue must too, and needs retention + non-cascading lifetime. | `HostVerificationResource.php:21-24`; `RolePermissionSeeder.php:44-50,109,119-126`; migrations `2026_10_12_140100_create_messages_table.php` |
| 4 | **High** | Block must be enforced at thread **creation** *and* **send**, and be **user-level (host-level), not listing-level** — otherwise the cross-listing bypass (prior Finding 3a) walks straight past it. Existing live threads must be frozen. A `blocked` response reason must not disclose block state. | `ConversationController.php:94-184,249-278,337-353`; `Conversation.php:107-116` |
| 5 | **Medium** | Moderator authz/audit gaps: sequential report ids + `findOrFail` is an existence oracle; every moderation action needs an immutable audit row; a moderator who is a party to a report must not review it. | `HostVerificationController.php:113,143`; precedent `AuthController.php:232-237`; `ImpersonationAudit` precedent `Message.php:15` |
| 6 | **Medium** | Report free-text and message-body snapshots are attacker-controlled and rendered in the **admin** UI. Must render as text — a stored-XSS sink here executes at the highest privilege. | prior audit Finding 10; precedent `frontend/react/src/components/ReviewsListModal.jsx:20` |
| 7 | **Medium** | No `report` / `block` named rate limiters exist; block/unblock is cheap and idempotent. Unbounded toggling is a grief + user-id enumeration primitive. | `AppServiceProvider.php:80-99`; `routes/api.php:101,243` |
| 8 | **Medium** | No `resolve()`-equivalent discipline is specified for the new user-targeted endpoints. Block/unblock/report must be scoped, return a uniform 404, and derive actor and target server-side. | precedent `ConversationController.php:337-353`; `Rating.php:14-28` |

---

## Threat model

**Entry points (to be built).** All sit under `auth:api` (`routes/api.php:101`);
the moderation surface sits in the admin group (`routes/api.php:243`,
`throttle:60,1`):
user-facing — `POST/DELETE block`, `GET blocks`, `POST reports`, maybe
`GET reports/mine`; moderator — `GET admin/reports`, `POST admin/reports/{id}/act`.

**Actors.**
- Anonymous → cannot reach any (behind `auth:api`, `routes/api.php:101`).
- **Any registered account** — the actor that matters. Registration is
  `3/min/IP` (`AppServiceProvider.php:54-56`), email verification is
  **nudge-only, no enforcement** (`SESSION_NOTES.md:236`). An attacker holds many
  accounts cheaply and each carries its own limiter budget (prior Finding 9).
- **Host** — receives contact, can be blocked/reported; may himself be reported.
- **Moderator / support / admin** — reads reports (which contain PII) and acts.
- **The reporter** — the abuse-sensitive actor for Finding 2.

**Valuable data.** Message bodies (may contain phone/email/payment instructions;
prior Finding 7), the participant graph, and the *reporter's identity and
statement* — disclosing the reporter to the reported party turns moderation into
a retaliation channel.

**The abuse anchor, restated.** A chat thread is only anchored to a listing and
the non-owner is always the initiator (`StoreConversationRequest.php:28-34`).
That anchor does not provide *consent* for open-contact listings — the entire
surface 12.8 exists to moderate (`config/chat.php:9-19`).

---

## Detail

### Finding 1 — High: 12.8 narrows prior Finding 1; it does not close it, and does not make the gate flip safe

**Locations.** Prior Finding 1 and Finding 9 in
`audits/2026-10-12-security-expert-in-app-chat-threat-model.md:54-64,157-163`;
`AppServiceProvider.php:54-56` (register 3/min/IP); `SESSION_NOTES.md:236`
("nudge-only, no enforcement"); `config/chat.php:23`.

**Answer to "does 12.8 close Finding 1".** **No.** Finding 1 is "an *unmoderated*
open contact channel." 12.8 adds moderation, so it converts an unmoderated
channel into a *lightly* moderated one. It does not remove the channel, and the
two controls it adds are evadable by the exact actor Finding 1 is about:

- **Block is a per-user-id denylist.** Blocking user B stops B's session. It does
  nothing to a second account, and registration is free (3/min/IP) with
  unenforced verification. An attacker who wants to reach host H simply registers
  again; the block row (`(blocker_id, blocked_id)`) never matches.
- **Report dedup keys on the reporter.** The same second-account trick multiplies
  the report budget; a per-reporter cap bounds one account, not one attacker.

**Consequence for the gate.** `chat.open_contact_enabled` is documented as
flip-only-after-12.8 (`config/chat.php:17-19`). That condition is **necessary but
not sufficient**. The prior audit already flagged the missing mitigation
(IP-keyed `chat-start` limits / a verified-email gate, prior Finding 9). Flipping
the flag with only 12.8 in place would present `config/chat.php:19` ("flip to true
only once 12.8 has shipped") as a security clearance it is not.

**Why High, not Critical.** No shipped code is currently exploitable — the open
path is off by default (`config/chat.php:23`) and the live path is
booking-gated (`ConversationController.php:118-137`). The severity is that the
project's stated safety condition for the flip is unsound; acting on it ships the
unmoderated-at-scale channel the gate was meant to prevent.

**Recommended fix (structural).** Treat the flip as a separate, explicit decision
that bundles: (a) an **IP-keyed** `chat-start` limit *in addition to* the
user-keyed one, and (b) a verified-email requirement specifically for the first
outbound message on an open-contact thread — which only works if verification
enforcement is turned on for chat (`SESSION_NOTES.md:236` currently says it is
not). Do not read "12.8 shipped" as "open path is safe."

---

### Finding 2 — High: report-system abuse — no dedup, no velocity cap, no anti-flood

**Location.** Greenfield. The idiom to copy exists:
`UserProfileController.php:128-179` (`recordReveal` — one row per
`(viewer, target)` per window, a **distinct-target** cap, a row lock, `429` on
exceed). No `report` limiter exists beside the named ones in
`AppServiceProvider.php:80-99`.

**Paths.**
- **Queue DoS / signal burial.** One account files the maximum reports per
  limiter window; a botnet of cheap accounts fires in parallel. The moderation
  queue is finite human capacity, so the attacker does not need to break anything
  — saturation is the attack, and a genuine report from a real victim is buried.
- **Silencing / competitive de-listing.** If any threshold auto-action exists
  (auto-hide, auto-suspend, "3 reports hides a listing"), a handful of false
  reports against a legitimate host removes them and their inventory. Even with
  human review, the volume makes an "act to clear the queue" mistake likely.
- **Enumeration via the report vocabulary.** Distinct response codes/messages for
  "target exists but no shared thread", "already reported" vs "accepted" give a
  probe.
- **Retaliation.** If the reported party can see who reported them or the report
  statement, filing a true report becomes dangerous. The report must be one-way:
  reporter visible to moderators only.

**Why High.** The task's premise for the open path is that a host can stop/flag an
abuser. If filing is unbounded, the tool intended to protect the host becomes the
tool used against them.

**Recommended fix (structural).**
- Uniqueness at the database: one report per `(reporter_id, source_type,
  source_id)` per active window (mirror the `ContactReveal` "re-report is free,
  no new row" rule, `UserProfileController.php:155-164`), so a repeat is a no-op,
  not a new queue item.
- A **distinct-target** velocity cap on the reporter (same shape as
  `profile.contact_distinct_target_cap`, `UserProfileController.php:149-150`), under
  a row lock so concurrent first-reports cannot both pass (`:152-153`).
- A named `report-submit` limiter keyed `user+ip` (`AppServiceProvider.php:70-74`
  is the shape) — see Finding 7.
- No automated punitive action without human review; if a threshold exists, weight
  it and record it.
- Return a single generic success regardless of "already reported" so the outcome
  is not a probe.

---

### Finding 3 — High: reports create a new, unguarded PII store; `support` must not read bodies

**Location.** Precedent for the access boundary: `HostVerificationResource.php:21-24`
gates `national_id` behind `host_verifications.view_pii`, and the seeder grants
that permission to `admin`/`super_admin` only, deliberately **not** `support`
(`RolePermissionSeeder.php:44-50,109`, support's full set `:119-126`). The same
seeder comment (`:44-46`) is the reasoning to reuse: PII serves no function for a
role that cannot act on it.

**Risks.**
- **New PII store.** A report snapshotting the culprit/accused messages copies
  plaintext phone/email/payment text (prior Finding 7) out of the conversation
  where membership is the access control, into a queue where the access control
  is a role slug. If the moderation *list* returns the snapshot body to every
  role that can list reports, `support` reads PII it was explicitly denied for
  host verification. Grant `reports.view_pii` to `admin`/`super_admin`; the
  support list view returns metadata only (`reason` enum, dates, status,
  participants), never the body.
- **Cascade erases evidence (prior Finding 8 recurrence).** `messages.conversation_id`
  and both conversation participants cascade on delete
  (`2026_10_12_140100_create_messages_table.php`, and
  `2026_10_12_140000_create_conversations_table.php:32-33`). If a report stores a
  live FK to the conversation/message, a host under complaint deletes the listing
  or their account and the report's evidence — the thing the reporter relied on —
  vanishes. A report must **snapshot** the body/target it describes, not reference
  it by a cascading FK; or reference it `nullOnDelete` while retaining the
  snapshot. This is the "retention is a security control" decision from the prior
  audit (`:147-153`).
- **Retention.** Report PII otherwise persists indefinitely with no purge. Define
  a retention window and a purge job; log every moderator PII read (the
  `ImpersonationAudit`/`ContactReveal` audit-row pattern).
- **Erasure.** `deleteUser` (`AuthController.php:323+`) hard-deletes; decide
  whether the reporter is tombstoned/anonymised in retained reports rather than
  cascade-deleting the whole row.

**Recommended fix.** `reports.view_pii` permission (admin/super only); a
`ReportResource` that gates the body exactly as `HostVerificationResource` gates
`national_id`; snapshot storage with `nullOnDelete` references; a retention job;
an immutable read/act audit row.

---

### Finding 4 — High: block must be enforced at creation **and** send, user-level, and must freeze live threads

**Locations.** `ConversationController::store` (`:94-184`) is the creation point;
`send` (`:249-278`) is the write point; `Conversation::isReadOnly` (`:107-116`)
is the only current gate and it checks **only** a cancelled booking; `resolve`
(`:337-353`) is the uniform-404 guard.

**Risks / required semantics.**
- **Creation bypass (cross-listing, prior Finding 3a).** If block is keyed to a
  listing, an attacker reaches host H through any other listing H owns. Block must
  be keyed **user↔user** so it covers every listing H owns; the check must run in
  `store()` **before** either branch — the booking-gated branch (`:118-137`) and
  the open-contact branch (`:138-146`) — because the open branch is exactly what
  flips on. A block checked only in the short-term branch is dead the day the flag
  flips.
- **Send bypass / TOCTOU.** If block is checked only at creation, a thread opened
  before the block (or opened by the attacker just before being blocked) stays
  writable. `send()` must re-check, and it must do so **inside** the existing
  `DB::transaction` (`:261-272`) — or at least re-read block state after
  `resolve()` — so a block written concurrently cannot be missed between the
  membership check and the insert. Block must be part of the read-only decision
  alongside the cancelled-booking rule (`Conversation.php:107-116`), so the
  *existing* thread is frozen and hidden, not merely un-extendable.
- **Second account / new account.** Not solvable at this layer (Finding 1). State
  the limitation explicitly rather than implying block is airtight.
- **Block-state disclosure.** `store()` currently returns distinct reasons
  (`own_listing` `:110-112`, `booking_required` `:131-134`,
  `open_contact_not_available` `:142-145`). Adding a distinguishable `blocked`
  reason tells the blocked party they were blocked, which is itself a provocation
  and a privacy leak. Return the same generic response the resolver gives
  (`resolve()` returns a uniform 404, `:348-349`); do not confirm the block.
- **Block must cover the contact-reveal path.** The public profile path can still
  hand a blocked user the blocker's opted-in email/phone
  (`UserProfileController.php:128-179`). Decide whether block also suppresses
  contact reveal; if not, say so in scope rather than assuming block is total.

**Recommended fix (structural).** A single `BlockPolicy`/scope consulted by both
`store()` and `send()` (and by contact reveal), keyed on the user pair, applied at
the ownership boundary — not a check repeated per route. Extend the read-only
decision to include "either party has blocked the other."

---

### Finding 5 — Medium: moderator authorization, existence oracle, and audit trail

**Locations.** `HostVerificationController::approve/reject` use
`findOrFail($id)` (`:113,143`); admin-only gates are role-slug string compares
(`:79,109,139`); `AuthController::updateUserRole` (`:262-321`); the audit precedent
is `ImpersonationAudit` created in one place (`AuthController.php:232-237`), with
`Message.php:15` citing it as the append-only pattern.

**Risks.**
- **Existence oracle / IDOR.** Report ids are sequential. `findOrFail` returns 404
  for missing but a role gate returns 403 for present-but-forbidden — the pair is
  an oracle. Resolve moderation targets through a scoped query and return a uniform
  404 (the discipline already proven in `ConversationController::resolve()`,
  `:337-353`).
- **Audit trail.** Every moderation action (view-with-PII, hide, suspend, dismiss,
  reverse) must write an immutable row — actor id, target ids, action, timestamp,
  and **no message body** in the log. Reuse the append-only shape (`Message.php:15`
  references `ImpersonationAudit`; `UPDATED_AT = null`).
- **Conflict of interest.** A moderator who is the reporter or the reported party
  must not be the reviewer (or must be a distinct, higher-privilege reviewer).
  Record the reviewer and enforce separation for reports involving staff.
- **Permission, not role-slug.** `support` listing reports is fine **only** behind
  a `ReportResource` that withholds the body (Finding 3). The `HostVerification`
  pattern (`support` may list, not act, not see PII) is the template.

**Note (checked, no finding):** moderator privilege escalation via impersonation
is **not** reachable — an impersonation token carries the *target's* role
(`AuthController.php:222`), impersonation is refused for equal/higher roles
(`:193-208`), capped at 4h (`:214`), and audited (`:232-237`), so impersonating a
normal user grants no moderation power.

---

### Finding 6 — Medium: report text is an XSS/phishing sink aimed at the highest-privilege user

**Location.** Prior Finding 10 (`...in-app-chat-threat-model.md:167-171`);
precedent that already renders review text safely: `ReviewsListModal.jsx:20`
("Renders review text as TEXT, never via `dangerouslySetInnerHTML`"). A search of
`frontend/react/src` for `dangerouslySetInnerHTML` returned no sink (both hits are
doc comments), so this is currently a *design requirement*, not a live bug.

**Risk.** The report reason and the snapshotted message body are fully
attacker-controlled. They render on the moderation screen — the one screen whose
user can hide listings and suspend accounts. One unsafe render is stored XSS at
the highest privilege. Free-text can also carry phishing links aimed at a
moderator. The same rule that protects the chat thread (store plain text, render
as text) must extend to the entire moderation surface and to any notification
email that quotes a report.

**Recommended fix.** Render as text everywhere (no HTML, no markdown-to-HTML, no
`dangerouslySetInnerHTML`); pin it with a test that files a report whose reason is
`<script>…</script>` and asserts the admin API returns the literal string. Extend
the rule to email/push rendering when those arrive.

---

### Finding 7 — Medium: no rate limiters for the new write verbs

**Location.** Named limiters live in `AppServiceProvider.php:80-99`; the admin
group is `throttle:60,1` (`routes/api.php:243`); user routes inherit
`throttle:300,1` (`routes/api.php:101`), which is per-user-id and therefore one
generous bucket per account.

**Risk.** `report` and `block` are new authenticated write verbs. `block`/`unblock`
is idempotent, cheap and toggleable: an attacker can hammer it to generate
notification events and to **sweep the user id space** (each call reveals
exists/not-exists). `report` with no limiter is the queue-DoS of Finding 2.
`300/min` does not bound either.

**Recommended fix.** Add `report-submit` (per `user+ip`, e.g. a handful/minute,
**plus** the distinct-target cap of Finding 2) and `block-toggle` (per `user+ip`,
e.g. tens/minute) beside the existing limiters, using the same
`'user:'.(id).'|'.ip` key shape as `profile-contact` (`:70-74`). Keep the
moderation endpoints inside the admin `throttle:60,1` group.

---

### Finding 8 — Medium: no uniform-404 / server-derived-actor discipline specified for the new endpoints

**Location.** Precedents: `ConversationController::resolve()` (`:337-353`) for the
uniform 404; `Rating.php:14-28` (quoted in `Conversation.php:21`) for excluding
foreign keys from `$fillable`.

**Risks.**
- **IDOR / enumeration on block/report.** `{user}` block targets and report
  `source_id`s are client-supplied. Errors must not distinguish "user doesn't
  exist", "no such conversation", and "nothing to report" (uniform 404), or the
  endpoints become a user/conversation existence oracle.
- **Actor spoofing.** `blocker_id`/`reporter_id` must be derived from
  `$request->user()`, never read from the payload — the same rule that keeps
  `sender_id`/`host_id` server-owned (`StoreConversationRequest.php:20-26`,
  `Conversation.php:16-23`).
- **List scoping.** A block list must be scoped to the authenticated user with no
  `user_id` query parameter (the `hostBookings` IDOR guard cited in the prior
  audit, `BookingController.php:194-203`).
- **Report target validation.** A report must be validated against a conversation
  the reporter actually participates in; otherwise an account can file reports
  against arbitrary strangers as pure harassment/spam.

---

## Checked, found nothing (complete, not a clearance)

- **Anonymous access to any new route** — the user-facing routes will sit inside
  `auth:api` (`routes/api.php:101`) and the moderation routes inside the admin
  group (`:243`). No route was proposed outside them. No finding pre-build.
- **CSRF** — stateless Passport bearer tokens, no cookie session
  (`config/auth.php:46-49`, cited in the prior audit). Not applicable.
- **SQL injection** — the shipped chat queries are Eloquent-parameterised with
  server-side clamps (`ConversationController.php:210-214`); the same building
  blocks apply to new queries. No finding.
- **Shipped chat IDOR / existence oracle** — `resolve()` returns a uniform 404 for
  both missing and non-participant (`:337-353`), and `ConversationTest` covers
  non-participant 404s (`tests/Feature/ConversationTest.php:271,284,312`). No
  finding on shipped code.
- **Shipped chat XSS** — body stored and returned as plain text;
  `test_script_body_is_stored_and_returned_as_plain_text`
  (`tests/Feature/ConversationTest.php:367`) pins it. No finding.
- **Moderator privilege escalation via impersonation** — role-rank check
  (`AuthController.php:193-208`) + 4h token (`:214`) + audit (`:232-237`). No
  finding.
- **Gate default state** — `open_contact_enabled` defaults `false`
  (`config/chat.php:23`) and `ConversationTest` pins the refusal
  (`tests/Feature/ConversationTest.php:194-227`). The open path is not currently
  reachable. No finding on shipped behaviour.
- **Cross-listing bypass (prior 3a) against block** — not a shipped bug and not a
  finding in itself: user-level blocking (Finding 4) *closes* it. The residual is
  only the second-account case (Finding 1).
- **Existing report/block code** — none. `ls backend/database/migrations/ | grep
  -i "report\|block"` → `none`; content search for report/block models, tables and
  routes across `backend/` and both frontends found no report/block feature.

---

## Pre-build gate — decisions required before 12.8 is built

Per `project-docs/AGENTS.md` ("security is priority #1 … cut a feature first"),
the following are human decisions, not implementation details:

1. **Does 12.8 make the flip safe?** No — it narrows Finding 1. Decide whether the
   open-path flip is gated on (a) 12.8 **and** (b) IP-keyed `chat-start` limits
   **and** (c) a verified-email requirement for the first open-contact message
   (which requires turning enforcement on for chat, `SESSION_NOTES.md:236`).
   State the answer in `config/chat.php` and `ROADMAP.md:314`.
2. **Block semantics.** User-level (covers all of a host's listings); enforced at
   **both** create and send; freezes existing threads; does **not** disclose block
   state; decide whether it also suppresses contact reveal.
3. **Report abuse controls.** One active report per `(reporter, source)`; a
   distinct-target velocity cap; a named `report-submit` limiter; no automated
   punitive action without human review; generic success response.
4. **Who reads report PII.** New `reports.view_pii`, granted to `admin`/
   `super_admin` — **not** `support`; `support` sees metadata only, via a gated
   resource.
5. **Retention & erasure.** Snapshot storage that survives cascade deletion;
   a retention/purge window; reporter tombstoning on account deletion.
6. **Render-as-text.** Pin report reason + body rendering as text with a test.
7. **Moderator audit & self-review.** Immutable action rows without PII; no
   self-review when a moderator is a party.
8. **Rate limiters.** `report-submit` and `block-toggle` registered beside the
   existing named limiters.

---

## Evidence rule

Every claim above cites a `file:line` in the shipped code, the design docs, or the
prior audit, or states the exact command run. No application code was written;
no existing file was edited. 12.8 is greenfield: confirmed by
`ls backend/database/migrations/ | grep -i "report\|block"` (→ `none`) and by a
content search for report/block models, routes and tables across `backend/` and
both frontends (→ nothing).
