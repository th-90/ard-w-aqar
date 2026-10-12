<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphMany;

class RentPersonal extends Model
{
    use HasFactory;

    protected $fillable = [
        "user_id",
        "rental_duration",
        "type",
        "name",
        "location",
        "address",
        "latitude",
        "longitude",
        "price",
        "area",
        "bedrooms",
        "bathrooms",
        "roommates",
        "video_url",
        "tour_url",
    ];

    protected function casts(): array
    {
        return [
            "rental_duration" => "string",
            "type" => "string",
            "name" => "string",
            "location" => "string",
            "address" => "string",
            "latitude" => "decimal:7",
            "longitude" => "decimal:7",
            "price" => "decimal:2",
            "area" => "integer",
            "bedrooms" => "integer",
            "bathrooms" => "decimal:1",
            "roommates" => "integer",
        ];
    }

    /**
     * Get the user who owns this rental listing.
     */
    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function favourites()
    {
        return $this->morphMany(Favourite::class, 'favouritable');
    }

    /**
     * Get all photos for this personal rental.
     */
    public function photos()
    {
        return $this->morphMany(PropertyPhoto::class, 'photoable')->orderBy('order');
    }

    /**
     * Get the primary photo for this personal rental.
     */
    public function primaryPhoto()
    {
        return $this->morphOne(PropertyPhoto::class, 'photoable')->where('is_primary', true);
    }

    /**
     * Get all amenity records for this personal rental.
     */
    public function amenities()
    {
        return $this->morphMany(PropertyAmenity::class, 'amenityable');
    }

    /**
     * Get all bookings for this personal rental.
     */
    public function bookings()
    {
        return $this->hasMany(Booking::class);
    }

    /**
     * Get only confirmed/pending bookings (i.e., active holds on the calendar).
     */
    public function activeBookings()
    {
        return $this->hasMany(Booking::class)
            ->whereIn('status', ['pending', 'confirmed']);
    }

    /**
     * Ratings received by this listing (polymorphic).
     */
    public function ratings(): MorphMany
    {
        return $this->morphMany(Rating::class, 'rateable');
    }

    /**
     * Chat threads anchored to this listing.
     */
    public function conversations(): MorphMany
    {
        return $this->morphMany(Conversation::class, 'listable');
    }

    /**
     * Eager-load rating aggregates without N+1.
     *
     * Adds: avg_listing_rating, avg_host_rating, total_ratings
     *
     * Reusable — apply to any RentPersonal query that feeds the resource.
     * Mirror this scope on Sale / RentBusiness when ratings expand to them.
     */
    public function scopeWithRatingAggregates($query)
    {
        return $query
            ->withAvg('ratings as avg_listing_rating', 'listing_rating')
            ->withAvg('ratings as avg_host_rating', 'host_rating')
            ->withCount('ratings as total_ratings');
    }

}