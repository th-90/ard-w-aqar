<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Audit trail for contact-info reveals on the public profile.
     *
     * SECURITY: this is the enforcement arm of the per-field opt-in added in
     * 2026_10_12_120000_add_contact_visibility_to_users_table. Every time a
     * viewer other than the owner is shown an opted-in email/phone, a row is
     * written here (viewer, target, IP, which fields). No raw PII is stored —
     * only which fields were revealed — so the log is not a second copy of the
     * data it protects.
     *
     * It also backs the distinct-target velocity cap: sequential reveals of
     * distinct users are the bulk-harvest signature, so the controller counts
     * distinct target_id per viewer per window from this table.
     *
     * See audits/2026-10-12-security-expert-profile-contact-exposure.md
     * (guardrails #3 and #4).
     */
    public function up(): void
    {
        Schema::create('contact_reveals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('viewer_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('target_id')->constrained('users')->cascadeOnDelete();
            $table->string('ip', 45)->nullable();
            $table->boolean('revealed_email')->default(false);
            $table->boolean('revealed_phone')->default(false);
            $table->timestamp('created_at')->nullable();

            $table->index(['viewer_id', 'created_at']);
            $table->index(['target_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contact_reveals');
    }
};
