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
        Schema::create('property_photos', function (Blueprint $table) {
            $table->id();
            $table->morphs('photoable'); // photoable_type + photoable_id (indexed)
            $table->string('path'); // relative path in storage, e.g. "photos/sale/1/1730000-abc123.jpg"
            $table->string('original_name')->nullable(); // original filename for reference
            $table->boolean('is_primary')->default(false);
            $table->unsignedInteger('order')->default(0); // for future reordering
            $table->timestamps();

            // Fast lookup: "get all photos for this item" + "get primary photo"
            $table->index(['photoable_type', 'photoable_id', 'is_primary']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('property_photos');
    }
};
