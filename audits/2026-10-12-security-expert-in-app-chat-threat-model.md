# Security review — In-app chat (renter ↔ host) — PRE-BUILD THREAT MODEL

- **Date:** 2026-10-12
- **Reviewer:** `security-expert`
- **Scope:** the *confirmed* chat design for Ard W Aqar, before any code is written.
  - `audits/2026-10-12-senior-dev-in-app-chat-architecture.md` (transport + schema + endpoints)
  - `audits/2026-10-12-product-analyst-in-app-chat-scope.md` (scope + acceptance criteria)
  - `project-docs/ROADMAP.md:274-302` (P5.1 — the user-confirmed scope, 2026-10-12)
- **Nature:** design review. No application code was written; `ROADMAP.md` was not edited. Findings are pre-build **requirements**, each with the risk if omitted.
- **Verdict:** the transport and the membership-policy shape are sound and add no new auth surface. **The confirmed v1 scope is not shippable as written**: it opens a pre-booking contact path for `sale`/`rent_business` *and* leaves the bookable path's gate bypassable, while its own stated moderation dependency is unbuilt. Two decisions must be made by a human before `12.1` starts — see **Pre-build gate** at the end.

---

## Summary — worst first

| # | Severity | Finding | Location |
|---|----------|---------|----------|
| 1 | **High** | Confirmed v1 opens pre-booking contact for `sale`/`rent_business` (any signed-in user → any listing owner) while its stated dependency — P4 report/block + moderation — is unbuilt. It is an unmoderated harassment/spam/phishing channel by design. | `ROADMAP.md:279-281`, `:287-290`, `:261-265`; scope `:36-38`, `:68-69` |
| 2 | **High** | `POST /conversations` (thread start) has **no rate limiter** in the design. The only named limiters are `chat-send` and `chat-poll`. First contact is the abuse-sensitive verb; one account can open a thread with every host on the platform. | architecture `:115-124`; `ROADMAP.md:297` |
| 3 | **High** | The booking gate is **per-listing, not per-host**, and is checked **only at thread creation**. (a) Any `sale`/`rent_business` listing owned by the same host is an open door to that host; (b) a thread created on a confirmed booking stays writable after cancellation/refund; (c) "confirmed" is free (mock auto-confirm), so the gate is a speed bump. | `ROADMAP.md:277-281`; scope `:116`, `:187`; `BookingController.php:100-104,144-146` |
| 4 | **High** | Identity and morph keys (`sender_id`, `host_id`, `initiator_id`, `listable_type`, `listable_id`, `read_at`, `last_message_at`) must be server-derived and non-fillable. If any is accepted from the request, the whole "abuse anchor" collapses — arbitrary host targeting / arbitrary model resolution. | architecture `:101,107`; scope `:108`; precedent `Rating.php:14-28` |
| 5 | **Medium** | IDOR: the design's single membership policy is correct, but it must cover **every** route (list, unread-count, show, messages, send, read) and return a **uniform 404** for non-participants. Sequential IDs + 403-vs-404 is a conversation-existence oracle. | architecture `:113`; scope AC3 `:109`; precedent `BookingController.php:194-203` |
| 6 | **Medium** | The poll/list endpoints must clamp client input (`limit`, `after`, `per_page`) **server-side**. `chat-poll` being "generous but bounded" does not bound row count per request; an unclamped `limit` is a memory/DB DoS. | architecture `:118-124`; precedent clamps `RatingController.php:142-143`, `UserProfileController.php:196-198` |
| 7 | **Medium** | Message bodies are plaintext PII (phone/email/payment details) with **no redaction in v1**, and the inbox returns a last-message preview. Participant blocks and previews must use an explicit field whitelist (never `UserResource`), and bodies must never be request-logged. | scope non-goals `:61`; `BookingController.php:306-310`; `UserResource.php:53-54,75-86` |
| 8 | **Medium** | `cascadeOnDelete` on listing *and* user deletions destroys the conversation history of the *other* party and any abuse evidence. A host under complaint can erase the thread by deleting the listing. | scope `:101-103`; `ROADMAP.md:294`; scope Open Q7 `:186` |
| 9 | **Medium** | Per-user limits are evadable: registration is 3/min/IP, email verification is nudge-only, tokens live 24h, and the throttle key is the user id — each new account gets a fresh budget. Multiplies spam and enumeration. | `AppServiceProvider.php:54-56,37-38`; `SESSION_NOTES.md:236`; vendor `ThrottleRequests.php:224-233` |
| 10 | **Low** | XSS: the design's "store plain text, render as text" is correct and sufficient for React. It must be pinned by a test and extended to any future email/push rendering. | architecture `:126`; scope AC7 `:113`; `ROADMAP.md:176` (S9) |
| 11 | **Low** | Message-body and mark-read validation gaps: empty/whitespace bodies, max length, and scoping `read_at` to `(conversation_id, sender_id != auth)`. | scope AC6 `:112`; design read route architecture `:122` |
| 12 | **Medium** | Spec defect: the gate as written is **unsatisfiable for long-term *personal*** rentals (`rent_personal.rental_duration = long_term` has no booking), which pressures implementers to open all `rent_personal`. Also the two design docs disagree on schema (`rent_personal_id` vs morph). | `StoreRentPersonalRequest.php:28`; `BookingController.php:100-104`; architecture `:91-96` vs `ROADMAP.md:294` |

---

## Threat model (established before reviewing)

**Entry points (proposed).** All under the existing authenticated group `auth:api` + `throttle:300,1` (`routes/api.php:100`), per architecture `:113`:
`GET /conversations`, `GET /conversations/unread-count`, `POST /conversations`, `GET /conversations/{id}/messages`, `POST /conversations/{id}/messages`, `POST /conversations/{id}/read`.

**Actors.**
- Anonymous → cannot reach any of these (`auth:api`).
- **Any registered account** — the actor that matters. Registration costs `3/min` per IP (`AppServiceProvider.php:54-56`); email verification is nudge-only/unenforced (`SESSION_NOTES.md:236`); a token lasts 24h with no refresh (`AppServiceProvider.php:37-38`). An attacker can hold many accounts cheaply.
- A listing owner (host) — receives messages.
- The operator/admin — no chat route is defined for them in v1.

**Valuable data.** Message bodies (plaintext; may contain phone/email/payment instructions), the participant graph (who is talking to whom about which property), and the real contact value that chat is meant to protect (the codebase treats email/phone as need-to-know: `BookingController.php:306-310`, `UserResource.php:53-54`).

**The abuse anchor — and its limit.** A thread can only start from a listing; `host_id` is the listing owner, `initiator_id` is the authenticated user (scope `:108`; architecture `:107`). This **does** prevent arbitrary user↔user DMs and host-initiated cold outreach (checked below). It does **not** provide *consent*: for `sale`/`rent_business`, "the listing is public" is treated as "the owner accepts messages from anyone", which is the entire abuse surface of Finding 1.

**Checked and not reachable (no finding).** Anonymous access; CSRF (bearer tokens, no cookie session — `config/auth.php:46-49`); SQL injection (Eloquent parameterisation; `after`/`limit` are integer cursors); token-in-URL (polling uses the `Authorization` header, unlike the SSE option that was rejected — architecture `:20,53`).

---

## Detail

### Finding 1 — High: confirmed v1 ships an unmoderated pre-booking contact channel

**Location:** `ROADMAP.md:279-281` (scope: "**any signed-in user** may message the listing owner"), `ROADMAP.md:287-290` (its own security gate: "report/block is a dependency for that path"), `ROADMAP.md:261-265` (P4 report/block + moderation — still "Remaining"); scope doc `:36-38` (D3: "Do not enable pre-booking contact before report/block exists").

**Path:** attacker registers one account (3/min per IP, verification unenforced — `AppServiceProvider.php:54-56`, `SESSION_NOTES.md:236`), enumerates listings (`GET /sales`, `/rent-business` are public, `routes/api.php:30-40`), and for each owner sends a first message. There is no report, no block, and no moderator in v1, so the host's only recourse is to ignore it.

**Impact:** the full abuse catalogue an open contact channel enables — harassment, spam, phishing links, and off-platform payment fraud (scope `:138-139`). The codebase's own design notes call this the "highest-abuse surface in the product" (scope `:38`).

**Why High, not Critical:** it requires a deliberate product decision (already taken), not a bypass. The severity is that the decision **contradicts the project's security-first rule** (`project-docs/AGENTS.md:3-11`: "cut a feature first") *and* the roadmap's own stated dependency. It is not a bug to fix later; it is a v1 scope that should not ship.

**Recommended fix (structural):** split the feature. Ship **only** the `rent_personal` booking-gated path in v1 (`ROADMAP.md:277-278`), which is safe because both parties already transacted. Gate `sale`/`rent_business` behind `12.8` (report/block + moderation) exactly as `ROADMAP.md:290` says. Do not build the open path "now and moderate later" — the messages are the harm and cannot be un-sent.

---

### Finding 2 — High: thread creation is unthrottled, so one account can contact every host

**Location:** architecture `:115-124` — the rate-limiting paragraph names only `chat-send` and `chat-poll`; the endpoint table's `POST /conversations` row (`:119`) carries no limiter. `ROADMAP.md:297` lists only `throttle:chat-send` + `chat-poll`.

**Path:** `POST /conversations` accepts a listing reference and creates a thread (idempotent via the uniqueness constraint). A loop over the public listing index opens one thread per host. The uniqueness constraint only stops *duplicates*; it does not bound first contact. Then 30 messages/thread (`chat-send`) is irrelevant — the reach is already achieved at creation.

**Impact:** platform-wide unsolicited-contact campaign from a single account, and with Finding 9 (cheap accounts) at scale. This is precisely the anti-spam behaviour the "abuse anchor" was supposed to bound.

**Why High:** first contact is the abuse-sensitive write. The design hardens the verb that can be repeated cheaply inside an existing relationship, and leaves unguarded the one that creates the relationship.

**Recommended fix:** a named limiter on start — e.g. `chat-start` per user (a few per hour), plus a distinct-target velocity cap mirroring the `ContactReveal` idiom (`UserProfileController.php:141-179`) so sequential *distinct hosts* is the signature that trips. Add it to the `AppServiceProvider.php:46+` registry beside the others.

---

### Finding 3 — High: the booking gate is per-listing, not per-host, and is not re-checked

The stated rule (scope `:68-69`, `ROADMAP.md:277-278`): for `rent_personal`, only a renter with a **confirmed/completed** booking may message that listing's host. Three distinct weaknesses.

**3a — Cross-listing bypass (the explicit question).** Listing ownership is a plain `user_id` on all three tables (`RentPersonal.php:14`, `RentBusiness.php:14`, `Sale.php:14`). One host commonly owns listings of more than one type. Because the gate is keyed to the *listing type* and the open path admits **any signed-in user** to `sale`/`rent_business` (`ROADMAP.md:279-281`), an attacker who wants to reach host H simply opens a thread on H's business listing or sale listing instead of the short-term one. The gate protects the *listing*, not the *person*.

**Path:** `POST /conversations {listable_type: rent_business, listable_id: <H's business listing>}` → succeeds for any signed-in user → conversation with H. No booking was ever made.

**3b — Evaluated only at creation.** The gate is a precondition of `POST /conversations`. If booking status is not re-validated at `POST /conversations/{id}/messages`, a thread born from a confirmed booking keeps accepting messages after the booking is cancelled/refunded. The scope's own AC10 makes this an open decision ("read-only or hidden", default read-only — scope `:116`, `:187`), i.e. it is not yet specified. A cancelled booking must not leave a live channel.

**3c — The gate is cheap to satisfy.** `BookingController::store` auto-confirms with a mock payment and no charge (`BookingController.php:144-146`). A renter can book any short-term listing for near-free and immediately qualify. The booking is a real speed bump (dates + availability, `:106-117`), not a barrier.

**Recommended fix (structural):** enforce the participation rule in one policy consulted at **both** create and send, and make the rule *about the pair*, not the row — if either participant category is gated, the gate applies to the whole conversation. Define cancellation as a hard "no new messages" state, not a UI choice. If the product genuinely wants pre-booking contact for `sale`/`rent_business` while short-term stays gated, accept 3a explicitly as a decision (it cannot be prevented without a host-level messaging policy) — do not treat it as a gate.

---

### Finding 4 — High: identity and morph keys must be server-derived and non-fillable

**Location:** architecture `:101` ("`sender_id` … set server-side … never from the request body"); scope `:108` (AC2). The design correctly states this for `sender_id` but does not state it for the others.

**Risk.** The conversation is the abuse anchor *only* if the server owns four facts: who the initiator is, who the host is, which listing anchors the thread, and that the listing's `listable_type` is one of `Sale`/`RentPersonal`/`RentBusiness`. If `Conversation`/`Message` use `$fillable` that includes `host_id`/`initiator_id`/`listable_type`, or the start request reads `host_id` from input, then:
- an attacker can target an arbitrary user as `host_id` (defeats the anchor entirely — direct unsolicited DM), and
- a client-supplied `listable_type` is an arbitrary model class passed to `morphTo` resolution, not a property reference.

**Precedent to follow:** `Rating` deliberately excludes `rater_id`, `host_id`, `rateable_type`, `rateable_id`, `booking_id` from `$fillable` and derives them from auth + the route binding (`Rating.php:14-28`, controller `RatingController.php:59-70`). The chat models must do the same, and the type must pass through a server-side whitelist / morph map, never the raw request value.

**Also decide:** `read_at` and `last_message_at` are server-owned state. Accepting them from the message body lets a sender forge read state or inbox ordering.

**Recommended fix:** `$fillable` on both models contains only `body` (and nothing identifying); every FK and the morph type are assigned from server-resolved objects. Server-side whitelist for the listing type. This is the "make the bad state unrepresentable" fix, not a validation call repeated per route.

---

### Finding 5 — Medium: IDOR coverage and the existence oracle

**Location:** architecture `:113` proposes one membership check in one policy; scope AC3 `:109` requires 404/403 with no body leak; the project's precedent is `BookingController::hostBookings` ("No host_id query parameter is accepted (IDOR guard)", `BookingController.php:194-203`).

**Why it is still a finding pre-build:** the classic failure is coverage — the policy is applied to the message routes and forgotten on `read` or `unread-count`, or the list route honours a `host_id`/`initiator_id` query param. The design says the right thing; the build must make it structural (a route-level `authorize('view', $conversation)` / scoped binding) rather than six inline checks a future route can miss.

**Enumeration:** conversation ids will be sequential. Returning `403` to a non-participant and `404` to a missing id is a live existence oracle. Return `404` uniformly for both (mirrors the "no message bodies leak" intent). This is cheap and should be pinned by a test.

---

### Finding 6 — Medium: unclamped poll/list input and poll cost

**Location:** architecture `:118-124`. `GET /conversations/{id}/messages?after={id}&limit=` and the list endpoint are client-driven. A named `chat-poll` limiter bounds *requests*, not rows per request.

**Risk/impact:** `limit=1000000` or `per_page=100000` forces a large scan/serialisation — a cheap memory/DoS from a single authenticated client, and a self-inflicted one from a client bug (the design itself flags the latter, `:124`).

**Recommended fix:** clamp server-side exactly as the codebase already does in two places — `RatingController.php:142-143` and `UserProfileController.php:196-198` (`max(1, min($n, cap))`). Cast `after` to int. Ensure the unread-count query rides `(host_id, last_message_at)` / `(initiator_id, last_message_at)` indexes (`ROADMAP.md:294`) or it is a full scan on every poll.

---

### Finding 7 — Medium: PII in payloads, previews and logs

**Location:** scope non-goal `:61` ("no auto-redaction of phone/email in v1"); architecture `:117` (list includes a last-message preview).

**Risks.**
- **Participant blocks.** If the implementer reaches for `UserResource` to render "who am I talking to", the `withContact()`/`withoutSensitive()` gate (`UserResource.php:11-25,53-54`) decides whether email/phone ride along. `withoutSensitive()` is the safe call, but the safer move is a local explicit whitelist like `BookingController.php:306-310` (id, first_name, last_name, profile_picture_url) — the same decision the host-bookings card already made.
- **Bodies as PII.** v1 stores phone/email/payment instructions in plaintext with no redaction and no moderator view. If a moderation/admin queue is added later, it needs its own access control; today, the only protection is transport encryption and conversation membership.
- **Logs.** Laravel request/exception logging must not capture message bodies. A body echoed into an error log is a PII leak independent of the access checks.

**Recommended fix:** explicit response whitelists for participant and preview; never log `body`; document that v1 chat content is unmoderated plaintext and keep the moderation queue (Finding 1) as its access boundary.

---

### Finding 8 — Medium: cascade delete erases the other party's history and abuse evidence

**Location:** scope `:101-103` ("Deleting a listing … or a user cascades via FK to conversations/messages"), `ROADMAP.md:294` ("cascade FKs"). Listing models have **no** soft-delete/status column (checked: no `SoftDeletes`, no `status`/`is_active` in `Sale.php`/`RentBusiness.php`/`RentPersonal.php`), so `destroy` is a hard delete.

**Impact:** a host facing a harassment complaint deletes the listing and the thread (and the evidence) vanishes for the complainant. Account deletion likewise removes the counterparty's record, which collides with AC11 ("their conversations/messages no longer appear to the other party" — scope `:117`) and with the product's own default of "soft-hide (not delete) with a delisted listing … so history survives for dispute resolution" (scope Open Q7 `:186`).

**Recommended fix:** soft-delete listings; on listing deletion set conversations read-only and retain them; on account deletion anonymise/tombstone the sender rather than cascade-deleting rows both parties can see. Retention is a security control here, not just a product nicety.

---

### Finding 9 — Medium: per-user limits are evadable with cheap accounts

**Location:** `AppServiceProvider.php:54-56` (register 3/min/IP), `SESSION_NOTES.md:236` (verification nudge-only), `AppServiceProvider.php:37-38` (24h tokens), vendor `ThrottleRequests.php:224-233` (throttle key is the authenticated user id).

**Impact:** every limiter recommended above scales *with* the attacker: each new account carries its own `chat-start`/`chat-send` budget and its own 24h token. Registration at 3/min/IP banks thousands of accounts per day. This is the same structural multiplier documented in `audits/2026-10-12-security-expert-profile-contact-exposure.md` (Finding 2).

**Recommended fix:** do not rely on per-user limits alone for the open path. Add IP-keyed limits in addition to user-keyed ones on `chat-start`, and consider requiring a verified email or a minimum account age before the *first* outbound message on a `sale`/`rent_business` thread. Verification is currently unenforced (`SESSION_NOTES.md:236`), so this is only effective if enforcement is turned on for chat.

---

### Finding 10 — Low: XSS is designed away; pin it

**Location:** architecture `:126` ("Store as plain text; render as text"), scope AC7 `:113`, precedent S9 `ROADMAP.md:176` (raw-HTML sink closed).

**Assessment:** React escapes text by default, so text-only rendering is safe. This is a design requirement to *keep*: no markdown-to-HTML, no `dangerouslySetInnerHTML`, no preview rendered raw. Two extensions matter: (1) enforce the max length and strip nothing else (stripping is not sanitisation); (2) when the deferred email/push notification layer arrives (architecture `:75`), it must treat the body as text, not interpolate it into HTML. Pin with a test that sends `<script>` and asserts the API returns the literal string and no sink is used.

---

### Finding 11 — Low: message-body and mark-read validation

**Location:** scope AC6 `:112`; design read route architecture `:122`.

- `body`: enforce non-empty after trim, max length server-side (e.g. 2000), and reject arrays/JSON — a `string` rule, not `max` alone. An empty body wastes a poll round-trip and can be used to flood.
- `read_at` / mark-read: update only rows where `conversation_id = {id}` **and** `sender_id != auth`, so a participant cannot mark their own messages read or reach across conversations through a message id. Re-check membership first (Finding 5).

---

### Finding 12 — Medium: the gate is unsatisfiable for long-term personal rentals, and the two designs disagree on schema

**Location:** `StoreRentPersonalRequest.php:28` (`rental_duration` may be `long_term`), `BookingController.php:100-104` (only `short_term` can be booked → a `long_term` `rent_personal` listing has **no** bookings); scope `:68` gates all `rent_personal` on a booking; architecture `:91-96` models `rent_personal_id` with `unique(renter_id, host_id, rent_personal_id)`, while `ROADMAP.md:294` models a morph (`listable_type`, `listable_id`).

**Impact:** a host whose only listing is a long-term personal rental can never be messaged — and an implementer under delivery pressure is likely to "fix" that by opening all `rent_personal`, silently reintroducing Finding 1 for the most booking-sensitive category. Separately, the senior-dev schema cannot anchor `sale`/`rent_business` at all; only the morph schema matches the confirmed scope. Building against the wrong one is a rewrite.

**Recommended fix:** resolve the spec before `12.1`. Decide explicitly: is a `long_term` `rent_personal` treated as an open-contact listing (like `rent_business`), or is it out of scope for chat in v1? Adopt the morph schema (`ROADMAP.md:294`) and enforce the listing type via a whitelist (Finding 4).

---

## Checked, found nothing (complete, not a clearance)

- **Anonymous access to any chat route** — all six sit inside `auth:api` (`routes/api.php:100`); no route was proposed outside it. No finding.
- **CSRF** — stateless Passport bearer tokens, no cookie session (`config/auth.php:46-49`); not applicable.
- **SQL injection via the cursor/poll query** — `after`/`limit` are integer cursor values over an index (`(conversation_id, id)`, architecture `:105`); parameterised by Eloquent. The residual risk is the missing clamp (Finding 6), not injection.
- **Token leakage in URLs** — polling sends the bearer in the `Authorization` header (architecture `:53`); the SSE token-in-query anti-pattern was correctly rejected (`:20`). No finding.
- **Host-initiated cold outreach** (non-goal, scope `:62`) — structurally prevented: `initiator_id` is always the authenticated user and self-message on your own listing is refused, so a host cannot open a thread aimed at a user. A host *can* still contact another host by acting as a renter on that host's listing; that is the intended direction, not cold outreach. No finding.
- **Arbitrary user↔user DM** — prevented by the listing anchor *provided* Finding 4 holds (server-derived `host_id`/`listable_id`, no raw user id accepted). No finding under the design as specified.
- **Existing code regressions** — this is a pre-build review; no chat code exists (`grep -rin "conversation|messages" backend frontend` returned nothing but the unrelated `AlertMessage.jsx`). Nothing outside scope was found in the code I read.

---

## Pre-build gate — decisions required before `12.1`

Per `project-docs/AGENTS.md:3-11` and `TEAM.md:53-56` ("Security is a stop, not a note"), two human decisions are required:

1. **Does v1 ship the open `sale`/`rent_business` path at all?** If not, `ROADMAP.md:279-281` narrows to the `rent_personal` booking-gated path and Findings 1 and 3a largely disappear. If yes, the decision must be explicit and paired with report/block (`12.8`) or it is a knowing acceptance of an unmoderated harassment channel.
2. **What does "confirmed booking" mean over time?** Define cancellation/refund as a hard stop on new messages (Finding 3b) and resolve the `long_term` `rent_personal` case (Finding 12).

The remaining findings (2, 4–11) are implementation requirements; none should be deferred to "we'll add tests later" — AC-level tests for each rejection path are already called for at `ROADMAP.md:298`.

---

### Evidence rule

Every claim above cites a `file:line` in the two design documents, `ROADMAP.md`, or the codebase. No application code was written; `ROADMAP.md` was not edited. The chat subsystem is greenfield — verified by grep for `conversation|messages|chat|in-app` across `backend/` and `frontend/`, which returned no chat code (only the unrelated `AlertMessage.jsx`).
