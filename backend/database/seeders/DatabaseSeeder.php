<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     *
     * Runs the roles/permissions + baseline users (RolePermissionSeeder)
     * and the main demo dataset (DemoSeeder).
     *
     * Optional extras (run manually when wanted):
     * - RatingsSeeder    (bulk ratings across rent-personal listings)
     * - ExtraUsersSeeder (extra user@awa.com / user2@awa.com / user3@awa.com listings)
     * - SaleSeeder, RentPersonalSeeder, RentBusinessSeeder (legacy per-type rows)
     */
    public function run(): void
    {
        $this->call([
            PassportClientSeeder::class,
            RolePermissionSeeder::class,
            DemoSeeder::class,
        ]);
    }
}