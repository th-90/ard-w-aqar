<?php

namespace Tests\Feature;

use App\Models\PropertyAmenity;
use App\Models\PropertyPhoto;
use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Sale;
use App\Models\User;
use App\Support\ListingNormalizer;
use Tests\TestCase;

/**
 * Pins the exact output of ListingNormalizer — the shared shape behind
 * /all-my-properties and /users/{id}/listings. Both endpoints previously
 * hand-rolled this array; these assertions freeze key order and values so a
 * future edit cannot silently change the API shape.
 */
class ListingNormalizerTest extends TestCase
{
    private function photo(int $id, string $path, bool $primary, int $order): PropertyPhoto
    {
        $photo = new PropertyPhoto(['path' => $path, 'is_primary' => $primary, 'order' => $order]);
        $photo->id = $id;

        return $photo;
    }

    private function host(): User
    {
        $user = new User([
            'first_name' => 'Ada',
            'last_name' => 'Lovelace',
            'profile_picture' => 'avatars/ada.jpg',
        ]);
        $user->id = 7;

        return $user;
    }

    private function sale(): Sale
    {
        $sale = new Sale([
            'user_id' => 7,
            'type' => 'apartment',
            'name' => 'Skyline Loft',
            'location' => 'New York',
            'address' => '1 Main St',
            'latitude' => '40.7128',
            'longitude' => '-74.0060',
            'price' => '1500.50',
            'area' => 120,
            'bedrooms' => 3,
            'bathrooms' => '2.5',
            'floors' => 2,
            'apartments' => 4,
            'video_url' => 'https://youtu.be/abc',
            'tour_url' => null,
        ]);
        $sale->id = 1;
        $sale->created_at = '2026-01-01 00:00:00';
        $sale->updated_at = '2026-01-02 00:00:00';
        $sale->setRelation('photos', collect([$this->photo(5, 'photos/hero.jpg', true, 1)]));
        $sale->setRelation('primaryPhoto', $this->photo(5, 'photos/hero.jpg', true, 1));
        $sale->setRelation('user', $this->host());

        return $sale;
    }

    private function personalRental(): RentPersonal
    {
        $rental = new RentPersonal([
            'user_id' => 7,
            'rental_duration' => 'long_term',
            'type' => 'apartment',
            'name' => 'Garden Flat',
            'location' => 'London',
            'address' => '2 Park Rd',
            'latitude' => '51.5074',
            'longitude' => '-0.1278',
            'price' => '900.00',
            'area' => 80,
            'bedrooms' => 2,
            'bathrooms' => '1.5',
            'roommates' => 1,
            'video_url' => null,
            'tour_url' => null,
        ]);
        $rental->id = 2;
        $rental->created_at = '2026-02-01 00:00:00';
        $rental->updated_at = '2026-02-02 00:00:00';
        $rental->setRelation('photos', collect([]));
        $rental->setRelation('primaryPhoto', null);
        $rental->setRelation('user', $this->host());
        $rental->setRelation('amenities', collect([
            (new PropertyAmenity(['slug' => 'wifi', 'is_available' => true]))->setAttribute('id', 1),
            (new PropertyAmenity(['slug' => 'ac', 'is_available' => false]))->setAttribute('id', 2),
        ]));
        $rental->avg_listing_rating = 4.26;
        $rental->avg_host_rating = null;
        $rental->total_ratings = '12';

        return $rental;
    }

    public function test_sale_shape_key_order_and_values(): void
    {
        $result = ListingNormalizer::normalize($this->sale(), 'sale');

        $this->assertSame([
            'id', 'user_id', '_type', 'listing_type', 'rental_type', 'rental_duration',
            'type', 'name', 'location', 'address', 'latitude', 'longitude', 'price',
            'area', 'bedrooms', 'bathrooms', 'floors', 'apartments', 'roommates',
            'amenities', 'video_url', 'tour_url', 'photos', 'primary_photo_url',
            'host', 'created_at', 'updated_at',
        ], array_keys($result));

        $this->assertSame('sale', $result['_type']);
        $this->assertSame('sale', $result['listing_type']);
        $this->assertNull($result['rental_type']);
        $this->assertNull($result['rental_duration']);
        $this->assertSame(2, $result['floors']);
        $this->assertSame(4, $result['apartments']);
        $this->assertNull($result['roommates']);
        $this->assertNull($result['amenities']);
        $this->assertSame([
            ['id' => 5, 'url' => '/storage/photos/hero.jpg', 'is_primary' => true, 'order' => 1],
        ], $result['photos']->all());
        $this->assertSame('/storage/photos/hero.jpg', $result['primary_photo_url']);
        $this->assertSame([
            'id' => 7,
            'first_name' => 'Ada',
            'last_name' => 'Lovelace',
            'profile_picture_url' => '/storage/avatars/ada.jpg',
        ], $result['host']);
        $this->assertSame('2026-01-01 00:00:00', $result['created_at']->toDateTimeString());
    }

    public function test_personal_rental_shape_with_ratings(): void
    {
        $result = ListingNormalizer::normalize($this->personalRental(), 'rent-personal', true);

        $this->assertSame([
            'id', 'user_id', '_type', 'listing_type', 'rental_type', 'rental_duration',
            'type', 'name', 'location', 'address', 'latitude', 'longitude', 'price',
            'area', 'bedrooms', 'bathrooms', 'floors', 'apartments', 'roommates',
            'amenities', 'video_url', 'tour_url', 'photos', 'primary_photo_url',
            'host', 'avg_listing_rating', 'avg_host_rating', 'total_ratings',
            'created_at', 'updated_at',
        ], array_keys($result));

        $this->assertSame('rent-personal', $result['_type']);
        $this->assertSame('rent', $result['listing_type']);
        $this->assertSame('personal', $result['rental_type']);
        $this->assertSame('long_term', $result['rental_duration']);
        $this->assertNull($result['floors']);
        $this->assertNull($result['apartments']);
        $this->assertSame(1, $result['roommates']);
        $this->assertSame(['wifi' => true, 'ac' => false], $result['amenities']);
        $this->assertSame([], $result['photos']->all());
        $this->assertNull($result['primary_photo_url']);
        $this->assertSame(4.3, $result['avg_listing_rating']);
        $this->assertNull($result['avg_host_rating']);
        $this->assertSame(12, $result['total_ratings']);
    }

    public function test_null_branches(): void
    {
        // Rental with no user, no photos, no ratings → nulls and empty arrays.
        $rental = new RentPersonal([
            'user_id' => 7,
            'rental_duration' => 'long_term',
            'type' => 'apartment',
            'name' => 'Bare Flat',
            'location' => null,
            'address' => null,
            'latitude' => null,
            'longitude' => null,
            'price' => '500.00',
            'area' => 40,
            'bedrooms' => 1,
            'bathrooms' => '1.0',
            'roommates' => 0,
            'video_url' => null,
            'tour_url' => null,
        ]);
        $rental->id = 4;
        $rental->created_at = '2026-04-01 00:00:00';
        $rental->updated_at = '2026-04-02 00:00:00';
        $rental->setRelation('photos', collect([]));
        $rental->setRelation('primaryPhoto', null);
        $rental->setRelation('user', null);
        $rental->setRelation('amenities', collect([]));
        $rental->avg_listing_rating = null;
        $rental->avg_host_rating = null;
        $rental->total_ratings = null;

        $result = ListingNormalizer::normalize($rental, 'rent-personal', true);

        $this->assertNull($result['host']);
        $this->assertNull($result['primary_photo_url']);
        $this->assertSame([], $result['photos']->all());
        $this->assertNull($result['avg_listing_rating']);
        $this->assertNull($result['avg_host_rating']);
        $this->assertSame(0, $result['total_ratings']);

        // Host present but without a profile picture → null URL, not a broken path.
        $user = new User(['first_name' => 'Bob', 'last_name' => 'Builder', 'profile_picture' => null]);
        $user->id = 8;
        $rental->setRelation('user', $user);

        $result = ListingNormalizer::normalize($rental, 'rent-personal', true);

        $this->assertSame([
            'id' => 8,
            'first_name' => 'Bob',
            'last_name' => 'Builder',
            'profile_picture_url' => null,
        ], $result['host']);
    }

    public function test_rental_without_ratings_flag_omits_rating_keys(): void
    {
        $result = ListingNormalizer::normalize($this->personalRental(), 'rent-personal');

        $this->assertArrayNotHasKey('avg_listing_rating', $result);
        $this->assertArrayNotHasKey('avg_host_rating', $result);
        $this->assertArrayNotHasKey('total_ratings', $result);
    }

    public function test_business_rental_shape(): void
    {
        $rental = new RentBusiness([
            'user_id' => 7,
            'rental_duration' => 'short_term',
            'type' => 'office',
            'name' => 'WeWork Corner',
            'location' => 'Berlin',
            'address' => '3 Hauptstr',
            'latitude' => '52.5200',
            'longitude' => '13.4050',
            'price' => '2000.00',
            'area' => 200,
            'bedrooms' => 0,
            'bathrooms' => '2.0',
            'roommates' => 0,
            'video_url' => null,
            'tour_url' => null,
        ]);
        $rental->id = 3;
        $rental->created_at = '2026-03-01 00:00:00';
        $rental->updated_at = '2026-03-02 00:00:00';
        $rental->setRelation('photos', collect([]));
        $rental->setRelation('primaryPhoto', null);
        $rental->setRelation('user', $this->host());
        $rental->setRelation('amenities', collect([]));

        $result = ListingNormalizer::normalize($rental, 'rent-business');

        $this->assertSame('rent-business', $result['_type']);
        $this->assertSame('business', $result['rental_type']);
        $this->assertSame('short_term', $result['rental_duration']);
        $this->assertSame([], $result['amenities']);
        $this->assertArrayNotHasKey('avg_listing_rating', $result);
    }
}