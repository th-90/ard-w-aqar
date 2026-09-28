<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SaleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'listing_type' => 'sale',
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
            'floors' => $this->floors,
            'apartments' => $this->apartments,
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