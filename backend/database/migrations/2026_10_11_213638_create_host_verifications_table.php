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
        Schema::create('host_verifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('national_id');
            $table->string('address');
            $table->text('statement');
            $table->string('status')->default('pending'); // pending | approved | rejected
            $table->text('rejection_reason')->nullable();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'status']);
        });

        // Grandfather existing hosts: give every current host an approved
        // verification record so the user->host toggle gate does not lock
        // them out. No-op on fresh installs (no users exist yet).
        DB::table('host_verifications')->insertUsing(
            ['user_id', 'national_id', 'address', 'statement', 'status', 'reviewed_at', 'created_at', 'updated_at'],
            DB::table('users')
                ->join('roles', 'users.role_id', '=', 'roles.id')
                ->where('roles.slug', 'host')
                ->selectRaw(
                    "users.id, 'grandfathered', 'grandfathered', 'Existing host before verification was introduced', 'approved', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP"
                )
        );
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('host_verifications');
    }
};