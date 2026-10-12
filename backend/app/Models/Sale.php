<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphMany;

class Sale extends Model
{
    use HasFactory;

    protected $fillable = [
        "user_id",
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
        "floors",
        "apartments",
        "video_url",
        "tour_url",
    ];

    protected function casts(): array
    {
        return [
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
            "floors" => "integer",
            "apartments" => "integer",
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function favourites()
    {
        return $this->morphMany(Favourite::class, 'favouritable');
    }

    /**
     * Get all photos for this sale listing.
     */
    public function photos()
    {
        return $this->morphMany(PropertyPhoto::class, 'photoable')->orderBy('order');
    }

    /**
     * Get the primary photo for this sale listing.
     */
    public function primaryPhoto()
    {
        return $this->morphOne(PropertyPhoto::class, 'photoable')->where('is_primary', true);
    }

    /**
     * Chat threads anchored to this listing.
     */
    public function conversations(): MorphMany
    {
        return $this->morphMany(Conversation::class, 'listable');
    }
}