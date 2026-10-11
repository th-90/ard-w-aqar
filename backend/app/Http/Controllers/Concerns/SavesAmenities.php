<?php

namespace App\Http\Controllers\Concerns;

use Illuminate\Database\Eloquent\Model;

/**
 * Persist a rental's amenity rows from a request payload.
 *
 * The client sends amenity slugs as booleans plus optional
 * "<slug>_description" strings. Only slugs in the configured whitelist are
 * written; anything else the client sends is ignored.
 */
trait SavesAmenities
{
    protected function saveAmenities(Model $rental, array $amenityData, string $rentalType): void
    {
        $validSlugs = config("property_amenities.{$rentalType}", []);

        foreach ($validSlugs as $slug) {
            $isAvailable = isset($amenityData[$slug]) ? (bool) $amenityData[$slug] : false;
            $description = $amenityData["{$slug}_description"] ?? null;

            $rental->amenities()->updateOrCreate(
                ['slug' => $slug],
                [
                    'is_available' => $isAvailable,
                    'description' => $description,
                ]
            );
        }
    }
}
