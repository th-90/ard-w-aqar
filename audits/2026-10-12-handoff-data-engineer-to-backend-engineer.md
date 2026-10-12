# Handoff — data-engineer → backend-engineer

**Task:** Design the schema, migrations and models for the renter↔host in-app chat (confirmed scope 2026-10-12), delivered to `audits/2026-10-12-data-engineer-in-app-chat-schema.md`.
**State:** `done` (design + verification); application code deliberately not written.

## Changed

| File | Change |
|---|---|
| `audits/2026-10-12-data-engineer-in-app-chat-schema.md` | New. Full table definitions, migration names, models, verification. |

No source, migration or model file was created or edited. `ROADMAP.md` untouched.

## Verified

```
$ php /tmp/opencode/chat_schema_check.php
SQLITE: schema built OK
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

The same Blueprint definitions compiled to MySQL DDL via `pretend()` (full output in the audit doc). MySQL *runtime* cascade on the double path was **not** run — no MySQL server in this environment.

## Not done / do not redo

**Deliberately not done:**
- No migrations, models, controllers, policies, factories or routes — the brief asked for the design only, and the next layer (Build) owns the code.
- No `->after()` and no DB `CHECK`: `Blueprint::check()` does not exist in this Laravel version, and the short-term/booking invariant references another table anyway.
- No morph map registered (would change the stored values of the existing `favouritable`/`photoable`/`rateable` columns).
- Listing deletion and user deletion were left as-is; the retention consequences are flagged, not changed (they are backend/product scope).

**Do not redo:**
- Do not add a `rent_personal_id` FK — the confirmed scope spans Sale/RentBusiness too, so the listing reference is intentionally polymorphic like `favourites`/`property_photos`.
- Do not "fix" the redundant `sender_id` cascade: it is deliberate. `nullOnDelete` would force `sender_id` nullable and weaken the invariant.
- Do not add `->after()` thinking it is required for SQLite — verified it is ignored, not fatal, and it is meaningless in a `CREATE` migration.
- Do not add a second index for `(conversation_id, id)` — MySQL uses the composite as the FK's index, so there is no hidden extra one.

**Open questions for backend-engineer:**
- Confirm the thread cardinality for repeat short-term bookings (per (listing, initiator) as designed, vs per booking).
- Confirm that account deletion cascading away the counterparty's message history is intended (Detail #2 in the doc).
- Decide whether a delisted listing should render a placeholder (null `listable`) or a title snapshot is needed.

## Evidence

- `backend/app/Http/Controllers/Api/BookingController.php:100` — only short-term personal rentals can be booked; `:144` — bookings are auto-`confirmed`.
- `backend/app/Http/Controllers/Api/RentPersonalController.php:132`, `SaleController.php:114`, `RentBusinessController.php:126` — listings are hard-deleted, so the polymorphic listing can dangle.
- `backend/app/Http/Controllers/Api/AuthController.php:359` — users are hard-deleted; no `SoftDeletes` on `User`.
- `backend/app/Models/Rating.php:14-28` and `backend/app/Http/Controllers/Api/RatingController.php:61-70` — the fillable-excludes-FKs / explicit-assignment convention the new models follow.
- `backend/database/migrations/2026_08_27_094255_create_favourites_table.php:14,17` and `2026_09_16_104324_create_ratings_table.php:37` — the existing polymorphic migration convention.
- `backend/phpunit.xml:23-24` and `backend/config/database.php:40` — tests use SQLite `:memory:` with FK constraints on.
