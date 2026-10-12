<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * User-level blocks for in-app chat (ROADMAP 12.8).
     *
     * A block is directional (blocker_id → blocked_id) but its effect on
     * messaging is mutual: once A blocks B, neither can message the other.
     * It is keyed user↔user, NOT per-listing, so it covers every listing the
     * blocker owns (security-expert Finding 4 — the cross-listing bypass).
     */
    public function up(): void
    {
        Schema::create('blocks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('blocker_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('blocked_id')->constrained('users')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['blocker_id', 'blocked_id']);
            // Reverse lookup: "who has blocked me" (read-only derivation).
            $table->index('blocked_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('blocks');
    }
};
