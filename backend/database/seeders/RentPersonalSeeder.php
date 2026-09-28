<?php

namespace Database\Seeders;

use App\Models\RentPersonal;
use App\Models\User;
use Illuminate\Database\Seeder;

class RentPersonalSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $user = User::where('email', 'user@awa.com')->first();

        if (!$user) {
            $this->command->warn('No user@awa.com found. Run RolePermissionSeeder first.');
            return;
        }

        $rentals = [
            [
                'rental_duration' => 'short_term',
                'type' => 'apartment',
                'name' => 'Cozy Studio in Jabal Amman',
                'location' => 'Jabal Amman',
                'price' => 400.00,
                'area' => 60,
                'bedrooms' => 1,
                'bathrooms' => 1,
                'roommates' => 0,
            ],
            [
                'rental_duration' => 'long_term',
                'type' => 'apartment',
                'name' => 'Modern Flat in Abdoun',
                'location' => 'Abdoun',
                'price' => 850.00,
                'area' => 130,
                'bedrooms' => 2,
                'bathrooms' => 2,
                'roommates' => 1,
            ],
            [
                'rental_duration' => 'short_term',
                'type' => 'apartment',
                'name' => 'Airbnb Style Stay in Sweifieh',
                'location' => 'Sweifieh',
                'price' => 300.00,
                'area' => 45,
                'bedrooms' => 1,
                'bathrooms' => 1,
                'roommates' => 0,
            ],
            [
                'rental_duration' => 'long_term',
                'type' => 'apartment',
                'name' => 'Shared Flat in Rainbow Street',
                'location' => 'Rainbow Street',
                'price' => 500.00,
                'area' => 90,
                'bedrooms' => 3,
                'bathrooms' => 1,
                'roommates' => 2,
            ],
            [
                'rental_duration' => 'long_term',
                'type' => 'apartment',
                'name' => 'Family Apartment in Dabouq',
                'location' => 'Dabouq',
                'price' => 1200.00,
                'area' => 200,
                'bedrooms' => 3,
                'bathrooms' => 2,
                'roommates' => 0,
            ],
        ];

        foreach ($rentals as $rental) {
            $rental['user_id'] = $user->id;
            RentPersonal::query()->create($rental);
        }
    }
}