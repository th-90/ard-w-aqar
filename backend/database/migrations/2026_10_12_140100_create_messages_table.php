<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Chat messages. Append-only in v1 (no edit/delete), so there is no
     * updated_at column.
     *
     * SECURITY: sender_id is set from the authenticated user, never from the
     * request body. read_at is server-owned state written only by the
     * mark-read endpoint.
     */
    public function up(): void
    {
        Schema::create('messages', function (Blueprint $table) {
            $table->id();

            $table->foreignId('conversation_id')
                ->constrained('conversations')
                ->cascadeOnDelete();

            $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();

            $table->text('body');
            $table->timestamp('read_at')->nullable();

            // Append-only: no updated_at.
            $table->timestamp('created_at')->useCurrent();

            // (conversation_id, id) serves the after={id} cursor poll and the
            // FK's leftmost requirement; (conversation_id, read_at) serves the
            // unread count / mark-as-read.
            $table->index(['conversation_id', 'id']);
            $table->index(['conversation_id', 'read_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('messages');
    }
};
