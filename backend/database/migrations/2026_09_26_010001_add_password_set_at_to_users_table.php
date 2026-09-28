<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Every account carries a password value, because social-only
            // users are provisioned with an unguessable random one. This
            // column is therefore the only reliable way to tell "this person
            // has never had a password of their own" apart from "this person
            // registered with a password and later linked a provider".
            $table->timestamp('password_set_at')->nullable()->after('email_verified_at');
        });

        // Every pre-existing account registered with a password, so backfill
        // them all. COALESCE keeps the original creation time where we have
        // one and works on both MySQL and SQLite.
        DB::table('users')->update([
            'password_set_at' => DB::raw('COALESCE(created_at, CURRENT_TIMESTAMP)'),
        ]);
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('password_set_at');
        });
    }
};
