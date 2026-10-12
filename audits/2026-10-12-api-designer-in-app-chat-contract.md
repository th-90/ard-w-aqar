# In-App Chat (Renter ↔ Host) — HTTP Contract

**Date:** 2026-10-12
**Agent:** api-designer
**Scope:** HTTP contract for the in-app renter↔host chat feature. Design only — no application code written, `ROADMAP.md` not edited.
**Status:** Contract proposal, ready for security-expert review before build.
**Inputs:** `audits/2026-10-12-senior-dev-in-app-chat-architecture.md`, `audits/2026-10-12-product-analyst-in-app-chat-scope.md`, and the live surface in `backend/routes/api.php`.

---

## Summary

**One transport, one auth boundary, one error handler.** Eight routes under the existing
`auth:api` + `throttle:300,1` group (`backend/routes/api.php:100`), MySQL storage, short
polling, no new dependency. Two deliberate divergences from house convention, both called out
below: the message feed uses an **id cursor** instead of the house offset `meta` block, and
`reason` slugs are added to refusal errors.

### Decision log (what is fixed, and why)

| # | Decision | Rationale |
|---|----------|-----------|
| D1 | Mount under the **existing `/api`** with no version segment | The whole API has no version segment today (`backend/routes/api.php:100`); adding one for chat alone would fracture the surface. Additive-only within the chat namespace. |
| D2 | **Offset pagination** for the two inbox endpoints; **id cursor** for the message poll | Inboxes match the house `meta {current_page,last_page,per_page,total}` block (`RatingController.php:168-173`). The message feed is append-only, so offset paging would duplicate/skip rows under load — a cursor on `messages.id` is the correct tool (prior audit, `audits/2026-09-27-full-review/2026-09-27-api-designer-contracts.md:104-119`). |
| D3 | **Idempotent "start conversation" by natural key**, no `Idempotency-Key` header | The uniqueness constraint `(listable_type, listable_id, initiator_id)` makes the resource self-identifying; a repeat POST can only return the existing row. A client key would be a second, weaker guard (see §Idempotency). |
| D4 | Participant check is **one guard**, used by every conversation route | `auth id ∈ {host_id, initiator_id}`. Matches the single-check pattern at `RatingController.php:225`. Kept in one policy so it cannot be forgotten on one route. |
| D5 | `sender_id` / `host_id` / `initiator_id` are **never accepted from the client** | Server-derived, matching `RatingController.php:26-28,61-68` and the contact-metered field whitelist at `BookingController.php:311-322`. |
| D6 | Refusals carry a stable **`reason` slug** alongside `message` | Precedent already in the codebase: `bootstrap/app.php:59-64` and `PasswordResetController.php:44`. Gives the client one branch point without inventing a new envelope. |
| D7 | Message **send is not idempotent**; retry is by reconcile-poll, not resend | Append-only by design (product scope "no edit/delete"). A failed send is resolved by the next poll, not a blind retry (§Partial failure). |

### Endpoint list

All paths are under `http://…/api`. Full path, method, limiter and every status code:

| # | Method | Path | Success | Failure codes | Limiter (on top of group `throttle:300,1`) |
|---|--------|------|---------|---------------|--------------------------------------------|
| 1 | `GET` | `/conversations` | 200 | 401 | `chat-poll` |
| 2 | `GET` | `/host-conversations` | 200 | 401 | `chat-poll` |
| 3 | `GET` | `/conversations/unread-count` | 200 | 401 | `chat-poll` |
| 4 | `POST` | `/conversations` | **201** created / **200** existing | 401, 403, 404, 422, 429 | `chat-start` |
| 5 | `GET` | `/conversations/{conversation}` | 200 | 401, 403, 404 | `chat-poll` |
| 6 | `GET` | `/conversations/{conversation}/messages` | 200 | 401, 403, 404, 422 | `chat-poll` |
| 7 | `POST` | `/conversations/{conversation}/messages` | 201 | 401, 403, 404, 422, 429 | `chat-send` |
| 8 | `POST` | `/conversations/{conversation}/read` | 200 | 401, 403, 404, 422 | (group) |

`{conversation}` is the numeric id of a `conversations` row. Routes 1–8 go inside the existing
protected group at `backend/routes/api.php:100`; nothing is added to the public group.

**Route-order requirement (implementation note):** register `GET /conversations/unread-count`
(route 3) **before** `GET /conversations/{conversation}` (route 5). Otherwise the implicit
route-model binding captures `unread-count` as an id and returns a 404. There is no such
collision today; this is the one new ordering constraint.

---

## Conventions this contract matches (with citations)

These are read from the live code, not assumed.

| Convention | Live evidence | How chat follows it |
|---|---|---|
| Auth boundary | `auth:api` + `Route::middleware(['auth:api', 'throttle:300,1'])` at `backend/routes/api.php:100` | All 8 routes sit in that group; no new guard, no token in a query string |
| Bearer only, 24h, re-login on 401 | `AppServiceProvider.php:37-38`; `config/auth.php` passport guard | Chat adds no token surface |
| Named rate limiters via `RateLimiter::for` | `AppServiceProvider.php:46-135`, keyed `'user:'.getAuthIdentifier()` at lines 58-62, 124-128 | `chat-start`, `chat-send`, `chat-poll` registered the same way |
| Collection envelope | `data` + `meta {current_page,last_page,per_page,total}` — `RatingController.php:157-174`, `BookingController.php:176-186` | Routes 1–2 use it unchanged |
| Mutation envelope | `{message, data}` — `RatingController.php:72-75`, `BookingController.php:150-153` | Routes 4, 7, 8 |
| Single-resource envelope | `{data}` — `BookingController.php:33-40`, `RatingController.php:239-241` | Routes 3, 5, 6 |
| Error body | `{message}` — `RatingController.php:38-41`; `{message, reason}` — `bootstrap/app.php:59-64`; validation 422 `{message, errors{field:[…]}}` | §Error contract |
| Listing type discriminator | `sale \| rent_personal \| rent_business` — `FavouriteController::TYPE_MAP`, `FavouriteController.php:21-37` | `listable_type` uses the same three strings (server maps string → model class; never accept a class name) |
| Counterpart payload whitelist | `id, first_name, last_name, profile_picture_url, country` — `BookingController.php:313-321`; email/phone deliberately excluded (`BookingController.php:306-310`) | Same five fields, no email/phone in any chat payload |
| Own-listing refusal | 403 `{message}` — `BookingController.php:94-98` | `POST /conversations` on own listing → 403 `reason: own_listing` |
| "Owner" of a listing | `user_id` on `Sale`/`RentPersonal`/`RentBusiness` (`Sale.php:13`, `RentPersonal.php:14`, `RentBusiness.php:13`) | `host_id` is always derived from `listing.user_id` |
| Short-term gate message | 422 `"Only short-term rentals can be booked online…"` — `BookingController.php:100-104` | Chat's gate is narrower (booking required) and is a 403, see §Authorization |
| Booking states | enum `pending, confirmed, cancelled, completed` — `migrations/2026_09_14_124553_create_bookings_table.php:41` | "Confirmed booking" = `status IN ('confirmed','completed')` |
| Text sanitisation | trim + strip NUL in `prepareForValidation` — `StoreRatingRequest.php:62-69`; max length 2000 — `StoreRatingRequest.php:31` | Message body uses the same pre-validation and the same 2000 cap |
| Contact fields are gated | `UserResource.php:53-54,72-86` (`hideContact`/`withContact`) | Chat never routes a participant through `UserResource`; counterparts use the inline whitelist above |

---

## Response envelope

### Success

```jsonc
// Collection (routes 1, 2)
{ "data": [ /* Conversation */ ], "meta": { "current_page": 1, "last_page": 3, "per_page": 20, "total": 41 } }

// Message feed (route 6) — cursor meta, see §Pagination
{ "data": [ /* Message */ ], "meta": { "conversation_id": 12, "oldest_id": 400, "newest_id": 449, "has_more": false, "has_older": false, "limit": 25 } }

// Single resource (routes 3, 5)
{ "data": { /* … */ } }

// Mutation (routes 4, 7, 8)
{ "message": "Message sent.", "data": { /* Message */ } }
```

### Failure

One shape for every failure, so a client writes **one** error handler:

```jsonc
// Any 4xx/5xx that is not validation
{ "message": "You are not part of this conversation.", "reason": "not_a_participant" }

// 422 validation (Laravel FormRequest default — unchanged from the rest of the API)
{ "message": "The given data was invalid.", "errors": { "body": ["The body field is required."] } }

// 429 (Laravel default body; headers do the work)
{ "message": "Too Many Attempts." }   // + Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining
```

- `message` is always safe to show a person. It never names a model class, SQL, env key, or
  another user's id.
- `reason` (when present) is a stable machine slug; clients branch on it, never on prose.
  Precedent: `bootstrap/app.php:59-64`, `PasswordResetController.php:44`.
- **Internal-identifier warning (must be closed at implementation):** there is no renderer for
  `ModelNotFoundException` in `bootstrap/app.php:50-68` (only `SocialAuthException` is handled).
  Laravel's default body for a failed route binding includes the internal model class name.
  Either the contract's 404 must be produced by a caught binding failure returning
  `{"message": "Conversation not found."}`, or a global renderer is added. This is a
  cross-cutting fix — see §Handoff.

### Reason slugs (the complete set)

| `reason` | HTTP | Endpoint | Meaning |
|---|---|---|---|
| `own_listing` | 403 | 4 | You cannot start a thread about your own listing |
| `booking_required` | 403 | 4 | Short-term personal rental: no confirmed/completed booking by you on this listing |
| `not_a_participant` | 403 | 5, 6, 7, 8 | Authenticated user is neither `host_id` nor `initiator_id` |
| `conversation_read_only` | 403 | 7 | Anchoring booking is cancelled (**open decision**, §Open decisions O2) |
| *(none — validation)* | 422 | 4, 6, 7, 8 | Field errors in `errors{}`; no `reason` needed |

No `reason` for 401/404/429 — those are transport-level and the client acts on the status code.

---

## Endpoints in detail

### 1. `GET /conversations` — my inquiries (as initiator)

List threads where the authenticated user is the **non-owner participant** (`initiator_id`).
Mirrors the "as renter" scoping of `GET /my-bookings` (`backend/routes/api.php:195`).

- **Query:** `page` (int, ≥1, default 1), `per_page` (int, 1–50, default 20 — clamp follows
  `RatingController.php:142-143`).
- **Sort:** `last_message_at DESC, id DESC` (stable tiebreak on `id`).
- **200** → collection envelope; each item is a `Conversation` (§Shapes).
- **401** unauthenticated.
- No `host_id`/`user_id` query parameter is read; scope is server-side only. (Forbidden pattern
  per `project-docs/SESSION_NOTES.md:80`.)

### 2. `GET /host-conversations` — received inquiries (as host)

List threads where the authenticated user is `host_id`. Separate route, not a filter param, to
match the `my-bookings` / `host-bookings` split (`backend/routes/api.php:195-196`) and to keep
"no `host_id` param is honoured" (product AC4, `2026-10-12-product-analyst-in-app-chat-scope.md:110`).

- Query, sort, envelope: identical to route 1.
- **401** unauthenticated.

### 3. `GET /conversations/unread-count` — badge poll

Cheap endpoint for the case where no thread is open; returns no message bodies (matches the
architecture note, `2026-10-12-senior-dev-in-app-chat-architecture.md:118`).

- **200:**
  ```json
  { "data": { "unread_count": 3 } }
  ```
  `unread_count` = messages in any conversation the user participates in, not sent by the user,
  with `read_at IS NULL`. One `COUNT(*)` over the `(conversation_id, id)` index, no joins.
- **401** unauthenticated.

### 4. `POST /conversations` — start / find a thread (idempotent)

**Request**
```json
{ "listable_type": "rent_personal", "listable_id": 5 }
```
`listable_type` ∈ `sale | rent_personal | rent_business` (the `FavouriteController::TYPE_MAP`
strings, `FavouriteController.php:21-37`). Server maps the string to the model class; a class
name in the payload is rejected by the `in:` rule.

**Behaviour**
1. Resolve listing by type+id → **404** if absent.
2. `listing.user_id === auth.id` → **403** `reason: own_listing` (mirrors `BookingController.php:94-98`).
3. If `listable_type === "rent_personal"` **and** the listing is `rental_duration === "short_term"`,
   require a booking with `rent_personal_id = listing.id`, `renter_id = auth.id`,
   `host_id = listing.user_id`, `status IN ('confirmed','completed')`
   (`migrations/2026_09_14_124553_create_bookings_table.php:41`). Absent → **403** `reason: booking_required`.
   Long-term personal, business and sale skip this gate (confirmed scope, 2026-10-12).
4. Find-or-create on the natural key `(listable_type, listable_id, initiator_id = auth.id)`.
   - created → **201** `{"message":"Conversation started.","data":{Conversation}}`
   - existed → **200** `{"message":"Conversation already exists.","data":{Conversation}}`
   - the same `data` shape in both cases, so the client branches only on status.

**Status codes:** 201, 200, 401, 403 (`own_listing` / `booking_required`), 404, 422, 429.

### 5. `GET /conversations/{conversation}` — thread header

Returns the conversation object (counterpart, listing snippet, unread count, read-only flag).
Participant-only. Suitable for a deep link.

- **200** `{ "data": {Conversation} }`
- **401** / **403** `not_a_participant` / **404** unknown id.

### 6. `GET /conversations/{conversation}/messages` — cursor poll

**Query**
| Param | Type | Default | Notes |
|---|---|---|---|
| `after` | int ≥ 0 | omitted | Exclusive lower bound on `messages.id` |
| `limit` | int 1–50 | 25 | Clamp `min(max(n,1),50)` |

**Behaviour**
- `after` present: `WHERE conversation_id = ? AND id > after ORDER BY id ASC LIMIT limit`.
- `after` absent (initial load): the **latest** `limit` rows (`ORDER BY id DESC LIMIT limit`),
  re-sorted ascending in the body, so the client starts at the tail of the thread. No backward
  scroll-back in v1 (see §Deliberately not specified).
- Participant-only; non-participant → **403** `not_a_participant`.
- **200** → cursor envelope (§Pagination).

**Poll cadence (client contract):** conversation open → every 10 s with
`after = meta.newest_id`; stop on blur. No conversation open → poll route 3 every 30–60 s.
Cadence is enforced server-side by `chat-poll`, not by client good manners
(`2026-10-12-senior-dev-in-app-chat-architecture.md:70-74`).

### 7. `POST /conversations/{conversation}/messages` — send

**Request**
```json
{ "body": "Is the apartment available in July?" }
```
- `body`: required, string, 1–2000 chars. Same cap and the same trim + NUL-strip
  `prepareForValidation` as `StoreRatingRequest.php:31,62-69`.
- Any `sender_id` in the payload is **ignored**; the server sets it from `auth.id`.
- Stored and returned as **plain text**; clients render it as text, never as HTML (product AC7).

**Behaviour**
1. Participant-only → **403** `not_a_participant`.
2. If the thread is read-only → **403** `conversation_read_only` (**open decision O2**).
3. Insert message + update `conversations.last_message_at` in one transaction.
4. **201** `{"message":"Message sent.","data":{Message}}`.

**Status codes:** 201, 401, 403, 404, 422 (empty/over-length body), 429.

### 8. `POST /conversations/{conversation}/read` — mark read

POST (not PATCH) to match the project's explicit action routes and its GET/POST/PUT/DELETE-only
surface (`backend/routes/api.php`, no PATCH anywhere).

**Request** (all optional)
```json
{ "last_read_message_id": 449 }
```
- When supplied, it must belong to this conversation, else **422** with
  `errors.last_read_message_id`.
- When omitted, marks every message in the thread read (serves product AC8 on open).

**Behaviour:** sets `read_at` on the participant's unread incoming messages up to that id.
Naturally idempotent — repeating it is a no-op. Participant-only.

- **200** `{"message":"Marked as read.","data":{"unread_count":0}}`
- **401** / **403** / **404** / **422**.

---

## Object shapes

### `Conversation`

```jsonc
{
  "id": 12,
  "listable_type": "rent_personal",     // sale | rent_personal | rent_business
  "listable_id": 5,
  "listing": {                          // minimal snippet — never the full listing resource
    "id": 5,
    "listable_type": "rent_personal",
    "name": "Sea-view apartment, Jounieh",
    "location": "Jounieh",
    "primary_photo_url": "/storage/…"
  },
  "counterpart": {                      // the OTHER participant; inline whitelist
    "id": 3,
    "first_name": "Rami",
    "last_name": "K.",
    "profile_picture_url": "/storage/…",
    "country": "LB"
  },
  "last_message": {                     // null for a brand-new thread
    "id": 449,
    "sender_id": 8,
    "body": "Is the apartment available in July?",
    "created_at": "2026-10-12T09:30:00.000000Z"
  },
  "unread_count": 2,
  "is_read_only": false,                // true when the anchoring booking is cancelled (O2)
  "last_message_at": "2026-10-12T09:30:00.000000Z",
  "created_at": "2026-10-11T18:02:00.000000Z"
}
```

- `counterpart` uses exactly the `BookingController.php:313-321` whitelist: `id`, `first_name`,
  `last_name`, `profile_picture_url`, `country`. **No `email`, no `phone_number`** — the same
  deliberate omission as host bookings (`BookingController.php:306-310`).
- `host_id` and `initiator_id` are **not** exposed. The client does not need them: it only ever
  needs "who is the other party" (`counterpart`) and "whose message is this" (`is_mine`).

### `Message`

```jsonc
{
  "id": 449,
  "conversation_id": 12,
  "sender_id": 8,
  "body": "Is the apartment available in July?",
  "is_mine": true,                          // server-computed: sender_id === auth.id
  "read_at": null,                          // set when the recipient has read it
  "created_at": "2026-10-12T09:30:00.000000Z"
}
```

No `updated_at`: messages are append-only (product scope, `2026-10-12-product-analyst-in-app-chat-scope.md:103`).

---

## Pagination & cursor

| Endpoint | Strategy | Envelope | Stable sort |
|---|---|---|---|
| 1, 2 inbox | Offset (`paginate`) | `meta {current_page,last_page,per_page,total}` | `last_message_at DESC, id DESC` |
| 6 message poll | Cursor on `messages.id` | `meta {conversation_id,oldest_id,newest_id,has_more,has_older,limit}` | `id ASC` |

**Why the split.** Offset paging is correct for a bounded, sortable inbox and matches the house
block verbatim. It is wrong for an append-only feed: a message arriving between page 1 and page 2
shifts every later row, causing duplicates and gaps (prior audit, `audits/2026-09-27-full-review/2026-09-27-api-designer-contracts.md:104-119`). `messages.id` is monotonic and covered by the
`(conversation_id, id)` index, so `id > after` is an index range scan, not a sort
(`2026-10-12-senior-dev-in-app-chat-architecture.md:105`).

**Cursor semantics (exhaustive):**
- `after` omitted → latest `limit`, `has_older = true` if older rows exist, `has_more = false`.
- `after` present → rows with `id > after` ascending; `has_more = true` if the page was truncated
  by `limit` (client should poll again immediately with the new `newest_id` before waiting).
- Empty result → `data: []`, `newest_id` echoes `after` (or `null` on a truly empty thread),
  `oldest_id: null`.
- Client next poll: `after = meta.newest_id`.

**Hard caps:** `per_page` ≤ 50, `limit` ≤ 50. No search, no date filter, no arbitrary sort in v1
(unbounded `LIKE` over message bodies is a cost surface with no product requirement yet). Adding
a filter later is additive; changing the sort key or the cursor field is breaking.

---

## Idempotency

### `POST /conversations` — idempotent by natural key

The resource is uniquely identified by `(listable_type, listable_id, initiator_id)`. The server
derives all three (type+id from the body, `initiator_id` from the token), so a client cannot mint
a second identity for the same intent. Replay returns **200** with the existing row; first call
returns **201**. This is stronger than an `Idempotency-Key` header: a key only dedupes the exact
retry, whereas the natural key dedupes *any* request for the same thread.

**Concurrent double-POST:** the unique constraint rejects the loser; the handler catches the
unique violation, re-reads the row, and returns **200** (same body as a normal replay). The
contract does **not** return 409 here — a second start is not a conflict, it is the same resource.
`Idempotency-Key` is deliberately **not** part of this contract.

### `POST /conversations/{id}/read` — idempotent

Sets a read pointer to an absolute message id; re-running is a no-op by construction.

### `POST /conversations/{id}/messages` — **not** idempotent (by decision)

Append-only. A retried send creates a duplicate message. There is no server-side dedupe in v1.

**Retry contract:** a client that times out on send must **not** blind-retry. It polls
`GET /messages?after={last_confirmed_id}`; if the message is present, the send succeeded and is
reconciled locally; if absent, it may resend. This needs no new infrastructure and cannot
double-apply. *Future additive path:* a per-conversation `client_message_id` with a unique index,
if duplicate sends become a real observed problem — not built now (YAGNI).

### Partial failure

- **Send (route 7):** message INSERT + `last_message_at` UPDATE run in **one transaction**; a
  crash leaves neither applied. The only observable partial state is "client saw a timeout but the
  row committed" — handled by the reconcile-poll rule above, since the feed is authoritative.
- **Read (route 8):** a single bulk `UPDATE`; no partial state.
- **Start (route 4):** find-or-create inside one transaction; the unique constraint is the
  backstop if two requests race past the read.

---

## Rate limits

Register beside the existing limiters in `AppServiceProvider::boot()`
(`AppServiceProvider.php:46-135`), same `Limit::perMinute(n)->by('user:'.id)` idiom as
`profile-update` (lines 58-62) and `password-set` (lines 124-128). All keyed on **identity**
(user id), not IP — matching the project's authenticated limiters.

| Limiter | Applied to | Limit | Rationale |
|---|---|---|---|
| `chat-start` | route 4 | 10/min per user | Thread creation is the abuse-sensitive verb (enumeration/spam); a real user starts far fewer |
| `chat-send` | route 7 | 30/min per user | Message flood / harassment / phishing-volume control (product AC9) |
| `chat-poll` | routes 1, 2, 3, 5, 6 | 120/min per user | Generous for a 10 s cadence with several tabs, but bounded so a client bug cannot become a self-inflicted DoS (`2026-10-12-senior-dev-in-app-chat-architecture.md:124`) |

The group `throttle:300,1` (`backend/routes/api.php:100`) still applies underneath as the outer
ceiling.

**429 contract:** body `{"message":"Too Many Attempts."}` plus `Retry-After` and the
`X-RateLimit-*` headers. The prior audit flagged that header emission on this project's limiters
has **not been verified** (`audits/2026-09-27-full-review/2026-09-27-api-designer-contracts.md:81-101`).
Named `RateLimiter::for` limiters are expected to emit them, but this must be confirmed by
`qa-tester` with a `curl -i` before the client is allowed to depend on `Retry-After`.

---

## Authorization model (the one guard)

Every conversation route calls the same check:

```
conversation.host_id === auth.id  OR  conversation.initiator_id === auth.id
```

- Implemented once (policy / query scope), so a new route cannot accidentally skip it. This is the
  shared-function rule applied to access control; the pattern precedent is the single check at
  `RatingController.php:225`.
- Non-participant on routes 5–8 → **403** `reason: not_a_participant`.
  *Tradeoff (invite security review):* a 403 confirms the conversation id exists. Ids are
  auto-increment and not secret, and 403 matches the house convention (`RatingController.php:38-41`).
  A 404-for-everyone response would hide existence but diverge from the house and complicate the
  client. Flagging it explicitly rather than deciding silently.
- The inbox routes never read a `host_id`/`user_id` parameter; scope is `auth.id` only
  (product AC4; forbidden pattern `project-docs/SESSION_NOTES.md:80`).
- The thread's `host_id` is always `listing.user_id` derived server-side; `initiator_id` is always
  `auth.id`. Neither is accepted from input (D5).

**Bootstrap gate for short-term personal rentals:** `booking_required` requires a
`confirmed|completed` booking (`migrations/2026_09_14_124553_create_bookings_table.php:41`).
Long-term personal, business and sale are open to any signed-in non-owner (confirmed user scope,
2026-10-12). This is the product decision the product-analyst deferred at
`2026-10-12-product-analyst-in-app-chat-scope.md:69-73`.

---

## Versioning & backwards compatibility

- **Strategy:** no version segment; the whole API lives at `/api` (`backend/routes/api.php:100`).
  Chat is mounted there. The prior audit's recommendation to adopt `/api/v1` is a repo-wide
  decision, not a chat decision — if it lands, chat moves with the rest; do not version chat alone.
- **What is safe (additive):** new optional response fields, new optional query params, new
  nullable fields on `Conversation`/`Message`, new endpoints, new `reason` slugs.
- **What is breaking:** changing a field's type or meaning, removing/renaming a field, changing the
  message sort order or the cursor field, changing the offset `meta` keys, changing 201↔200 on
  start, removing a `reason` slug a client branches on.
- **Deprecation window:** none applies yet — nothing is released and no client depends on these
  shapes. Once a client ships, additive-only until an explicit versioning migration; a breaking
  change needs a new field or segment plus a stated sunset.

---

## Acceptance-criteria traceability

| AC (product scope) | Covered by |
|---|---|
| AC1 start creates with derived ids; repeat reuses thread | route 4; D3 |
| AC2 `sender_id` = auth regardless of payload | route 7; D5 |
| AC3 non-participant gets 403/404, no body leak | `not_a_participant`; §Authorization |
| AC4 host sees only their own; no `host_id` param | route 2 |
| AC5 cannot start on own listing | `own_listing` (route 4) |
| AC6 over-length/empty body → 422, no row | route 7 validation |
| AC7 `<script>` rendered as text | plain-text storage; §route 7 |
| AC8 open thread clears unread | route 8; route 3 |
| AC9 flood → 429 | `chat-send` |
| AC10 cancelled booking rule | `is_read_only` + `conversation_read_only` (open O2) |
| AC11 account deletion removes thread | data layer (cascade) — outside HTTP contract |
| AC12 web-only v1 | client decision (confirmed 2026-10-12); API is platform-agnostic |

---

## Open decisions (need confirmation — do not guess)

| # | Question | Recommended default | Impact |
|---|---|---|---|
| O1 | Should the message feed also support backward scroll-back (`before` cursor)? | **No in v1** — initial `limit` tail is enough for low-volume 1:1; add `before` later, additively | Small |
| O2 | Cancelled booking: read-only, hidden, or open? (product Q8, `2026-10-12-product-analyst-in-app-chat-scope.md:187`) | **Read-only** — `is_read_only: true`, sends refused with `conversation_read_only` | The contract supports any of the three without a shape change; the default needs a product/security nod |
| O3 | 403 vs 404 for a non-participant | **403** (house convention) | Security posture; flagged for `security-expert` |
| O4 | Do we expose `counterpart.role` (host vs renter) for UI labelling? | **No** — `is_mine` and route choice (inbox vs host-inbox) already tell the client which side it is on | Small |

---

## Deliberately not specified (so the next agent does not redo it)

- **No attachments/images, no typing indicators, no delivery/read receipts beyond `read_at`, no
  message edit/delete, no search, no push, no websockets** — all excluded by the confirmed v1
  scope (`2026-10-12-product-analyst-in-app-chat-scope.md:56-64`). The endpoints here are
  transport-agnostic, so swapping polling for SSE/Reverb later is an added transport, not a
  contract rewrite.
- **No `Idempotency-Key` header** — the natural key covers start; send uses reconcile-poll (§D3).
- **No unification of the API error envelope.** The prior audit recommended `{error:{code,…}}`
  (`audits/2026-09-27-full-review/2026-09-27-api-designer-contracts.md:66-78`); it was never
  adopted, so this contract matches what ships (`{message}` + `reason` + validation `errors`)
  rather than inventing a shape only chat would use. Unifying it remains a repo-wide change.
- **No application code, no migrations, no route edits** — design only.
- **No penetration of the data layer** — cascade behaviour, indexes and constraints are the
  data-engineer's call; this contract only depends on `messages.id` being monotonic and the
  `(listable_type, listable_id, initiator_id)` uniqueness that the senior-dev already proposed
  (`2026-10-12-senior-dev-in-app-chat-architecture.md:96`).

---

## Handoff candidates (boundary findings, not fixed here)

1. **`backend-engineer`** — the missing `ModelNotFoundException` renderer
   (`bootstrap/app.php:50-68`). Chat's 404s must return `{"message":"Conversation not found."}`,
   not Laravel's default that names the internal model class. Either add a global renderer (fixing
   every model-binding 404 in the API, not only chat) or catch the binding failure per route.
2. **`security-expert`** — review O2 (cancelled-booking) and O3 (403 vs 404 for non-participants),
   and the `chat-start`/`chat-send` budgets against the abuse model already flagged as a hard
   dependency at `2026-10-12-product-analyst-in-app-chat-scope.md:52-53`.
3. **`qa-tester`** — verify rate-limit headers (`Retry-After`, `X-RateLimit-*`) actually appear on
   a 429 for the three named chat limiters; the prior audit left this unproven
   (`audits/2026-09-27-full-review/2026-09-27-api-designer-contracts.md:81-101`).

---

## Files read (evidence base)

- `audits/2026-10-12-senior-dev-in-app-chat-architecture.md`
- `audits/2026-10-12-product-analyst-in-app-chat-scope.md`
- `audits/2026-09-27-full-review/2026-09-27-api-designer-contracts.md`
- `backend/routes/api.php`
- `backend/bootstrap/app.php`
- `backend/app/Providers/AppServiceProvider.php`
- `backend/app/Http/Controllers/Api/RatingController.php`
- `backend/app/Http/Controllers/Api/BookingController.php`
- `backend/app/Http/Controllers/Api/FavouriteController.php`
- `backend/app/Http/Requests/StoreRatingRequest.php`
- `backend/app/Http/Requests/StoreSaleRequest.php`
- `backend/app/Http/Resources/UserResource.php`
- `backend/app/Http/Resources/RentPersonalResource.php`
- `backend/app/Models/Booking.php`, `User.php`, `Sale.php`, `RentPersonal.php`, `RentBusiness.php`, `Favourite.php`
- `backend/database/migrations/2026_09_14_124553_create_bookings_table.php`, `2026_08_27_094255_create_favourites_table.php`
- `frontend/react/src/services/ratingService.js`, `frontend/react/src/api/axiosClient.js`
- `project-docs/AGENTS.md`, `project-docs/SESSION_NOTES.md`, `audits/README.md`
