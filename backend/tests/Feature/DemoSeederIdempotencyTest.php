<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\PropertyAmenity;
use App\Models\PropertyPhoto;
use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Sale;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DemoSeederIdempotencyTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_seeding_twice_does_not_duplicate_or_orphan_listing_dependents(): void
    {
        $this->seed(DatabaseSeeder::class);
        $firstCounts = $this->dependentCounts();
        $this->assertSame(0, $this->orphanCount());

        $this->seed(DatabaseSeeder::class);

        $this->assertSame($firstCounts, $this->dependentCounts());
        $this->assertSame(0, $this->orphanCount());
    }

    private function dependentCounts(): array
    {
        return [
            'listings' => Sale::count() + RentPersonal::count() + RentBusiness::count(),
            'bookings' => Booking::count(),
            'ratings' => DB::table('ratings')->count(),
            'photos' => PropertyPhoto::count(),
            'amenities' => PropertyAmenity::count(),
        ];
    }

    private function orphanCount(): int
    {
        $orphans = 0;

        foreach ([
            Sale::class => 'sales',
            RentPersonal::class => 'rent_personals',
            RentBusiness::class => 'rent_businesses',
        ] as $listingType => $table) {
            $listingIds = DB::table($table)->select('id');

            $orphans += PropertyPhoto::where('photoable_type', $listingType)
                ->whereNotIn('photoable_id', $listingIds)
                ->count();
            $orphans += PropertyAmenity::where('amenityable_type', $listingType)
                ->whereNotIn('amenityable_id', $listingIds)
                ->count();
            $orphans += DB::table('favourites')
                ->where('favouritable_type', $listingType)
                ->whereNotIn('favouritable_id', $listingIds)
                ->count();
            $orphans += DB::table('ratings')
                ->where('rateable_type', $listingType)
                ->whereNotIn('rateable_id', $listingIds)
                ->count();
        }

        return $orphans;
    }
}
