<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database with a site that looks "in use".
     *
     * - PassportClientSeeder  OAuth personal-access client
     * - RolePermissionSeeder  roles/permissions + admin/support/super_admin users
     * - DemoSeeder            60 listings, 3 bookings, photos, amenities
     * - RatingsSeeder         completed bookings + ratings across every rental
     * - DemoExperienceSeeder  host verifications (all states) + favourites
     *
     * Still optional (run manually — not covered here):
     * - ExtraUsersSeeder (needs user2@awa.com / user3@awa.com, which nothing seeds yet)
     * - SaleSeeder, RentPersonalSeeder, RentBusinessSeeder (legacy per-type rows)
     */
    public function run(): void
    {
        $this->call([
            PassportClientSeeder::class,
            RolePermissionSeeder::class,
            DemoSeeder::class,
            RatingsSeeder::class,
            DemoExperienceSeeder::class,
        ]);
    }
}