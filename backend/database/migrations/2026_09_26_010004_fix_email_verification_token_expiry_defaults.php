<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Corrects email_verification_tokens.expires_at on databases created
     * before the original migration was fixed.
     *
     * On MariaDB/MySQL with explicit_defaults_for_timestamp=0, the first
     * TIMESTAMP column of a table is silently given
     * `DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`. That landed on
     * expires_at, so every UPDATE against a verification-token row reset its
     * expiry to the current time. A token that should have expired could be
     * kept alive by any write to its row — this is an authentication-token
     * lifetime bug, not a cosmetic one.
     *
     * The column is rebuilt as DATETIME, which has no implicit defaults, so
     * expires_at now means exactly what it says and nothing else can move it.
     *
     * @see 2026_09_26_000000_create_email_verification_tokens_table.php
     */
    public function up(): void
    {
        if (! Schema::hasTable('email_verification_tokens')) {
            return;
        }

        // The defect is specific to MySQL/MariaDB's implicit TIMESTAMP
        // handling. SQLite (the test driver) has no such behaviour, and the
        // column is already DATETIME there, so there is nothing to correct.
        if (DB::connection()->getDriverName() !== 'mysql') {
            return;
        }

        $current = DB::selectOne(
            "SELECT COLUMN_DEFAULT, EXTRA FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'email_verification_tokens'
             AND COLUMN_NAME = 'expires_at'"
        );

        // Only rebuild when the magic default is actually present, so this is
        // a no-op on installs that never had the problem.
        $needsFix = $current === null
            || str_contains(strtolower((string) $current->EXTRA), 'on update')
            || strtolower((string) $current->COLUMN_DEFAULT) === 'current_timestamp()';

        if (! $needsFix) {
            return;
        }

        DB::statement('ALTER TABLE email_verification_tokens MODIFY expires_at DATETIME NOT NULL');
    }

    public function down(): void
    {
        // Restoring the magic defaults would reintroduce the bug, so this is
        // intentionally irreversible.
    }
};
