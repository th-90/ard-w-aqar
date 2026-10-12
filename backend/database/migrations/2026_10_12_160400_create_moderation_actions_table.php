<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Immutable audit log of moderation actions (ROADMAP 12.8).
     *
     * Append-only (no updated_at). Records who did what to whom, without
     * copying message bodies into the log (security-expert Finding 5).
     */
    public function up(): void
    {
        Schema::create('moderation_actions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action'); // dismiss | hide_message | close_conversation | suspend_user | unsuspend_user
            $table->foreignId('report_id')->nullable()->constrained('reports')->nullOnDelete();
            $table->string('target_type', 191)->nullable();
            $table->unsignedBigInteger('target_id')->nullable();
            $table->text('note')->nullable();
            $table->timestamp('created_at')->nullable();

            $table->index(['target_type', 'target_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('moderation_actions');
    }
};
