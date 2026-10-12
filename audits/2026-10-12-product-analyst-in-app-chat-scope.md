# In-App Chat (Renter ↔ Host) — Scope & Roadmap Proposal

**Agent:** product-analyst · **Date:** 2026-10-12 · **Repo:** `/home/admin/AGY/ard-w-aqar`
**Status:** SPEC ONLY — awaiting user confirmation. No code written, `ROADMAP.md` not edited.

---

## Summary — decisions first, worst-first

| # | Decision / risk | Severity | Location (evidence) |
|---|---|---|---|
| D1 | **Scope changes the work by ~2×.** Chat tied to a booking covers *only short-term personal rentals*; the app explicitly tells long-term users to "contact the host directly" with **no booking object to hang a thread on**. Choosing listing-scoped vs booking-scoped is the single biggest cost lever. | **HIGH** | `backend/app/Http/Controllers/Api/BookingController.php:100-104` |
| D2 | No real-time infrastructure exists anywhere (no `config/broadcasting.php`, no Echo/Pusher/Reverb dep in any of the 3 apps). v1 must poll, or the cost jumps into new infra. | **HIGH** | verified: `ls backend/config/` (no broadcasting.php); grep count 0 in all 3 `package.json`/`composer.json` |
| D3 | **Moderation is a hard dependency, not a nice-to-have.** P4 already lists report/block as launch compliance. Shipping chat before report/block creates an unmoderated harassment/phishing channel. | **HIGH** | `project-docs/ROADMAP.md:261-265` |
| D4 | Host surface is **web-only** today; mobile host dashboard is "Coming soon". A symmetric chat needs mobile host UI that does not exist yet. | MED | `ROADMAP.md:80`, `ROADMAP.md:208` |
| D5 | Chat is the natural fix for the just-hardened contact model: it lets renters reach hosts **without** publishing phone/email. Strong product fit with the 2026-10-12 contact work. | MED (opportunity) | `backend/app/Http/Controllers/Api/UserProfileController.php:96-126`, `config/profile.php` |
| D6 | **No chat/message/conversation code exists** — greenfield. Confirmed, not assumed. | — | grep + `find` across backend/frontend: no matches; no messages migration |
| J1 | **Judgement: worth doing, but not now. Keep it in P5.** No launch is imminent, no real-time infra exists, and moderation (a P4 item) must land first. | — | `ROADMAP.md:270`, `ROADMAP.md:279-283` |

---

## Detail

### D1 — The "who may talk to whom" answer sets the cost (worst-first)

If chat is **booking-scoped**, the authorization model already exists and is proven: `RatingController::store` scopes to `$booking->renter_id === $user->id` and derives every foreign key server-side (`backend/app/Http/Controllers/Api/RatingController.php:37-47,61-70`); `forBooking` allows exactly `renter_id` or `host_id` (`RatingController.php:225`). Reusing that pattern is cheap and safe.

But booking-scoped chat only reaches **short-term personal rentals**. `BookingController::store` rejects anything else with *"Only short-term rentals can be booked online. Please contact the host directly."* (`BookingController.php:100-104`). Long-term personal, all business rentals, and all sales have **no booking record**, so a booking-scoped thread has nothing to attach to. The product already instructs those users to contact the host by other means — today that means the fail-closed phone/email surface.

**Recommendation:** the *goal* should be **listing-scoped** threads (a signed-in user starts one thread per listing with its owner), because that is the only shape that covers the long-term/business/sale "contact the host" flows. **v1 ships booking-scoped** only if report/block is not built first (D3).

### D2 — No real-time infra; v1 = polling

Confirmed by absence: no `config/broadcasting.php`, and `pusher` / `laravel/echo` / `laravel/reverb` appear in **none** of the three apps (grep count 0). Adding websockets is a new dependency, a new deploy concern, and new auth surface. For an inquiry inbox with low message volume, short polling (e.g. 10–15 s while a thread is open) is the correct first rung. Mark it `ponytail:` with the ceiling noted.

### D3 — Moderation gates the launch

P4 already tracks "report/block, moderation" (`ROADMAP.md:261-265`). Chat is the highest-abuse surface in the product (harassment, spam, phishing links, off-platform payment fraud). **Do not enable pre-booking contact before report/block exists.** Booking-scoped-only chat (two parties who already transacted) is the one variant safe enough to run without full moderation, because both sides are already identified by a real booking.

### D4 — Platform surface (dual-platform rule)

`project-docs/AGENTS.md:13-23` requires both clients stay in sync. The precedent from Host Bookings (`ROADMAP.md:80`) is **host side web-only, renter side both** (`mobile host dashboard "Coming soon"`, `ROADMAP.md:208`). v1 should follow it: renter inbox/compose on web + Ionic; host inbox/compose on web only.

### D6 — Greenfield, confirmed

No `messages`/`chat`/`conversation` migration, model, route, or frontend page. `find`/`grep` returned nothing but the unrelated `AlertMessage.jsx`. This is a new subsystem, not an extension.

---

## 1. One-page spec

### Goal
A signed-in renter can start a conversation with a host about a listing and exchange text messages inside the app, so neither party has to publish or exchange phone/email to transact.

### Non-goals (strict — this is the scope guard)
- **No user↔user general DMs.** Only (initiator) ↔ (owner of the listing). No social graph.
- **No anonymous/guest messaging.** Both parties must be signed in.
- **No group chats or attachments/images in v1** (file upload is an entire security surface already fought once — S7/S11, `ROADMAP.md:174,178`).
- **No real-time/websockets in v1** (polling only — D2).
- **No push or email notifications in v1.**
- **No off-platform payment or contact-info exchange encouragement**; no auto-redaction of phone/email in v1 (moderation concern → Phase 2).
- **No host-initiated cold outreach** to users who never contacted them (anti-spam).
- Not a support/helpdesk channel (that is a different, admin-scoped feature).

### Who may talk to whom, and when
| | v1 (recommended shippable) | Goal (Phase 2) |
|---|---|---|
| **Thread attaches to** | a short-term booking (`rent_personal`, status confirmed/completed) | any listing (sale / rent_personal / rent_business), pre- or post-booking |
| **Who may start** | the renter on their own booking; host may reply | any signed-in user who does **not** own the listing |
| **Who may be contacted** | the other party of that booking only | the listing owner only |
| **When** | after `status ∈ {confirmed, completed}` | any time the listing is active |
| **Pre-condition** | — | report/block exists (D3) |
| **Cannot** | message yourself; message a booking you are not party to; message a host with no listing | same, plus cannot message a user with no listing |

### Data-model sketch (new tables only)
Follows the existing polymorphic convention (`Favourite.php:33`, `PropertyPhoto.php:35`) and the security convention that foreign keys are never client-supplied (`Rating.php:14-28`).

```
conversations
  id
  listable_type        // morph: Sale | RentPersonal | RentBusiness
  listable_id
  host_id              // users.id — listing owner (indexed)
  initiator_id         // users.id — the non-owner participant
  last_message_at      // nullable, indexed for inbox sort
  timestamps
  UNIQUE (listable_type, listable_id, initiator_id)   // one thread per (listing, initiator)
  INDEX (host_id, last_message_at)
  INDEX (initiator_id, last_message_at)

messages
  id
  conversation_id      // FK cascade, indexed
  sender_id            // users.id, FK cascade — derived server-side, NEVER from input
  body                 // text, max length enforced in validation (e.g. 2000)
  read_at              // nullable timestamp (recipient read state)
  timestamps
  INDEX (conversation_id, created_at)
```

Lifecycle / deletion:
- Deleting a listing (`Sale`/`RentPersonal`/`RentBusiness`) or a user cascades via FK to conversations/messages — **but confirm this is desired** (see Open Q7).
- No edit/delete of individual sent messages in v1 (append-only; moderation-friendly).

### Acceptance criteria (given/when/then)

- **AC1** Given a signed-in user and an active listing they do not own, when they POST to start a conversation, then a conversation is created with `host_id` = listing owner and `initiator_id` = authenticated user, and a second attempt reuses the same thread (unique constraint).
- **AC2** Given a conversation, when a participant POSTs a message, then `sender_id` is the authenticated user regardless of any `sender_id` in the payload.
- **AC3** Given a non-participant, when they GET a conversation or its messages, then they receive 404/403 and no message bodies leak (IDOR guard, mirroring `BookingController.php:194-203`).
- **AC4** Given a host, when they GET their inbox, then they see only conversations where `host_id` = their id and no `host_id` query param is honoured.
- **AC5** Given a user, when they attempt to start a conversation on their own listing, then the request is refused (mirrors `BookingController.php:94-98`).
- **AC6** Given a message body longer than the cap or empty, when submitted, then validation rejects it with a 422 and no row is written.
- **AC7** Given a message body containing `<script>` or HTML, when rendered in web or Ionic, then it is displayed as literal text (no HTML sink — precedent: S9, `ROADMAP.md:176`).
- **AC8** Given unread messages, when a participant opens the thread, then unread count for that participant reaches zero and `read_at` is set.
- **AC9** Given a burst of messages beyond the rate limit, when exceeded, then the sender receives 429.
- **AC10** Given a cancelled booking (v1), when a party opens the thread, then messaging is read-only or the thread is hidden per the chosen rule (Open Q8).
- **AC11** Given account deletion, when the user is removed, then their conversations/messages no longer appear to the other party.
- **AC12** Renter inbox + thread is reachable on **both** web and Ionic; host inbox + thread on web only (D4).

---

## 2. Effort / risk / dependencies / worth doing

### Effort (one full-stack dev, existing patterns, no real-time, no attachments)
| Phase | Scope | Estimate |
|---|---|---|
| **1 — Booking-scoped, REST + polling** | migrations, `Conversation`/`Message` models, policy, controller, routes, rate limiter, tests; web renter+host UI; Ionic renter UI | **7–10 dev days** |
| **2 — Listing-scoped + pre-booking + report/block** | morph generalized, abuse controls, report/block primitives, moderation queue | **+5–8 dev days** |
| **3 — Real-time + attachments + push** | broadcasting infra or polling→websocket migration, push (Capacitor/FCM/APNs), file upload security | **+10–15 dev days** |

Assumptions that make these true: patterns reused (`RatingController` authz, morph relations, existing rate-limiter registry in `AppServiceProvider.php:46+`), no design-system work beyond existing Bootstrap/Ionic components, backend tests included, host web-only. Each assumption broken adds days.

### Dependencies
- **Blocked by:** P4 report/block + moderation for any **pre-booking** contact (D3).
- **Builds on:** booking model (`Booking.php:50-77`), morph relations, `AppServiceProvider` rate limiters, `UserResource` gating (`UserResource.php:53-54`), fail-closed contact model.
- **Does not block:** anything. Fully additive.

### Risks
1. **Security (priority #1, `AGENTS.md:5-11`):** harassment, spam, phishing, off-platform payment fraud, IDOR, XSS, message-flood DoS, PII harvesting. A `security-expert` threat model is **required before build**, not after.
2. **Moderation liability:** an unmoderated contact channel is a real legal/product risk (D3).
3. **Performance:** conversation list N+1 (`host`, `initiator`, last message). Eager-load discipline is already a known repo habit (`ROADMAP.md:188`).
4. **Polling cost:** every open thread polls; needs a modest interval and a stop-on-blur rule.
5. **Dual-platform drift** (`AGENTS.md:13-23`).
6. **Host surface gap** on Ionic (D4).

### Worth doing now? — **No. Keep P5.**
It is a genuine product gap and the right long-term answer to the contact-PII problem (D5). But: no launch is imminent (`ROADMAP.md:279-283`), no real-time infra exists, the moderation primitive it depends on is unfinished, and the highest value (pre-booking inquiries) is exactly the part that is unsafe without moderation. Building it now would either ship an unsafe channel or redo it later. **Sequence it after P4 launch compliance; do not pull it forward.**

---

## 3. Proposed ROADMAP slot

**Recommendation: P5 (unchanged priority), numbered task row.** P5 currently lists "direct messaging" as a bare word (`ROADMAP.md:270`). Replace that word with this breakdown (the assistant slots the row after user confirmation; this report does not edit `ROADMAP.md`).

```
## 🚀 P5 — FUTURE → direct messaging (in-app chat, renter ↔ host)
Rationale: closes the "contact the host directly" gap for long-term/business/sale
(BookingController.php:100-104) without publishing PII; depends on P4 report/block
for any pre-booking contact; no real-time infra exists, so v1 polls.

| # | Task | Notes |
|---|------|-------|
| 12.1 | `conversations` + `messages` migrations (morph listing, host_id, initiator_id, read_at) | unique (listable, initiator); cascade FKs |
| 12.2 | `Conversation` + `Message` models, policy, relationships | fillable excludes sender_id/host_id (see Rating.php:14-28) |
| 12.3 | `ConversationController`: start, inbox, show, post message, mark read | participant-only, IDOR-guarded, no host_id param |
| 12.4 | `throttle:chat-send` named limiter | register in AppServiceProvider alongside existing limiters |
| 12.5 | Feature tests: authz, IDOR, self-message, length cap, XSS-as-text, rate limit | prove each rejection path |
| 12.6 | Web: renter inbox + thread UI; host inbox + thread (web-only) | Bootstrap existing patterns |
| 12.7 | Ionic: renter inbox + thread | renter only (host mobile is "Coming soon") |
| 12.8 | [Phase 2] Listing-scoped pre-booking inquiries + report/block gate | blocked on P4 moderation |
| 12.9 | [Phase 3] Real-time transport, push, attachments | new infra; separate decision |
```

---

## 4. Open questions (each with a recommended default)

Ordered by how much the answer changes the work.

1. **Booking-scoped or listing-scoped?** — *Highest impact (~2×).* **Default: ship booking-scoped in Phase 1; target listing-scoped in Phase 2.** Rationale: booking-scoped reuses proven authz and is safe without moderation; listing-scoped is where the value is but needs report/block first.
2. **May a user contact any host before booking?** **Default: no in Phase 1; yes in Phase 2, gated on report/block.** `BookingController.php:100-104` is the reason the answer matters.
3. **Platform coverage?** **Default: renter = web + Ionic; host = web only**, matching the Host Bookings precedent (`ROADMAP.md:80,208`).
4. **Real-time or polling?** **Default: polling in v1** (no infra exists — D2); revisit only if volume demands it.
5. **Attachments/images?** **Default: none in v1.** Reopens the S7/S11 upload surface (`ROADMAP.md:174,178`).
6. **Notifications (email/push) for new messages?** **Default: none in v1**; mail is `log` driver today (`config/mail.php:17`) and push needs P4 native work.
7. **Retention & deletion:** when a listing or account is deleted, should conversations vanish for the other party? **Default: cascade-delete with the account; soft-hide (not delete) with a delisted listing** so history survives for dispute resolution.
8. **Booking cancelled (v1):** does the thread stay open, go read-only, or disappear? **Default: read-only** — retaining the record is safer than deleting evidence.
9. **Can a host opt out of inquiries?** **Default: no in Phase 1; a per-host "accept inquiries" flag in Phase 2** if abuse appears.
10. **Does chat supersede the per-field contact opt-in (P1 task 11 / `UserResource.php:53-54`)?** **Default: complement, not replace** — chat reduces the *need* to publish contact, but contact opt-in stays as users control it today.

---

### Evidence rule
Every claim above cites a `file:line` or an exact command output. Claims about "what exists" (no chat infra, no websockets, no messages migration) were verified by `grep`/`find`/`ls`, not assumed; the commands are named inline. **No code was written and `ROADMAP.md` was not modified** — this report is the deliverable and is ready for the user's confirmation.
