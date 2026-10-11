<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Model;

/**
 * Produces the common "listing" shape shared by the host-profile grid
 * (`UserProfileController::listings`) and the owner's own property list
 * (`AllMyPropertiesController::index`).
 *
 * Both callers previously hand-rolled this array once per listing type; the
 * two copies had to be kept in step by hand. The shape is deliberately flat
 * and identical across sale / rent-personal / rent-business so the frontend
 * can render one card component.
 */
final class ListingNormalizer
{
    /**
     * @param  'sale'|'rent-personal'|'rent-business'  $type
     * @param  bool  $withRatings  Include the rating aggregate keys. Only the
     *                             profile grid loads them (via
     *                             `RentPersonal::scopeWithRatingAggregates`);
     *                             the owner list omits them entirely.
     * @return array<string, mixed>
     */
    public static function normalize(Model $listing, string $type, bool $withRatings = false): array
    {
        $isSale = $type === 'sale';

        $normalized = [
            'id' => $listing->id,
            'user_id' => $listing->user_id,
            '_type' => $type,
            'listing_type' => $isSale ? 'sale' : 'rent',
            'rental_type' => $isSale ? null : ($type === 'rent-personal' ? 'personal' : 'business'),
            'rental_duration' => $isSale ? null : $listing->rental_duration,
            'type' => $listing->type,
            'name' => $listing->name,
            'location' => $listing->location,
            'address' => $listing->address,
            'latitude' => $listing->latitude,
            'longitude' => $listing->longitude,
            'price' => $listing->price,
            'area' => $listing->area,
            'bedrooms' => $listing->bedrooms,
            'bathrooms' => $listing->bathrooms,
            'floors' => $isSale ? $listing->floors : null,
            'apartments' => $isSale ? $listing->apartments : null,
            'roommates' => $isSale ? null : $listing->roommates,
            'amenities' => $isSale ? null : self::amenitiesKeyed($listing),
            'video_url' => $listing->video_url,
            'tour_url' => $listing->tour_url,
            'photos' => $listing->photos->map(fn ($photo) => [
                'id' => $photo->id,
                'url' => $photo->url,
                'is_primary' => $photo->is_primary,
                'order' => $photo->order,
            ]),
            'primary_photo_url' => $listing->primaryPhoto?->url,
            'host' => $listing->user ? [
                'id' => $listing->user->id,
                'first_name' => $listing->user->first_name,
                'last_name' => $listing->user->last_name,
                'profile_picture_url' => $listing->user->profile_picture
                    ? '/storage/'.$listing->user->profile_picture
                    : null,
            ] : null,
        ];

        if ($withRatings) {
            $normalized['avg_listing_rating'] = $listing->avg_listing_rating !== null
                ? round((float) $listing->avg_listing_rating, 1)
                : null;
            $normalized['avg_host_rating'] = $listing->avg_host_rating !== null
                ? round((float) $listing->avg_host_rating, 1)
                : null;
            $normalized['total_ratings'] = (int) ($listing->total_ratings ?? 0);
        }

        $normalized['created_at'] = $listing->created_at;
        $normalized['updated_at'] = $listing->updated_at;

        return $normalized;
    }

    /**
     * Amenity rows as a keyed object: { wifi: true, ac: false, ... }.
     *
     * @return array<string, bool>
     */
    private static function amenitiesKeyed(Model $listing): array
    {
        $keyed = [];

        if ($listing->amenities) {
            foreach ($listing->amenities as $amenity) {
                $keyed[$amenity->slug] = $amenity->is_available;
            }
        }

        return $keyed;
    }
}
