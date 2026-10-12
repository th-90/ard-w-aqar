<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * In-app chat threads (renter ↔ host).
     *
     * A thread is always anchored to a listing via a polymorphic reference
     * (listable_type/listable_id) so one table can serve Sale, RentPersonal
     * and RentBusiness. The morph target cannot carry a foreign key, so a
     * delisted listing leaves a dangling listable_id — the app renders a
     * "listing no longer available" placeholder rather than assuming it
     * resolves. See audits/2026-10-12-data-engineer-in-app-chat-schema.md.
     *
     * SECURITY: host_id and initiator_id are derived server-side (listing
     * owner + authenticated user) and are NOT mass-assignable on the model.
     */
    public function up(): void
    {
        Schema::create('conversations', function (Blueprint $table) {
            $table->id();

            // Polymorphic listing — no FK is possible on a morph target, so
            // referential integrity here is application-level.
            $table->string('listable_type', 191);
            $table->unsignedBigInteger('listable_id');

            $table->foreignId('host_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('initiator_id')->constrained('users')->cascadeOnDelete();

            // The confirmed booking that authorised a short-term thread;
            // NULL for open-contact listings. Absence is meaningful.
            $table->foreignId('booking_id')->nullable()->constrained('bookings')->nullOnDelete();

            // Inbox sort key. Initialised to now() at creation so a fresh
            // thread is visible; NULL only for rows predating that rule.
            $table->timestamp('last_message_at')->nullable();
            $table->timestamps();

            // One thread per listing per initiator. host_id is omitted because
            // a listing has exactly one owner, so the pair is already determined.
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
};
