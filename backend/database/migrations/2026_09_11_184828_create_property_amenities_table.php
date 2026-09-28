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
        Schema::create('property_amenities', function (Blueprint $table) {
            $table->id();
            $table->morphs('amenityable'); // amenityable_type + amenityable_id (indexed)
            $table->string('slug');        // "wifi", "ac", "furnished", etc.
            $table->boolean('is_available')->default(false);
            $table->string('description')->nullable(); // future use
            $table->timestamps();

            // Prevent duplicate amenity rows for the same listing
            $table->unique(
                ['amenityable_type', 'amenityable_id', 'slug'],
                'property_amenity_unique'
            );
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('property_amenities');
    }
};
