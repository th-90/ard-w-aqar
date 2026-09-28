<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RentPersonalResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        // Build amenities as a keyed object: { wifi: true, ac: false, ... }
        $amenitiesKeyed = [];
        if ($this->amenities) {
            foreach ($this->amenities as $amenity) {
                $amenitiesKeyed[$amenity->slug] = $amenity->is_available;
            }
        }

        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'listing_type' => 'rent',
            'rental_type' => 'personal',
            'rental_duration' => $this->rental_duration,
            'type' => $this->type,
            'name' => $this->name,
            'location' => $this->location,
            'address' => $this->address,
            'latitude' => $this->latitude,
            'longitude' => $this->longitude,
            'price' => $this->price,
            'area' => $this->area,
            'bedrooms' => $this->bedrooms,
            'bathrooms' => $this->bathrooms,
            'roommates' => $this->roommates,
            'amenities' => $amenitiesKeyed,
            'video_url' => $this->video_url,
            'tour_url' => $this->tour_url,
            'photos' => $this->photos->map(function ($photo) {
                return [
                    'id' => $photo->id,
                    'url' => $photo->url,
                    'is_primary' => $photo->is_primary,
                    'order' => $photo->order,
                ];
            }),
            'primary_photo_url' => $this->primaryPhoto?->url,
            // Rating aggregates — populated by RentPersonal::scopeWithRatingAggregates().
            // Null/0 when the scope wasn't applied (e.g. store/update responses).
            // Round to 1 decimal for display; keep raw null when no ratings exist.
            'avg_listing_rating' => $this->avg_listing_rating !== null
                ? round((float) $this->avg_listing_rating, 1)
                : null,
            'avg_host_rating' => $this->avg_host_rating !== null
                ? round((float) $this->avg_host_rating, 1)
                : null,
            'total_ratings' => (int) ($this->total_ratings ?? 0),
            'host' => $this->whenLoaded('user', function () {
                return [
                    'id' => $this->user->id,
                    'first_name' => $this->user->first_name,
                    'last_name' => $this->user->last_name,
                    'profile_picture_url' => $this->user->profile_picture
                        ? '/storage/' . $this->user->profile_picture
                        : null,
                ];
            }),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}