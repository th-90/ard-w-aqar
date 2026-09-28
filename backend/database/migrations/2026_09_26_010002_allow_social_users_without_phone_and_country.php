<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Accounts provisioned from a provider sign-in have no phone number and no
     * country — the provider only tells us an email and a display name. Both
     * columns were NOT NULL, which would have made social sign-up impossible.
     *
     * Both become nullable HERE ONLY. Registration and profile update still
     * require them (RegisterationRequest / UpdateProfileRequest), so the only
     * way to end up with a null is to sign up through a provider — and those
     * users are pushed through the set-password / profile-completion flow
     * before they can do anything that needs a contact number.
     *
     * MySQL allows any number of NULLs under a UNIQUE index, so relaxing
     * nullability does not weaken the uniqueness of real phone numbers.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('phone_number')->nullable()->change();
            $table->string('country')->nullable()->change();
        });
    }

    public function down(): void
    {
        // Any social-only account created while this migration was applied has
        // a null here, so the original NOT NULL cannot be restored without
        // first deleting those rows. Fail loudly instead of corrupting data.
        if (DB::table('users')->whereNull('phone_number')->orWhereNull('country')->exists()) {
            throw new RuntimeException(
                'Cannot restore NOT NULL on users.phone_number / users.country: '
                .'social-only accounts exist without them. Delete or complete those '
                .'accounts first, then re-run this migration.'
            );
        }

        Schema::table('users', function (Blueprint $table) {
            $table->string('phone_number')->nullable(false)->change();
            $table->string('country')->nullable(false)->change();
        });
    }
};
