<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Add to sales table
        Schema::table('sales', function (Blueprint $table) {
            $table->string('video_url')->nullable()->after('apartments');
            $table->string('tour_url')->nullable()->after('video_url');
        });

        // Add to rent_personals table
        Schema::table('rent_personals', function (Blueprint $table) {
            $table->string('video_url')->nullable()->after('location');
            $table->string('tour_url')->nullable()->after('video_url');
        });

        // Add to rent_businesses table
        Schema::table('rent_businesses', function (Blueprint $table) {
            $table->string('video_url')->nullable()->after('location');
            $table->string('tour_url')->nullable()->after('video_url');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('sales', function (Blueprint $table) {
            $table->dropColumn(['video_url', 'tour_url']);
        });

        Schema::table('rent_personals', function (Blueprint $table) {
            $table->dropColumn(['video_url', 'tour_url']);
        });

        Schema::table('rent_businesses', function (Blueprint $table) {
            $table->dropColumn(['video_url', 'tour_url']);
        });
    }
};
