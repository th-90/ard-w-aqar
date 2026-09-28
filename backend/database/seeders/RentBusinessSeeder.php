<?php

namespace Database\Seeders;

use App\Models\RentBusiness;
use App\Models\User;
use Illuminate\Database\Seeder;

class RentBusinessSeeder extends Seeder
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
                'rental_duration' => 'long_term',
                'type' => 'office',
                'name' => 'Office Space in Abdali',
                'location' => 'Abdali',
                'price' => 2500.00,
                'area' => 150,
                'bedrooms' => 0,
                'bathrooms' => 1,
                'roommates' => 0,
            ],
            [
                'rental_duration' => 'short_term',
                'type' => 'pop-up',
                'name' => 'Pop-Up Retail Space in Sweifieh',
                'location' => 'Sweifieh',
                'price' => 800.00,
                'area' => 40,
                'bedrooms' => 0,
                'bathrooms' => 1,
                'roommates' => 0,
            ],
            [
                'rental_duration' => 'long_term',
                'type' => 'office',
                'name' => 'Corporate Floor in Shmeisani',
                'location' => 'Shmeisani',
                'price' => 4500.00,
                'area' => 400,
                'bedrooms' => 0,
                'bathrooms' => 3,
                'roommates' => 0,
            ],
            [
                'rental_duration' => 'short_term',
                'type' => 'pop-up',
                'name' => 'Seasonal Kiosk in City Mall',
                'location' => 'City Mall',
                'price' => 600.00,
                'area' => 25,
                'bedrooms' => 0,
                'bathrooms' => 0,
                'roommates' => 0,
            ],
        ];

        foreach ($rentals as $rental) {
            $rental['user_id'] = $user->id;
            RentBusiness::query()->create($rental);
        }
    }
}