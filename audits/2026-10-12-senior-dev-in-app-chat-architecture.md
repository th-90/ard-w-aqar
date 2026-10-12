# In-App Chat — Transport & Storage Architecture Assessment

**Date:** 2026-10-12
**Agent:** senior-dev
**Scope:** Transport + storage design for renter↔host in-app messaging. Ard W Aqar (Laravel 13 + Passport, MySQL, React web + Ionic/Capacitor mobile).
**Status:** Decision proposal. No code written. ROADMAP not edited (idea-intake workflow, `project-docs/AGENTS.md:109`).

---

## Summary

**Recommendation: short polling over the existing Passport HTTP API, with messages in MySQL, and native push deferred as a later notification nudge.** No websockets, no SSE, no long polling, no new dependency, no new service.

Rationale in one line: it is the only option that adds zero infrastructure and zero new auth surface, works identically on both clients, and the one hard problem it does *not* solve — delivery while the app is backgrounded — is not solved by any of the alternatives except push.

| # | Finding | Severity | Evidence |
|---|---------|----------|----------|
| 1 | **Background delivery is unsolved by every in-app transport.** Poll, long-poll, SSE and WS all run in the app's JS runtime and are suspended when Android/iOS backgrounds the app. Only push delivers to a closed app. Choosing WS buys complexity, not background. | HIGH (product expectation) | No push dep in either frontend (`frontend/*/package.json`); no service worker (`frontend/react/src`, `public`, `index.html`); no push plugin in `frontend/ionic-react/package.json` |
| 2 | **The premise is verified: no real-time/broadcasting infrastructure exists.** | — (baseline) | See "Verification" below |
| 3 | **SSE + Passport bearer has a token-placement trap.** The browser `EventSource` API cannot set an `Authorization` header, so the token ends up in the query string — into access logs, history and referrer. That is an anti-pattern under this project's security-first rule. | MED | `config/auth.php:46` (passport guard, bearer); no alternative transport exists |
| 4 | **WebSockets add a whole new auth surface to audit.** Channel subscription needs `/broadcasting/auth` + per-channel authorization; a missed check is an IDOR letting one user subscribe to another's conversation. HTTP throttling does not apply to a socket, so per-channel rate limits must be built too. | MED | No `broadcasting.php`, no Reverb/Pusher/Echo in `backend/composer.json` or either `package.json` |
| 5 | **Messaging *reduces* PII exposure vs. the current workaround.** Today renter↔host contact happens by revealing opted-in email/phone, each reveal written to `contact_reveals`. In-app messages keep the exchange inside the app instead of handing out raw phone numbers. | LOW / informational | `backend/app/Http/Controllers/Api/UserProfileController.php:96,170`; `backend/app/Models/ContactReveal.php:12` |
| 6 | **Push (when added) needs a real queue worker.** `QUEUE_CONNECTION=database` and no scheduler are configured; sending push inline in a request would couple message send to FCM/APNs latency. | LOW | `backend/.env.example:42`; `backend/config/queue.php:16`; no schedule in `backend/routes/console.php` |

---

## Verification (what I read, what I found)

The premise that no websocket/broadcasting infrastructure exists **holds**. Evidence:

- `backend/composer.json:10-13` — only `intervention/image`, `laravel/framework`, `laravel/passport`, `laravel/sanctum`, `laravel/tinker`. No `laravel/reverb`, no `pusher/*`, no `laravel/echo-server`.
- `backend/config/` — directory listing contains **no `broadcasting.php`**. (`auth.php`, `cors.php`, `passport.php`, `queue.php`, `session.php`, … only.)
- `backend/.env.example:40` — `BROADCAST_CONNECTION=log`. The Laravel default stub, i.e. broadcasting is configured to a no-op.
- `frontend/react/package.json` and `frontend/ionic-react/package.json` — grep for `pusher|reverb|socket.io|websocket|laravel-echo` returns **no matches** in either. No push plugin either (`@capacitor/push-notifications`, `firebase`) in Ionic.
- No chat/message model, controller, route or migration: `backend/app/Models/` and `backend/app/Http/Controllers/Api/` contain none; `backend/routes/api.php` has no chat routes.

Supporting facts that shape the design:

- **Auth:** single API guard `api` → `passport`, bearer tokens (`backend/config/auth.php:46-49`). All protected routes are `Route::middleware(['auth:api', 'throttle:300,1'])` (`backend/routes/api.php:100`). Token TTL is 24h with **no refresh flow** — clients re-login on 401 (`backend/app/Providers/AppServiceProvider.php:37-38`).
- **The renter↔host pair already exists as data:** `bookings.renter_id` + `bookings.host_id` (`backend/app/Models/Booking.php:16-17`, migration `backend/database/migrations/2026_09_14_124553_create_bookings_table.php:21-25`), with `User::bookingsAsRenter()` / `bookingsAsHost()` (`backend/app/Models/User.php:112-123`). A conversation has a natural anchor.
- **Rate limiting is a first-class project idiom**, defined centrally via `RateLimiter::for(...)` (`backend/app/Providers/AppServiceProvider.php:46-135`) and referenced by name on routes.
- **Queue/cache are `database`** (`backend/config/queue.php:16`, `backend/.env.example:42,44`); `routes/console.php` registers no schedule. There is no background worker process in use today.
- **Roadmap placement:** "direct messaging" is already listed under **P5 FUTURE** (`project-docs/ROADMAP.md:270`). This assessment is scoping, not a request to build now.

---

## Options compared

Scored against the four axes requested. "Fit with Passport" = does it reuse the hardened `auth:api` bearer boundary without a new auth path.

| Option | Impl. cost | Hosting cost | Mobile background | Fit with Passport |
|---|---|---|---|---|
| **Short polling** | Lowest — 1 authenticated GET, no deps, same on both clients | Zero new infra; load = poll freq × open screens, easily throttled | Suspended when backgrounded (true of all in-app options) | **Native.** Same bearer header, same `auth:api`, same throttle idiom |
| Long polling | Medium — server holds request; PHP-FPM worker pinned per connection; timeout/proxy tuning | Moderate — held workers; `php artisan serve` would block on one | Same as all (suspended) + reconnect churn on mobile networks | Native header, but holds an authenticated worker open |
| SSE | Medium-high — `EventSource` can't send `Authorization`; needs fetch-based SSE or token-in-query | High — one held worker *per connected client*; worst of the HTTP options on shared/PHP hosting | Same (suspended); connection drops and must re-establish | **Poor** without a workaround — token-in-query violates project rules |
| WebSockets (Reverb) | High — new composer dep, long-running process, supervisor, WSS, `/broadcasting/auth`, channel authorization | High — dedicated always-on service to deploy/monitor/secure | Same (suspended); no background win for the cost | New auth surface; socket bypasses HTTP throttle |
| WebSockets (Pusher) | Medium (managed) — but new dep + channel auth | Pay per connection/message; **message payloads transit a third party** | Same (suspended) | New auth surface; data-processor concern for PII |
| Push (FCM/APNs) | Medium (later) — plugin, Firebase project, APNs key for iOS, web SW+VAPID for web | FCM free; APNs needs paid Apple membership (already a launch gate) | **The only option that works while backgrounded/closed** | Orthogonal — device-token registration, not a bearer transport |

**The decisive facts:** (a) every in-app option has *identical* background behaviour, so none of them justifies its cost on that axis; (b) only push changes the background story, and push is not a transport — it needs the storage + fetch path anyway; (c) polling is the only option that adds nothing new to defend.

---

## Recommendation

**Ship short polling + MySQL first. Add push as a separate, later, additive layer.**

Concretely:

1. **Transport — short polling, scoped to what is open.**
   - Conversation screen open: poll `GET /conversations/{id}/messages?after={last_id}` every ~10s.
   - No conversation open: poll a cheap unread summary on route change / app focus + a slow cadence (~30–60s). Do not poll a full message body when nothing is open.
   - Reuse the existing `throttle` mechanism; add a named limiter (`RateLimiter::for('chat-poll', ...)`) so the cadence is enforced server-side, not just by client good manners.
2. **Storage — MySQL, same DB as everything else.** No new datastore.
3. **Push — deferred, additive.** When added, it is a *nudge* that tells the client "there is something new"; the client then does one immediate poll. It does not replace the storage or the read path. This keeps the head-of-line work small and reversible.

**Why this is the smallest *complete* solution:** it fully implements messaging (list, read, send, unread) on both clients with no new dependency, no new process, no new auth path, and no third-party data processor. It is also the most reversible choice — the endpoints and schema are transport-agnostic, so swapping the delivery to SSE or Reverb later is adding a transport, not rewriting storage.

**Trade-off I am accepting:** up to ~10s latency on an open conversation and a small constant request overhead while a conversation is open. For a booking marketplace where renter↔host threads are low-frequency and asynchronous, this is the right side of the line. If instant, presence-style chat becomes a genuine product requirement, *that* — not background delivery — is the justification to pay for Reverb. It is a product decision, not an architecture default.

**What I deliberately did not choose:** long polling and SSE, because on PHP-FPM both pin a worker per connection and create a resource-exhaustion surface that polling does not have; SSE additionally fights the bearer-token model. Reverb, because it buys latency we have not established a need for, at the cost of a new always-on service and a new authorization surface. Pusher, because message payloads are PII and should not transit a third party under this project's rules.

---

## Data model (high level)

Small, two-table, 1:1 — matching the stated requirement (one renter, one host). Deliberate simplification: no participant join table; add one only if group threads ever appear (the "third occurrence" rule — `~/.claude/CLAUDE.md`).

**`conversations`**
- `id`
- `rent_personal_id` (nullable FK → `rent_personals`) — the listing the thread is about; also the abuse anchor (below)
- `renter_id` (FK → `users`)
- `host_id` (FK → `users`)
- `last_message_at` (nullable, **indexed**) — drives list ordering + unread summary without touching `messages`
- timestamps
- `unique(['renter_id', 'host_id', 'rent_personal_id'])` — one thread per pair per listing; prevents duplicate threads. (Follow the existing `foreignId()->constrained()` style: `backend/database/migrations/2026_09_26_010000_create_social_accounts_table.php:13,34`.)

**`messages`**
- `id`
- `conversation_id` (FK → `conversations`, `cascadeOnDelete`, indexed)
- `sender_id` (FK → `users`) — **set server-side from the authenticated user, never from the request body** (mass-assignment / spoofing)
- `body` (text; validated max length)
- `read_at` (nullable) — or a per-conversation `last_read_message_id`; per-message is simpler and enough for 1:1
- `created_at` only (append-only; no `updated_at` — same pattern as `ContactReveal`, `backend/app/Models/ContactReveal.php:22`)
- composite index `(conversation_id, id)` — makes the `after={id}` cursor poll an index range scan, not a sort

**Abuse anchor (security):** a conversation can only be started *from a listing context*, so a user cannot open a thread with an arbitrary user id. Without this, messaging is an unsolicited-spam/harassment vector — exactly the class of finding the security-expert flags. Decide policy at spec time: conversation requires the renter to have previously booked or contacted the listing's host.

---

## Endpoints (high level)

All under the existing `auth:api` group (`backend/routes/api.php:100`). Every handler must authorize **membership** (`auth user id ∈ {renter_id, host_id}`) — this is the one access-control check, kept in one policy/guard so it cannot be forgotten on one route (the shared-function rule).

| Method | Path | Purpose | Notes |
|--------|------|---------|-------|
| `GET` | `/conversations` | List threads for current user, ordered by `last_message_at` | Include last-message preview + unread count; `last_message_at` index keeps this cheap |
| `GET` | `/conversations/unread-count` | Cheap badge poll when no thread is open | No message bodies |
| `POST` | `/conversations` | Start / find a thread | Body: listing (or booking) reference, derived host. Idempotent: returns existing row on repeat (matches the uniqueness constraint) |
| `GET` | `/conversations/{id}/messages?after={id}&limit=` | Cursor poll | Authorization = membership; index `(conversation_id, id)` |
| `POST` | `/conversations/{id}/messages` | Send | `sender_id` from auth; body length validated; `throttle:chat-send` |
| `POST` | `/conversations/{id}/read` | Mark read up to a message id | Or fold into the GET response; separate route is clearer |

**Rate limiting:** add named limiters beside the existing ones (`backend/app/Providers/AppServiceProvider.php:46-135`), e.g. `chat-send` (per user, ~30/min) and `chat-poll` (per user, generous but bounded). Sending is the abuse-sensitive verb; polling is cheap but must still be cap-able so a client bug cannot become a self-inflicted DoS.

**Output encoding:** message bodies are user content rendered in React — React escapes by default, but if a body is ever rendered as HTML, the project's XSS rule applies. Store as plain text; render as text.

---

## Open decisions for the requester (not for me to assume)

1. **Thread scope:** per listing, or one thread per user pair? The unique key above assumes per-listing. One-per-pair is simpler but loses "which property is this about".
2. **Who can start a thread:** only after a booking/contact, or any authenticated user can message any host? This is the abuse-model decision and it is a security call, not a UI call.
3. **Priority/timing:** currently P5 (`project-docs/ROADMAP.md:270`). Per the idea-intake workflow (`project-docs/AGENTS.md:109`), this needs a roadmap row and user confirmation before any build.

## Deliberately not done

- No code, no migrations, no schema files written — assessment only.
- ROADMAP not edited.
- Push-notification design not detailed (deferred; it is additive and does not change the storage/read path).
- Attachments, typing indicators, read receipts beyond a simple `read_at`, and moderation/report tooling are out of scope for the smallest viable version.
- I did not run the test suite — no code changed, so there is nothing new to verify. All claims above are static reads with citations.
