<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * Ratings are tied to a completed Booking. Each booking can be rated
     * exactly once by its renter (enforced via unique constraint). A single
     * submission captures both the listing rating and the host rating.
     *
     * `rateable_type` / `rateable_id` point at the listing being rated
     * (RentPersonal today; Sale / RentBusiness possible later). `host_id`
     * is stored explicitly so host-level aggregations stay cheap and the
     * row remains meaningful even if the source listing is deleted.
     */
    public function up(): void
    {
        Schema::create('ratings', function (Blueprint $table) {
            $table->id();

            // The booking that authorized this rating
            $table->foreignId('booking_id')
                ->constrained('bookings')
                ->onDelete('cascade');

            // The user who wrote the rating (the renter)
            $table->foreignId('rater_id')
                ->constrained('users')
                ->onDelete('cascade');

            // The listing being rated (polymorphic: RentPersonal now, more later)
            $table->morphs('rateable');

            // The host being rated (redundant with booking, kept explicit)
            $table->foreignId('host_id')
                ->constrained('users')
                ->onDelete('cascade');

            // Ratings: 1–5 stars each, on the same submission
            $table->unsignedTinyInteger('listing_rating');
            $table->unsignedTinyInteger('host_rating');

            // Written review (optional) + host's reply (optional)
            $table->text('review')->nullable();
            $table->text('host_response')->nullable();
            $table->timestamp('host_responded_at')->nullable();

            $table->timestamps();

            // Enforce "one rating per booking per rater"
            $table->unique(['booking_id', 'rater_id'], 'ratings_booking_rater_unique');

            // Fast lookups for aggregation + "my ratings" queries
            $table->index('host_id');
            $table->index('rater_id');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('ratings');
    }
};
