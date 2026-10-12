<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\PropertyAmenity;
use App\Models\PropertyPhoto;
use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Sale;
use App\Models\User;
use Database\Seeders\Concerns\PromotesListingOwnersToHost;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class ExtraUsersSeeder extends Seeder
{
    use PromotesListingOwnersToHost;

    /**
     * Add 6 mixed listings to each of user@awa.com, user2@awa.com, user3@awa.com.
     * Does NOT touch @demo.test users or their data.
     *
     * Idempotent: wipes listings owned by these 3 users before inserting.
     *
     * user@awa.com is created by RolePermissionSeeder; user2/user3 are created
     * here on demand, so this seeder runs standalone (after RolePermissionSeeder
     * for the role rows) instead of failing on a missing account.
     *
     * Usage: php artisan db:seed --class=ExtraUsersSeeder
     */
    public function run(): void
    {
        // --- 1. Resolve the three users (creating user2/user3 if absent) ---
        $userRoleId = DB::table('roles')->where('slug', 'user')->value('id');

        $u1 = User::where('email', 'user@awa.com')->firstOrFail();
        $u2 = User::firstOrCreate(
            ['email' => 'user2@awa.com'],
            [
                'first_name' => 'Demo', 'last_name' => 'User Two',
                'phone_number' => '+962790000005', 'country' => 'Jordan',
                'password' => Hash::make('Password123!'),
                'role_id' => $userRoleId,
            ]
        );
        $u3 = User::firstOrCreate(
            ['email' => 'user3@awa.com'],
            [
                'first_name' => 'Demo', 'last_name' => 'User Three',
                'phone_number' => '+962790000006', 'country' => 'Jordan',
                'password' => Hash::make('Password123!'),
                'role_id' => $userRoleId,
            ]
        );
        $userIds = [$u1->id, $u2->id, $u3->id];

        // --- 2. Wipe any prior listings for these users (safe re-run) ---
        $listingIdsByType = [
            Sale::class => Sale::whereIn('user_id', $userIds)->pluck('id'),
            RentPersonal::class => RentPersonal::whereIn('user_id', $userIds)->pluck('id'),
            RentBusiness::class => RentBusiness::whereIn('user_id', $userIds)->pluck('id'),
        ];

        $bookingQuery = Booking::whereIn('host_id', $userIds);

        if ($listingIdsByType[RentPersonal::class]->isNotEmpty()) {
            $bookingQuery->orWhereIn('rent_personal_id', $listingIdsByType[RentPersonal::class]);
        }

        $bookingIds = $bookingQuery->pluck('id');

        foreach ($listingIdsByType as $listingType => $listingIds) {
            if ($listingIds->isEmpty()) {
                continue;
            }

            PropertyPhoto::where('photoable_type', $listingType)
                ->whereIn('photoable_id', $listingIds)
                ->delete();
            PropertyAmenity::where('amenityable_type', $listingType)
                ->whereIn('amenityable_id', $listingIds)
                ->delete();
            DB::table('favourites')
                ->where('favouritable_type', $listingType)
                ->whereIn('favouritable_id', $listingIds)
                ->delete();
            DB::table('ratings')
                ->where('rateable_type', $listingType)
                ->whereIn('rateable_id', $listingIds)
                ->delete();
        }

        DB::table('ratings')->whereIn('booking_id', $bookingIds)->delete();
        Booking::whereIn('id', $bookingIds)->delete();
        Sale::whereIn('id', $listingIdsByType[Sale::class])->delete();
        RentPersonal::whereIn('id', $listingIdsByType[RentPersonal::class])->delete();
        RentBusiness::whereIn('id', $listingIdsByType[RentBusiness::class])->delete();

        // --- 3. Helpers ---
        $attachPhoto = function ($model, int $photoIndex) {
            $assetStart = [
                Sale::class => 59,
                RentPersonal::class => 34,
                RentBusiness::class => 15,
            ];
            $assetNumber = $assetStart[get_class($model)] + $photoIndex;
            $filename = class_basename($model).'-'.$assetNumber.'.jpg';

            PropertyPhoto::create([
                'photoable_type' => get_class($model),
                'photoable_id' => $model->id,
                'path' => 'photos/demo/'.$filename,
                'original_name' => $filename,
                'is_primary' => true,
                'order' => 0,
            ]);
        };

        $attachAmenities = function ($model, array $slugs) {
            $rows = [];
            foreach ($slugs as $s) {
                $rows[] = [
                    'amenityable_type' => get_class($model),
                    'amenityable_id' => $model->id,
                    'slug' => $s,
                    'is_available' => 1,
                    'created_at' => now(),
                    'updated_at' => now(),
                ];
            }
            PropertyAmenity::insert($rows);
        };

        // --- 4. Data: 6 listings per user, mixed ---
        // Each entry: [owner_index, model, data_array, amenities[]]
        // owner_index: 0 = user1, 1 = user2, 2 = user3
        $userIdxMap = [$u1->id, $u2->id, $u3->id];

        // ---- SALES (2 per user = 6 total) ----
        $salesData = [
            [0, 'apartment', 'Sunny 2BR — Abdoun', 'Abdoun, Amman', 'Abdoun Boulevard, Amman', 31.9500, 35.8800, 245000, 135, 2, 1.5, 1, 1],
            [1, 'apartment', 'Modern 3BR — Sweifieh', 'Sweifieh, Amman', 'Wakalat Street, Sweifieh', 31.9560, 35.8580, 380000, 190, 3, 2.0, 1, 1],
            [2, 'land', 'Land Plot — Madaba', 'Madaba, Madaba', 'King Talal Street, Madaba', 31.7160, 35.7940, 210000, 1700, 0, 0, 0, 0],
            [0, 'building', 'Residential Building — Zarqa', 'Zarqa, Zarqa', 'King Hussein Street, Zarqa', 32.0720, 36.0880, 720000, 700, 12, 6.0, 3, 6],
            [1, 'land', 'Land — Ajloun Forest', 'Ajloun, Ajloun', 'Ajloun Forest Road, Ajloun', 32.3320, 35.7520, 165000, 1600, 0, 0, 0, 0],
            [2, 'apartment', 'Family 3BR — Irbid', 'Irbid, Irbid', 'University Street, Irbid', 32.5550, 35.8500, 195000, 165, 3, 2.0, 1, 1],
        ];

        foreach ($salesData as $i => $row) {
            [$ownerIdx, $type, $name, $loc, $addr, $lat, $lng, $price, $area, $beds, $baths, $floors, $apts] = $row;
            $s = Sale::create([
                'user_id' => $userIdxMap[$ownerIdx],
                'type' => $type, 'name' => $name,
                'location' => $loc, 'address' => $addr,
                'latitude' => $lat, 'longitude' => $lng,
                'price' => $price, 'area' => $area,
                'bedrooms' => $beds, 'bathrooms' => $baths,
                'floors' => $floors, 'apartments' => $apts,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            $attachPhoto($s, $i);
        }

        // ---- RENT PERSONALS (2 per user = 6 total) ----
        $rentPersonalData = [
            [0, 'long_term', 'apartment', '1BR — Shmeisani', 'Shmeisani, Amman', 'Shmeisani Main St, Amman', 31.9720, 35.8980, 700, 75, 1, 1.0, 1, ['wifi', 'ac', 'furnished']],
            [1, 'long_term', 'apartment', '2BR — Dabouq', 'Dabouq, Amman', 'Dabouq Circle, Amman', 31.9820, 35.8280, 1200, 140, 2, 2.0, 2, ['wifi', 'parking', 'semi-furnished']],
            [2, 'short_term', 'studio', 'Studio — Aqaba Beach', 'Aqaba, Aqaba', 'South Beach Road, Aqaba', 29.5050, 35.0010, 180, 50, 1, 1.0, 1, ['wifi', 'ac', 'furnished']],
            [0, 'long_term', 'apartment', '3BR — Salt', 'Salt, Balqa', 'Downtown Salt, Balqa', 32.0390, 35.7280, 620, 165, 3, 2.0, 3, ['wifi', 'parking', 'ac']],
            [1, 'long_term', 'apartment', '1BR — Irbid Center', 'Irbid, Irbid', 'Irbid City Center', 32.5600, 35.8450, 320, 65, 1, 1.0, 1, ['wifi', 'ac', 'furnished']],
            [2, 'long_term', 'apartment', '2BR — Zarqa New', 'Zarqa, Zarqa', 'New Zarqa District, Zarqa', 32.0800, 36.0950, 510, 130, 2, 1.5, 2, ['wifi', 'ac', 'semi-furnished']],
        ];

        foreach ($rentPersonalData as $i => $row) {
            [$ownerIdx, $dur, $type, $name, $loc, $addr, $lat, $lng, $price, $area, $beds, $baths, $mates, $amen] = $row;
            $rp = RentPersonal::create([
                'user_id' => $userIdxMap[$ownerIdx],
                'rental_duration' => $dur, 'type' => $type, 'name' => $name,
                'location' => $loc, 'address' => $addr,
                'latitude' => $lat, 'longitude' => $lng,
                'price' => $price, 'area' => $area,
                'bedrooms' => $beds, 'bathrooms' => $baths, 'roommates' => $mates,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            $attachPhoto($rp, $i);
            $attachAmenities($rp, $amen);
        }

        // ---- RENT BUSINESSES (2 per user = 6 total) ----
        $rentBusinessData = [
            [0, 'long_term', 'office', 'Office Suite — Abdali', 'Abdali, Amman', 'Abdali Boulevard, Amman', 31.9660, 35.9080, 2100, 100, 0, 1.0, 0, ['wifi', 'ac', 'parking']],
            [1, 'long_term', 'shop', 'Retail Shop — Mar Mikhael', 'Jabal Amman, Amman', 'Rainbow Street, Amman', 31.9520, 35.9230, 1900, 85, 0, 1.0, 0, ['wifi', 'ac']],
            [2, 'long_term', 'warehouse', 'Warehouse — Irbid Industrial', 'Irbid, Irbid', 'Irbid Industrial City', 32.5700, 35.8700, 2300, 520, 0, 1.0, 0, ['parking']],
            [0, 'long_term', 'showroom', 'Showroom — Sweifieh', 'Sweifieh, Amman', 'Al-Madina Al-Munawara St, Amman', 31.9540, 35.8560, 3600, 200, 0, 1.5, 0, ['wifi', 'ac', 'parking']],
            [1, 'long_term', 'office', 'Office — Aqaba Downtown', 'Aqaba, Aqaba', 'Aqaba Downtown', 29.5320, 35.0060, 1400, 80, 0, 1.0, 0, ['wifi', 'ac']],
            [2, 'long_term', 'shop', 'Shop — Salt Old Town', 'Salt, Balqa', 'Downtown Salt, Balqa', 32.0390, 35.7280, 1150, 70, 0, 1.0, 0, ['wifi', 'ac']],
        ];

        foreach ($rentBusinessData as $i => $row) {
            [$ownerIdx, $dur, $type, $name, $loc, $addr, $lat, $lng, $price, $area, $beds, $baths, $mates, $amen] = $row;
            $rb = RentBusiness::create([
                'user_id' => $userIdxMap[$ownerIdx],
                'rental_duration' => $dur, 'type' => $type, 'name' => $name,
                'location' => $loc, 'address' => $addr,
                'latitude' => $lat, 'longitude' => $lng,
                'price' => $price, 'area' => $area,
                'bedrooms' => $beds, 'bathrooms' => $baths, 'roommates' => $mates,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            $attachPhoto($rb, $i);
            $attachAmenities($rb, $amen);
        }

        // --- 5. Ensure listing owners are on the host role (parity with migration) ---
        $this->promoteListingOwnersToHost();

        // --- 6. Summary ---
        $this->command->info('===== EXTRA USERS SEED COMPLETE =====');
        $this->command->info('user@awa.com   listings: '.(Sale::where('user_id', $u1->id)->count() + RentPersonal::where('user_id', $u1->id)->count() + RentBusiness::where('user_id', $u1->id)->count()));
        $this->command->info('user2@awa.com  listings: '.(Sale::where('user_id', $u2->id)->count() + RentPersonal::where('user_id', $u2->id)->count() + RentBusiness::where('user_id', $u2->id)->count()));
        $this->command->info('user3@awa.com  listings: '.(Sale::where('user_id', $u3->id)->count() + RentPersonal::where('user_id', $u3->id)->count() + RentBusiness::where('user_id', $u3->id)->count()));
        $this->command->info('Total new listings: '.(Sale::whereIn('user_id', $userIds)->count() + RentPersonal::whereIn('user_id', $userIds)->count() + RentBusiness::whereIn('user_id', $userIds)->count()));
        $this->command->info('======================================');
    }
}
