<?php

namespace Tests\Feature;

use App\Models\PropertyAmenity;
use App\Models\PropertyPhoto;
use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Sale;
use Database\Seeders\ExtraUsersSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * ExtraUsersSeeder must be runnable standalone and idempotent.
 *
 * It used to firstOrFail() on user2@awa.com / user3@awa.com, which nothing
 * created, so it could not run at all. It now creates them on demand; this
 * test pins both that it runs and that a second run does not duplicate or
 * orphan listing dependents (mirrors DemoSeederIdempotencyTest).
 */
class ExtraUsersSeederIdempotencyTest extends TestCase
{
    use RefreshDatabase;

    public function test_extra_users_seeding_twice_does_not_duplicate_or_orphan_listing_dependents(): void
    {
        $this->seed(RolePermissionSeeder::class);

        $this->seed(ExtraUsersSeeder::class);
        $firstCounts = $this->dependentCounts();
        $this->assertSame(0, $this->orphanCount());

        $this->seed(ExtraUsersSeeder::class);

        $this->assertSame($firstCounts, $this->dependentCounts());
        $this->assertSame(0, $this->orphanCount());
    }

    public function test_it_creates_the_accounts_it_needs(): void
    {
        $this->seed(RolePermissionSeeder::class);
        $this->seed(ExtraUsersSeeder::class);

        $this->assertDatabaseHas('users', ['email' => 'user2@awa.com']);
        $this->assertDatabaseHas('users', ['email' => 'user3@awa.com']);
    }

    private function dependentCounts(): array
    {
        return [
            'listings' => Sale::count() + RentPersonal::count() + RentBusiness::count(),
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
        }

        return $orphans;
    }
}
