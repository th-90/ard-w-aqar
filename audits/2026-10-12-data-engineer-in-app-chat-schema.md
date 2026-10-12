# In-App Chat — Schema & Migration Design (data-engineer)

**Date:** 2026-10-12 · **Agent:** data-engineer · **Repo:** `/home/admin/AGY/ard-w-aqar`
**Scope:** Table definitions, migrations, indexes, constraints and models for the renter↔host in-app chat.
**Status:** DESIGN ONLY — no application code, no migrations written, `ROADMAP.md` not edited.
**Inputs:** `audits/2026-10-12-senior-dev-in-app-chat-architecture.md`, `audits/2026-10-12-product-analyst-in-app-chat-scope.md`, and the confirmed scope of 2026-10-12 (below).

---

## Confirmed scope this design implements

- A thread is **always anchored to a listing** — no general user↔user DMs (`product-analyst:56`).
- **Short-term personal rental** (`RentPersonal`, `rental_duration = 'short_term'`): a **confirmed booking is required** to start the thread.
- **Long-term personal rental, business rental, and sale**: **any signed-in user** who does not own the listing may start a thread.
- The **non-owner is always the initiator**; the **listing owner is always the host**. No host-initiated cold outreach (`product-analyst:62`).
- Web-only v1.

`RentPersonal.rental_duration` is a nullable string constrained to `short_term|long_term` (`backend/app/Http/Requests/StoreRentPersonalRequest.php:28`, `backend/database/migrations/2026_09_07_155939_create_rent_personals_table.php:17`). All three listing tables carry the owner in `user_id` (`sales:16`, `rent_businesses:16`, `rent_personals:16`). Bookings are auto-`confirmed` on creation (`backend/app/Http/Controllers/Api/BookingController.php:144`). Timezone is UTC (`backend/config/app.php:82`).

---

## Summary — decisions and risks, worst first

| # | Decision / risk | Severity | Location (evidence) |
|---|-----------------|----------|---------------------|
| 1 | **The polymorphic listing reference has no FK, and listings are hard-deleted.** `listable_type`/`listable_id` cannot carry a foreign key; deleting a listing (`->delete()`) leaves the conversation pointing at a missing row. The retention default wants history to survive a delisting, so this is *acceptable by design* — but the inbox must tolerate a null `listable`. | **HIGH** (data integrity / render) | `backend/app/Http/Controllers/Api/RentPersonalController.php:132`; `.../SaleController.php:114`; `.../RentBusinessController.php:126`; retention default `product-analyst:186` |
| 2 | **Deleting a user destroys the other party's copy of the whole thread.** Users are hard-deleted with no `SoftDeletes`; both participant FKs are `ON DELETE CASCADE`, so the counterparty loses shared message history. This is the documented default but it is irreversible loss of dispute evidence. | **HIGH** (irreversible data loss) | `backend/app/Http/Controllers/Api/AuthController.php:359`; no `SoftDeletes` in `backend/app/Models/User.php` |
| 3 | **Short-term cardinality is a judgement call.** The confirmed scope gates *access* on a booking, but this design keys the thread on `(listable, initiator)`, so a repeat renter shares one thread across bookings and `booking_id` records only the authorizing one. Recommended; needs sign-off. | MED (spec gap) | `product-analyst:79-99` (per-listing unique) vs `product-analyst:68` (booking-scoped v1) |
| 4 | **The "short-term ⇒ booking required" rule and `initiator ≠ host` cannot be enforced in the schema.** `Blueprint::check()` does not exist in this Laravel version, and a CHECK cannot reference another table anyway. Both invariants are app-enforced. | MED (integrity lives in code) | verified: `BadMethodCallException: Method Blueprint::check does not exist` (see Verification) |
| 5 | **`body` max length is enforced only in validation.** The column is `TEXT` (64 KiB DB ceiling); the 2000-char cap lives in the FormRequest, so any write path that bypasses validation is uncapped. | LOW | `product-analyst:95` |
| 6 | **`last_message_at` is nullable; new empty threads sort last** under `ORDER BY last_message_at DESC`. Recommend initialising it at conversation creation so a fresh thread is visible. | LOW | senior-dev `:94`; this doc, Detail #6 |
| 7 | No `->after()` is used (both migrations are `CREATE`). Verified it is silently ignored on SQLite, not fatal, in this version — the stated test constraint is met regardless. | INFO | `phpunit.xml:23-24`; Verification |

No destructive statements are introduced: both migrations only `CREATE` new tables; neither touches an existing table. Reversible by dropping the two new tables.

---

## Deliverable — exact schema

### Migration files (new; nothing existing is edited)

| Order | File |
|-------|------|
| 1 | `backend/database/migrations/2026_10_12_140000_create_conversations_table.php` |
| 2 | `backend/database/migrations/2026_10_12_140100_create_messages_table.php` |

Both sort after the newest existing migration, `2026_10_12_130000_create_contact_reveals_table.php`. `messages` carries the FK to `conversations`, so it must run second — which the timestamp order guarantees.

### `conversations`

| Column | Type | Null | Default | Notes |
|--------|------|------|---------|-------|
| `id` | bigint unsigned | no | auto | PK |
| `listable_type` | varchar(191) | no | — | Morph: FQCN of `Sale` / `RentPersonal` / `RentBusiness`. 191 matches the string-length convention in `2026_09_26_010000_create_social_accounts_table.php:24`. **No FK possible** (polymorphic). |
| `listable_id` | bigint unsigned | no | — | Listing id. |
| `host_id` | bigint unsigned | no | — | FK → `users.id`, **ON DELETE CASCADE**. Listing owner, denormalised so the host inbox does not resolve the morph. |
| `initiator_id` | bigint unsigned | no | — | FK → `users.id`, **ON DELETE CASCADE**. The non-owner participant. |
| `booking_id` | bigint unsigned | **yes** | — | FK → `bookings.id`, **ON DELETE SET NULL**. The confirmed booking that authorised a short-term thread; NULL for long-term/business/sale. *Absence is meaningful: "this thread was opened against a listing, not a booking."* |
| `last_message_at` | timestamp | **yes** | — | Inbox sort key. NULL = no message yet. *Absence is meaningful.* Initialise to `created_at` on insert (Detail #6). |
| `created_at` | timestamp | yes | — | |
| `updated_at` | timestamp | yes | — | |

Indexes:
- PK `id`.
- **UNIQUE** `conversations_listable_initiator_unique` (`listable_type`, `listable_id`, `initiator_id`) — one thread per listing per initiator. `host_id` is omitted because a listing has exactly one owner, so the pair is already determined.
- `conversations_host_id_last_message_at_index` (`host_id`, `last_message_at`) — host inbox, ordered.
- `conversations_initiator_id_last_message_at_index` (`initiator_id`, `last_message_at`) — initiator inbox, ordered.
- MySQL auto-creates an index for `booking_id` (no explicit one needed).

The unique index's `(listable_type, listable_id)` prefix also serves "all threads on this listing"; the two inbox indexes double as the leftmost indexes their FKs require.

```php
// 2026_10_12_140000_create_conversations_table.php
public function up(): void
{
    Schema::create('conversations', function (Blueprint $table) {
        $table->id();

        // Polymorphic listing — no FK is possible on a morph target, so the
        // referential integrity here is application-level (see finding #1).
        $table->string('listable_type', 191);
        $table->unsignedBigInteger('listable_id');

        $table->foreignId('host_id')->constrained('users')->cascadeOnDelete();
        $table->foreignId('initiator_id')->constrained('users')->cascadeOnDelete();

        $table->foreignId('booking_id')->nullable()->constrained('bookings')->nullOnDelete();

        $table->timestamp('last_message_at')->nullable();
        $table->timestamps();

        $table->unique(
            ['listable_type', 'listable_id', 'initiator_id'],
            'conversations_listable_initiator_unique'
        );

        $table->index(['host_id', 'last_message_at']);
        $table->index(['initiator_id', 'last_message_at']);
    });
}

public function down(): void
{
    Schema::dropIfExists('conversations');
}
```

### `messages`

| Column | Type | Null | Default | Notes |
|--------|------|------|---------|-------|
| `id` | bigint unsigned | no | auto | PK, also the poll cursor |
| `conversation_id` | bigint unsigned | no | — | FK → `conversations.id`, **ON DELETE CASCADE** |
| `sender_id` | bigint unsigned | no | — | FK → `users.id`, **ON DELETE CASCADE**. Derived from `$request->user()`, never the payload. |
| `body` | text | no | — | Plain text; 2000-char cap in the FormRequest (Detail #5) |
| `read_at` | timestamp | **yes** | — | NULL = recipient has not read it. *Absence is meaningful.* |
| `created_at` | timestamp | no | `CURRENT_TIMESTAMP` | Append-only |

Indexes:
- PK `id`.
- `messages_conversation_id_id_index` (`conversation_id`, `id`) — the `after={id}` cursor poll. This composite also satisfies the FK's leftmost requirement, so MySQL creates no extra `conversation_id` index.
- `messages_conversation_id_read_at_index` (`conversation_id`, `read_at`) — unread count / mark-as-read.
- MySQL auto-creates an index for `sender_id` (unavoidable FK overhead; not independently useful).

```php
// 2026_10_12_140100_create_messages_table.php
public function up(): void
{
    Schema::create('messages', function (Blueprint $table) {
        $table->id();

        $table->foreignId('conversation_id')
            ->constrained('conversations')
            ->cascadeOnDelete();

        // SECURITY: set from the authenticated user, never from the request body.
        $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();

        $table->text('body');
        $table->timestamp('read_at')->nullable();

        // Append-only: no updated_at.
        $table->timestamp('created_at')->useCurrent();

        $table->index(['conversation_id', 'id']);
        $table->index(['conversation_id', 'read_at']);
    });
}

public function down(): void
{
    Schema::dropIfExists('messages');
}
```

### Cascade behaviour — the full path, stated

| Delete… | …and | …this happens |
|---------|------|---------------|
| `users` row (host or initiator) | `conversations.host_id` / `.initiator_id` CASCADE | every conversation they are party to is deleted, and its messages cascade with it (verified: 1 conversation + 2 messages → 0 + 0). |
| `conversations` row | `messages.conversation_id` CASCADE | all its messages are deleted. |
| `users` row | `messages.sender_id` CASCADE | that user's messages are deleted directly. Redundant with the conversation path (a sender is always a participant) but it is the correct FK action: `nullOnDelete` would force `sender_id` nullable and weaken the "every message has a sender" invariant. |
| `bookings` row | `conversations.booking_id` SET NULL | the conversation survives; only the link is cleared (verified: row present, `booking_id` = NULL). Deliberate — a booking is not a reason to destroy message history. |
| listing (`Sale`/`RentPersonal`/`RentBusiness`) row | — | **nothing at the DB level** (no FK on a morph). The conversation survives with a stale `listable_id`; the app renders "listing no longer available" (finding #1). |

---

## Models

### `backend/app/Models/Conversation.php` (new)

```php
namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class Conversation extends Model
{
    use HasFactory;

    /**
     * SECURITY: every meaningful column is derived server-side — host_id and
     * initiator_id from the authenticated user + the listing, listable_* and
     * booking_id from the validated listing/booking reference. None is
     * mass-assignable, mirroring Rating's exclusion of its FK columns
     * (backend/app/Models/Rating.php:14-28). Create by explicit assignment.
     */
    protected $fillable = [];

    protected function casts(): array
    {
        return [
            'last_message_at' => 'datetime',
        ];
    }

    public function listable(): MorphTo
    {
        return $this->morphTo();
    }

    public function host(): BelongsTo
    {
        return $this->belongsTo(User::class, 'host_id');
    }

    public function initiator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'initiator_id');
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    public function latestMessage(): HasOne
    {
        return $this->hasOne(Message::class)->latestOfMany();
    }
}
```

### `backend/app/Models/Message.php` (new)

```php
namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Message extends Model
{
    use HasFactory;

    /**
     * Append-only in v1 (no edit/delete), so no updated_at. Same intent as
     * ImpersonationAudit (backend/app/Models/ImpersonationAudit.php:10).
     */
    public const UPDATED_AT = null;

    /**
     * SECURITY: conversation_id comes from the route model, sender_id from
     * $request->user(). Only the body is mass-assignable. read_at is written
     * by the read endpoint via an explicit assignment / query-builder update.
     */
    protected $fillable = ['body'];

    protected function casts(): array
    {
        return [
            'read_at' => 'datetime',
            'created_at' => 'datetime',
        ];
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }
}
```

### Additions to existing models

`backend/app/Models/User.php` (follows the `bookingsAsRenter`/`bookingsAsHost` naming at `:112-123`; `HasMany` already imported at `:6`):

```php
public function conversationsAsHost(): HasMany
{
    return $this->hasMany(Conversation::class, 'host_id');
}

public function conversationsAsInitiator(): HasMany
{
    return $this->hasMany(Conversation::class, 'initiator_id');
}
```

`backend/app/Models/Booking.php` (add `use Illuminate\Database\Eloquent\Relations\HasMany;`):

```php
public function conversations(): HasMany
{
    return $this->hasMany(Conversation::class);
}
```

`RentPersonal.php`, `Sale.php`, `RentBusiness.php` (Sale and RentBusiness need `use Illuminate\Database\Eloquent\Relations\MorphMany;`):

```php
public function conversations(): MorphMany
{
    return $this->morphMany(Conversation::class, 'listable');
}
```

No morph map is registered anywhere in the app (`grep enforceMorphMap|morphMap` → 0 hits), so the morph type is stored as the full class name, consistent with the existing `favouritable`, `photoable` and `rateable` columns (`Favourite.php:31-34`, `PropertyPhoto.php:33-35`, `Rating.php:70-73`). The controller must therefore write `RentPersonal::class`, etc. Do **not** add a morph map to "tidy" this — it would change the stored values of the three existing polymorphic columns.

### App-level invariants the schema cannot hold (finding #4)

| Invariant | Where it must live |
|-----------|--------------------|
| `initiator_id !== host_id` (no self-message) | Policy/controller. Mirrors `BookingController.php:94`. |
| Short-term `RentPersonal` thread requires a confirmed booking | Controller: if `listable_type === RentPersonal::class && rental_duration === 'short_term'`, require `booking_id` whose `renter_id` = auth id, `rent_personal_id` = listing id, `status = 'confirmed'`; take `host_id` from the booking. Otherwise reject. |
| `host_id` = listing owner for the open path | Controller: `host_id = $listing->user_id` for Sale / RentBusiness / long-term RentPersonal. |
| `last_message_at` maintained | Send path: set it in the same transaction as the message insert. |

---

## Detail

### 1 — Dangling polymorphic listing reference (HIGH)

`listable_type`/`listable_id` is the repo's established morph pattern (`Favourite.php:31-34`, `PropertyPhoto.php:33-35`, `Rating.php:70-73`), chosen here because the confirmed scope spans three listing tables and a single `rent_personal_id` FK (senior-dev's proposal, `:91`) cannot represent business/sale. The cost is that **a polymorphic column cannot carry a foreign key**, and listings are hard-deleted: `RentPersonalController.php:132`, `SaleController.php:114`, `RentBusinessController.php:126` all call `$model->delete()`.

Consequence: after a delisting, the conversation row survives with a `listable_id` that resolves to null, which is actually the *desired* retention behaviour (`product-analyst:186`: "history survives for dispute resolution"). The application must therefore:
- eager-load `listable` defensively and render a "listing no longer available" placeholder when it is null; and
- never assume `listable` is non-null in the inbox resource.

I deliberately did **not** add a `listable_title` snapshot or change listing deletion to soft-deletes: the former is denormalisation with its own drift bug, the latter crosses into backend/product scope. Both are listed as open decisions below.

### 2 — User deletion destroys shared history (HIGH)

`User` has no `SoftDeletes` and admin deletion is a hard `$targetUser->delete()` (`AuthController.php:359`). With both participant FKs set to CASCADE, deleting either party removes the conversation and every message — including messages written by the *other* party. This matches the documented default (`product-analyst:186`) but it is irreversible loss of potential dispute evidence, and it silently contradicts "append-only, moderation-friendly" (`product-analyst:99`).

This is flagged, not changed: it is a product/legal call, and the schema must implement whichever answer is chosen. If retention is required, the options are (a) soft-delete users, or (b) `nullOnDelete` on the participant FKs with nullable `host_id`/`initiator_id` — but (b) requires a redesign of the membership rule and the unique key, which is why I have not assumed it.

### 3 — Thread cardinality for repeat short-term bookings (MED)

The confirmed scope gates *access* on a confirmed booking; it does not say a renter gets a new thread per booking. This design keys the thread on `(listable_type, listable_id, initiator_id)`, matching `product-analyst:87`. A renter who books the same short-term property twice reuses one thread, and `booking_id` records only the booking that opened it. If per-booking threads are wanted instead, the unique key becomes `(booking_id, initiator_id)` for the booking-scoped case and the two shapes must be reconciled — a materially different schema. **Recommendation: keep per-(listing, initiator); confirm before build.**

### 4 — Schema cannot enforce two invariants (MED)

Verified: `Blueprint` has no `check()` method in this version (`BadMethodCallException`), and even a raw CHECK cannot express "a booking exists with status confirmed" because CHECK constraints may not reference other tables. The `initiator ≠ host` rule *could* be a raw CHECK, but it would be MySQL-only syntax in a migration the SQLite suite runs, so it is not worth the portability break for an invariant the controller must check anyway. Both live in the policy/controller layer (table in "App-level invariants").

### 5 — `body` cap is validation-only (LOW)

`TEXT` gives a 65 535-byte DB ceiling; the 2000-char product cap (`product-analyst:95`) is enforced in the FormRequest. Any future writer (seeder, admin tool, backfill) bypasses it. Acceptable for v1; if a hard DB cap is wanted, use `$table->string('body', 2000)` — but note the 2000-char limit then becomes a migration to change.

### 6 — `last_message_at` NULL ordering (LOW)

MySQL and SQLite both sort NULL last under `DESC`, so a conversation created but not yet messaged drops to the bottom of the inbox. Recommend setting `last_message_at = now()` at creation (it then means "last activity") so a fresh thread is visible. The column stays nullable because "no message ever sent" is a real, meaningful state for rows created before this rule.

### 7 — SQLite/test compatibility (INFO)

Tests run on SQLite `:memory:` (`phpunit.xml:23-24`) with FK constraints on (`config/database.php:40`). Verified:
- The exact Blueprint definitions build on SQLite and the MySQL DDL compiles cleanly.
- No `->after()` is used; both migrations are `CREATE`, where column-position modifiers are meaningless. (I also verified `->after()` is *ignored*, not fatal, on SQLite in this version — so the stated constraint is met with margin.)
- No `enum`, `fullText`, `spatial`, or partial indexes are used.

---

## Verification

Harness: `/tmp/opencode/chat_schema_check.php` (throwaway, outside the repo) runs the exact Blueprint definitions against SQLite `:memory:` and compiles the same definitions with the MySQL grammar via `pretend()`.

```
$ php /tmp/opencode/chat_schema_check.php
SQLITE: schema built OK

=== MYSQL DDL (pretend) ===
create table `conversations` (`id` bigint unsigned not null auto_increment primary key,
  `listable_type` varchar(191) not null, `listable_id` bigint unsigned not null,
  `host_id` bigint unsigned not null, `initiator_id` bigint unsigned not null,
  `booking_id` bigint unsigned null, `last_message_at` timestamp null,
  `created_at` timestamp null, `updated_at` timestamp null) ...;

alter table `conversations` add constraint `conversations_host_id_foreign`
  foreign key (`host_id`) references `users` (`id`) on delete cascade;
alter table `conversations` add constraint `conversations_initiator_id_foreign`
  foreign key (`initiator_id`) references `users` (`id`) on delete cascade;
alter table `conversations` add constraint `conversations_booking_id_foreign`
  foreign key (`booking_id`) references `bookings` (`id`) on delete set null;
alter table `conversations` add unique `conversations_listable_initiator_unique`
  (`listable_type`, `listable_id`, `initiator_id`);
alter table `conversations` add index `conversations_host_id_last_message_at_index`
  (`host_id`, `last_message_at`);
alter table `conversations` add index `conversations_initiator_id_last_message_at_index`
  (`initiator_id`, `last_message_at`);

create table `messages` (`id` bigint unsigned not null auto_increment primary key,
  `conversation_id` bigint unsigned not null, `sender_id` bigint unsigned not null,
  `body` text not null, `read_at` timestamp null,
  `created_at` timestamp not null default CURRENT_TIMESTAMP) ...;

alter table `messages` add constraint `messages_conversation_id_foreign`
  foreign key (`conversation_id`) references `conversations` (`id`) on delete cascade;
alter table `messages` add constraint `messages_sender_id_foreign`
  foreign key (`sender_id`) references `users` (`id`) on delete cascade;
alter table `messages` add index `messages_conversation_id_id_index` (`conversation_id`, `id`);
alter table `messages` add index `messages_conversation_id_read_at_index` (`conversation_id`, `read_at`);

UNIQUE: duplicate (listable_type,listable_id,initiator_id) rejected OK
BOOKING nullOnDelete: conversation still exists=yes booking_id=NULL
USER delete: conversations left=0 messages left=0

=== EXPLAIN QUERY PLAN: cursor poll ===
SEARCH messages USING INDEX messages_conversation_id_id_index (conversation_id=? AND id>?)

=== EXPLAIN QUERY PLAN: unread count ===
SEARCH messages USING INDEX messages_conversation_id_read_at_index (conversation_id=? AND read_at=?)

=== EXPLAIN QUERY PLAN: inbox (initiator) ===
SEARCH conversations USING INDEX conversations_initiator_id_last_message_at_index (initiator_id=?)
```

Every index earns its keep: the cursor poll and the unread filter each hit their intended composite, and the inbox query uses the ordered `(initiator_id, last_message_at)` index with no temp sort.

Portability check:

```
$ php /tmp/opencode/after_check.php
AFTER: sqlite accepted (modifier ignored)
CHECK: FAILED (BadMethodCallException: Method Illuminate\Database\Schema\Blueprint::check does not exist.)
```

**Not verified here:** MySQL runtime cascade on the double path (`users → conversations → messages` plus `users → messages`) — no MySQL server is running in this environment (`mysql -uroot` → `Can't connect ... /var/run/mysqld/mysqld.sock`). SQLite executes both paths correctly (0 / 0). MySQL InnoDB permits multiple cascade paths (there is no SQL-Server-style restriction), and the compiled DDL above is what it will receive; if a future MySQL run ever rejects it, dropping the direct `sender_id` cascade and relying solely on the conversation cascade is the fallback (the semantics are identical).

---

## Open decisions (recommendation in bold)

1. **Repeat short-term bookings** — one thread per (listing, initiator), or one per booking? **Recommend per (listing, initiator)** (Detail #3). Changes the unique key if reversed.
2. **Account deletion and shared history** — cascade (as built) or preserve? **Recommend confirming cascade explicitly, knowing the counterparty loses evidence** (Detail #2).
3. **Delisted listing** — tolerate a null `listable`, or snapshot `listable_title`, or soft-delete listings? **Recommend tolerate + render placeholder now; snapshot only if the empty-state looks bad.**
4. **`body` cap** — validation-only `TEXT`, or hard `VARCHAR(2000)`? **Recommend validation-only** (Detail #5).
5. **Short-term booking status** — confirmed scope says "confirmed"; `product-analyst:68` also allowed "completed". **Recommend `status = 'confirmed'` for creation**, matching what `BookingController` writes today.

## Deliberately not done

- No application code, Factories, controllers, policies or routes — schema and models only, per the task.
- No `ROADMAP.md` edit.
- No changes to listing deletion, user deletion, or the contact model.
- No backfill: these are new, empty tables, so there is nothing to backfill.
- No morph map (would alter existing polymorphic columns).
- MySQL runtime cascade not executed — no server available (stated above).

**Handoff:** `audits/2026-10-12-handoff-data-engineer-to-backend-engineer.md`.
