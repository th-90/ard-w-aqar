<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Existing installs created national_id/address as NOT NULL. Legacy
        // rows carry no PII, so relax them. Fresh installs already have them
        // nullable (see the create migration), making this a no-op there.
        Schema::table('host_verifications', function (Blueprint $table) {
            $table->string('national_id')->nullable()->change();
            $table->string('address')->nullable()->change();
        });

        // Convert the fabricated "approved" grandfather rows into an honest
        // legacy state: no reviewer, no review timestamp, no PII.
        DB::table('host_verifications')
            ->where('status', 'approved')
            ->where('national_id', 'grandfathered')
            ->where('address', 'grandfathered')
            ->where('statement', 'Existing host before verification was introduced')
            ->update([
                'status' => 'legacy',
                'national_id' => null,
                'address' => null,
                'statement' => 'Legacy host (grandfathered before verification was introduced)',
                'reviewed_by' => null,
                'reviewed_at' => null,
                'updated_at' => now(),
            ]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::table('host_verifications')
            ->where('status', 'legacy')
            ->where('statement', 'Legacy host (grandfathered before verification was introduced)')
            ->update([
                'status' => 'approved',
                'national_id' => 'grandfathered',
                'address' => 'grandfathered',
                'statement' => 'Existing host before verification was introduced',
                'reviewed_at' => DB::raw('created_at'),
                'updated_at' => now(),
            ]);
    }
};
