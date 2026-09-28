<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A provider sign-in happens in the browser and cannot finish there: the
     * API is stateless (Passport bearer tokens) and the app is a separate
     * client, so the callback cannot simply hand a token back to the browser.
     *
     * Instead the callback verifies the identity, then parks it behind a
     * single-use exchange code with a 2-minute life. The client posts that
     * code to the API, which redeems it for a real bearer token. This keeps
     * the access/refresh token out of the URL, out of the browser history and
     * out of any referrer — a code that leaks is nearly harmless, a leaked
     * bearer token is not.
     */
    public function up(): void
    {
        Schema::create('social_auth_codes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();

            // SHA-256 of the code, never the code itself. A dump of this table
            // therefore yields nothing that can be redeemed.
            $table->string('code_hash', 64)->unique();

            // Which provider minted this code — carried for audit only. It is
            // never read back out to decide authorisation.
            $table->string('provider', 32);

            // Set the moment the code is redeemed. A second redemption of the
            // same row matches zero rows and is refused, which is what makes
            // the code single-use even under concurrent requests.
            $table->dateTime('used_at')->nullable();

            $table->dateTime('expires_at');
            $table->timestamps();

            // Housekeeping sweep.
            $table->index('expires_at');
            $table->index('user_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('social_auth_codes');
    }
};
