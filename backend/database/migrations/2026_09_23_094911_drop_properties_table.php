<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Drop the legacy single-table `properties` table.
     *
     * Removed because no model/controller uses it (superseded by the
     * sales / rent_personals / rent_businesses tables). This is a no-op
     * on fresh installs because the original create migrations were removed.
     */
    public function up(): void
    {
        Schema::dropIfExists('properties');
    }

    /**
     * Reverse: intentionally not re-creatable — the original schema is gone.
     */
    public function down(): void
    {
        //
    }
};
