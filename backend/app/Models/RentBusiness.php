<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphMany;

class RentBusiness extends Model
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
     * Get all photos for this business rental.
     */
    public function photos()
    {
        return $this->morphMany(PropertyPhoto::class, 'photoable')->orderBy('order');
    }

    /**
     * Get the primary photo for this business rental.
     */
    public function primaryPhoto()
    {
        return $this->morphOne(PropertyPhoto::class, 'photoable')->where('is_primary', true);
    }

    /**
     * Get all amenity records for this business rental.
     */
    public function amenities()
    {
        return $this->morphMany(PropertyAmenity::class, 'amenityable');
    }

    /**
     * Chat threads anchored to this listing.
     */
    public function conversations(): MorphMany
    {
        return $this->morphMany(Conversation::class, 'listable');
    }
}