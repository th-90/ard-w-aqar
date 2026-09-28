<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('social_accounts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();

            // Slug of the identity provider ('google', 'apple'), constrained to
            // the allow-list in config/social_auth.php. Deliberately a plain
            // string rather than a DB enum so a new provider does not require
            // a schema migration, and an unknown value is rejected in app code.
            $table->string('provider', 32);

            // The provider's own stable subject identifier (Google's `sub`,
            // Apple's `sub`). This — not the email — is the account key: emails
            // change and are not guaranteed unique across providers.
            $table->string('provider_user_id', 191);

            // Optional profile image URL reported by the provider. Never
            // rendered as raw markup by any client.
            $table->string('avatar', 2048)->nullable();

            $table->timestamps();

            // One provider identity maps to exactly one local account, which
            // is what makes "never auto-link to an existing account" safe.
            $table->unique(['provider', 'provider_user_id']);
            $table->index('user_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('social_accounts');
    }
};
