<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Per-field opt-in for showing contact details on a public profile.
     *
     * SECURITY: this deliberately reopens part of roadmap finding S8 ("public
     * responses omit contact fields; owner/privileged access only") on a
     * narrower, fail-closed basis — approved by the owner 2026-10-12. Both
     * columns default to FALSE, so every existing account (and every new one)
     * stays private until the owner explicitly opts in.
     *
     * Email and phone are separate switches on purpose: phone is the
     * higher-risk field (unique, stable, globally correlatable, and enables
     * smishing/SIM-swap that no rate limit here mitigates). See
     * audits/2026-10-12-security-expert-profile-contact-exposure.md.
     *
     * Owner and privileged viewers (admin/support/super_admin) always see both
     * fields regardless of these flags — see UserProfileController::contactInfoFor().
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('show_email_publicly')->default(false);
            $table->boolean('show_phone_publicly')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['show_email_publicly', 'show_phone_publicly']);
        });
    }
};
