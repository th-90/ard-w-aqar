<?php

namespace Database\Seeders;

use App\Models\Sale;
use Illuminate\Database\Seeder;

class SaleSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Attach all seeded sales to the first regular user
        $user = \App\Models\User::where('email', 'user@awa.com')->first();

        if (!$user) {
            $this->command->warn('No user@awa.com found. Run RolePermissionSeeder first.');
            return;
        }

        $sales = [
            ['type' => 'Apartment', 'name' => 'Dabouq Apartment', 'location' => 'Dabouq', 'price' => 1000.00, 'area' => 100, 'bedrooms' => 2, 'bathrooms' => 1.5],
            ['type' => 'Building', 'name' => 'Abdoun Villa', 'location' => 'Abdoun', 'price' => 5000.00, 'area' => 300, 'floors' => 2, 'apartments' => 6],
            ['type' => 'Land', 'name' => 'Sweifieh Commercial Space', 'location' => 'Sweifieh', 'price' => 2000.00, 'area' => 150],
            ['type' => 'Apartment', 'name' => 'Abdali Apartment', 'location' => 'Abdali', 'price' => 10000.00, 'area' => 600, 'bedrooms' => 3, 'bathrooms' => 2],
            ['type' => 'Building', 'name' => 'Madaba Complex', 'location' => 'Madaba', 'price' => 5000.00, 'area' => 900, 'floors' => 3, 'apartments' => 9],
            ['type' => 'Land', 'name' => 'Amman Land', 'location' => 'Amman', 'price' => 2000.00, 'area' => 150],
        ];

        foreach ($sales as $sale) {
            $sale['user_id'] = $user->id;
            Sale::query()->create($sale);
        }
    }
}
