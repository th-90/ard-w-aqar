<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Composite indexes for the listing filter + sort.
 *
 * Each listing endpoint filters on one column and sorts by `id DESC`
 * (FiltersListings.php:33-43): `sales.type`, `rent_personals.rental_duration`,
 * `rent_businesses.rental_duration`. A composite `(filter, id)` lets one index
 * serve both the WHERE and the ORDER BY, so MySQL stops walking the PK.
 *
 * Not measurable at the current row count (~26 per table) — this is a
 * structural fix for growth, per audits/2026-10-12-perf-engineer-baseline.md
 * (#6). Deliberately NOT indexing `name`/`location`: the search is
 * `LIKE '%…%'`, which a B-tree cannot use, so those would be pure write
 * overhead.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sales', function (Blueprint $table) {
            $table->index(['type', 'id'], 'sales_type_id_index');
        });

        Schema::table('rent_personals', function (Blueprint $table) {
            $table->index(['rental_duration', 'id'], 'rent_personals_duration_id_index');
        });

        Schema::table('rent_businesses', function (Blueprint $table) {
            $table->index(['rental_duration', 'id'], 'rent_businesses_duration_id_index');
        });
    }

    public function down(): void
    {
        Schema::table('sales', function (Blueprint $table) {
            $table->dropIndex('sales_type_id_index');
        });

        Schema::table('rent_personals', function (Blueprint $table) {
            $table->dropIndex('rent_personals_duration_id_index');
        });

        Schema::table('rent_businesses', function (Blueprint $table) {
            $table->dropIndex('rent_businesses_duration_id_index');
        });
    }
};
