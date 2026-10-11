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
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;

class DemoSeeder extends Seeder
{
    use PromotesListingOwnersToHost;

    public function run(): void
    {
        // --- 1. Update-or-create demo users (idempotent, won't collide with real users) ---
        $hostRoleId = DB::table('roles')->where('slug', 'host')->value('id');
        $userRoleId = DB::table('roles')->where('slug', 'user')->value('id');

        $h1 = User::updateOrCreate(['email' => 'host1@demo.test'], [
            'first_name' => 'Karim', 'last_name' => 'Haddad',
            'phone_number' => '+962791110001', 'country' => 'Jordan',
            'role_id' => $hostRoleId,          // demo hosts are hosts
            'password' => Hash::make('Password123!'),
        ]);
        $h2 = User::updateOrCreate(['email' => 'host2@demo.test'], [
            'first_name' => 'Layla', 'last_name' => 'Nasser',
            'phone_number' => '+962791110002', 'country' => 'Jordan',
            'role_id' => $hostRoleId,
            'password' => Hash::make('Password123!'),
        ]);
        $h3 = User::updateOrCreate(['email' => 'host3@demo.test'], [
            'first_name' => 'Omar', 'last_name' => 'Khalil',
            'phone_number' => '+962791110003', 'country' => 'Jordan',
            'role_id' => $hostRoleId,
            'password' => Hash::make('Password123!'),
        ]);
        $renter1 = User::updateOrCreate(['email' => 'renter1@demo.test'], [
            'first_name' => 'Sara', 'last_name' => 'Mansour',
            'phone_number' => '+962791110004', 'country' => 'Jordan',
            'role_id' => $userRoleId,          // demo "renters" are regular users
            'password' => Hash::make('Password123!'),
        ]);
        $renter2 = User::updateOrCreate(['email' => 'renter2@demo.test'], [
            'first_name' => 'Jad', 'last_name' => 'Rizk',
            'phone_number' => '+962791110005', 'country' => 'Jordan',
            'role_id' => $userRoleId,
            'password' => Hash::make('Password123!'),
        ]);

        $hostIds = [$h1->id, $h2->id, $h3->id];
        $renterIds = [$renter1->id, $renter2->id];

        // --- 2. Wipe prior demo listings + dependents (safe re-run) ---
        $listingIdsByType = [
            Sale::class => Sale::whereIn('user_id', $hostIds)->pluck('id'),
            RentPersonal::class => RentPersonal::whereIn('user_id', $hostIds)->pluck('id'),
            RentBusiness::class => RentBusiness::whereIn('user_id', $hostIds)->pluck('id'),
        ];

        $bookingQuery = Booking::whereIn('host_id', $hostIds)
            ->orWhereIn('renter_id', $renterIds);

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
            $filename = class_basename($model) . '-' . $assetNumber . '.jpg';

            PropertyPhoto::create([
                'photoable_type' => get_class($model),
                'photoable_id'   => $model->id,
                'path'           => 'photos/demo/' . $filename,
                'original_name'  => $filename,
                'is_primary'     => true,
                'order'          => 0,
            ]);
        };

        $attachAmenities = function ($model, array $slugs) {
            $rows = [];
            foreach ($slugs as $s) {
                $rows[] = [
                    'amenityable_type' => get_class($model),
                    'amenityable_id'   => $model->id,
                    'slug'             => $s,
                    'is_available'     => 1,
                    'created_at'       => now(),
                    'updated_at'       => now(),
                ];
            }
            PropertyAmenity::insert($rows);
        };

        // --- 4. SALES (20) — bathrooms capped at 9.9 (DECIMAL(2,1)) ---
        $sales = [
            ['apartment','Modern 3BR — Abdoun','Abdoun, Amman','Abdoun Boulevard, Amman',31.9500,35.8800,320000,180,3,2.0,1,1],
            ['apartment','Luxury 4BR — Sweifieh','Sweifieh, Amman','Wakalat Street, Sweifieh',31.9560,35.8580,485000,240,4,3.0,1,1],
            ['apartment','Cozy 2BR — Jabal Amman','Jabal Amman, Amman','Rainbow Street, Jabal Amman',31.9520,35.9230,180000,105,2,1.5,1,1],
            ['apartment','Family 3BR — Dabouq','Dabouq, Amman','Dabouq Circle, Amman',31.9820,35.8280,395000,200,3,2.0,1,1],
            ['apartment','Penthouse — Abdali','Abdali, Amman','Abdali Boulevard, Amman',31.9660,35.9080,680000,280,4,3.5,1,1],
            ['apartment','Studio — Shmeisani','Shmeisani, Amman','Shmeisani Main Street, Amman',31.9720,35.8980,105000,55,1,1.0,1,1],
            ['apartment',"3BR — Tla' Al Ali","Tla' Al Ali, Amman","Tla' Al Ali Main Road, Amman",31.9980,35.8280,215000,160,3,2.0,1,1],
            ['apartment','2BR — Deir Ghbar','Deir Ghbar, Amman','Deir Ghbar Main Street, Amman',31.9600,35.8480,230000,140,2,1.5,1,1],
            ['building','Residential Building — Zarqa','Zarqa, Zarqa','King Hussein Street, Zarqa',32.0720,36.0880,950000,850,16,8.0,4,8],
            ['building','Mixed-Use — Irbid','Irbid, Irbid','University Street, Irbid',32.5550,35.8500,780000,720,12,6.0,3,6],
            ['building','Apartment Building — Sweifieh','Sweifieh, Amman','Al-Madina Al-Munawara St, Amman',31.9540,35.8560,1450000,1100,20,9.9,5,10],
            ['building','Residential — Aqaba','Aqaba, Aqaba','Al-Nahda Street, Aqaba',29.5320,35.0060,620000,600,12,6.0,3,6],
            ['building','Commercial Building — Abdali','Abdali, Amman','Abdali Boulevard, Amman',31.9680,35.9100,2800000,1600,0,8.0,8,0],
            ['building','Residential — Madaba','Madaba, Madaba','King Talal Street, Madaba',31.7160,35.7940,480000,500,10,5.0,2,5],
            ['land','Land Plot — Abdoun','Abdoun, Amman','Abdoun South, Amman',31.9460,35.8780,720000,1500,0,0,0,0],
            ['land','Land — Dead Sea Road','Dead Sea Road, Balqa','Dead Sea Highway, Balqa',31.7500,35.6500,380000,3000,0,0,0,0],
            ['land','Land — Irbid Suburb','Irbid, Irbid','Irbid Northern Suburb',32.5700,35.8700,240000,2000,0,0,0,0],
            ['land','Land — Ajloun','Ajloun, Ajloun','Ajloun Forest Road, Ajloun',32.3320,35.7520,180000,1800,0,0,0,0],
            ['land','Land — Aqaba Coastal','Aqaba, Aqaba','South Beach Road, Aqaba',29.5050,35.0010,560000,2500,0,0,0,0],
            ['land',"Land — Wadi Musa","Wadi Musa, Ma'an","Tourism Street, Wadi Musa",30.3220,35.4820,220000,2200,0,0,0,0],
        ];

        foreach ($sales as $i => $s) {
            [$type,$name,$loc,$addr,$lat,$lng,$price,$area,$beds,$baths,$floors,$apts] = $s;
            $sale = Sale::create([
                'user_id' => $hostIds[$i % 3],
                'type' => $type, 'name' => $name,
                'location' => $loc, 'address' => $addr,
                'latitude' => $lat, 'longitude' => $lng,
                'price' => $price, 'area' => $area,
                'bedrooms' => $beds, 'bathrooms' => $baths,
                'floors' => $floors, 'apartments' => $apts,
            ]);
            $attachPhoto($sale, $i);
        }

        // --- 5. RENT PERSONALS (20) ---
        $rentPersonals = [
            ['long_term','apartment','1BR — Abdoun','Abdoun, Amman','Abdoun Boulevard, Amman',31.9500,35.8800,650,70,1,1.0,1,['wifi','ac','furnished']],
            ['long_term','apartment','2BR — Sweifieh','Sweifieh, Amman','Wakalat Street, Sweifieh',31.9560,35.8580,900,120,2,2.0,2,['wifi','parking','semi-furnished']],
            ['long_term','apartment','3BR — Dabouq','Dabouq, Amman','Dabouq Circle, Amman',31.9820,35.8280,1500,180,3,2.0,3,['wifi','parking','ac','furnished']],
            ['long_term','studio','Studio — Jabal Amman','Jabal Amman, Amman','Rainbow Street, Amman',31.9520,35.9230,450,45,1,1.0,1,['wifi','ac','furnished']],
            ['short_term','apartment','1BR — Shmeisani','Shmeisani, Amman','Shmeisani Main St, Amman',31.9720,35.8980,350,75,1,1.0,1,['wifi','ac','furnished']],
            ['long_term','apartment','2BR — Deir Ghbar','Deir Ghbar, Amman','Deir Ghbar Main St, Amman',31.9600,35.8480,1100,135,2,2.0,2,['wifi','parking','semi-furnished']],
            ['long_term','apartment',"4BR — Tla' Al Ali","Tla' Al Ali, Amman","Tla' Al Ali Main Rd, Amman",31.9980,35.8280,1800,220,4,3.0,4,['wifi','parking','ac','furnished']],
            ['short_term','apartment','1BR Short-Stay — Abdali','Abdali, Amman','Abdali Boulevard, Amman',31.9660,35.9080,120,60,1,1.0,1,['wifi','ac','furnished']],
            ['long_term','apartment','2BR — Zarqa','Zarqa, Zarqa','King Hussein St, Zarqa',32.0720,36.0880,500,110,2,1.5,2,['wifi','ac','semi-furnished']],
            ['long_term','apartment','3BR — Irbid','Irbid, Irbid','University Street, Irbid',32.5550,35.8500,600,150,3,2.0,3,['wifi','parking','ac']],
            ['long_term','studio','Studio — Irbid Center','Irbid, Irbid','Irbid City Center',32.5600,35.8450,300,40,1,1.0,1,['wifi','furnished']],
            ['short_term','apartment','2BR — Aqaba','Aqaba, Aqaba','Al-Nahda Street, Aqaba',29.5320,35.0060,500,120,2,2.0,2,['wifi','ac','furnished']],
            ['short_term','apartment','1BR — Aqaba Beach','Aqaba, Aqaba','South Beach Road, Aqaba',29.5050,35.0010,150,70,1,1.0,1,['wifi','ac','furnished']],
            ['long_term','apartment','2BR — Madaba','Madaba, Madaba','King Talal Street, Madaba',31.7160,35.7940,450,110,2,1.5,2,['wifi','ac','semi-furnished']],
            ['long_term','apartment','3BR — Salt','Salt, Balqa','Downtown Salt, Balqa',32.0390,35.7280,550,160,3,2.0,3,['wifi','parking','ac']],
            ['long_term','apartment','2BR — Jerash','Jerash, Jerash','Jerash Main Road, Jerash',32.2810,35.8990,480,120,2,1.5,2,['wifi','ac','semi-furnished']],
            ['long_term','apartment','1BR — Karak','Karak, Karak','Karak Castle Road, Karak',31.1850,35.7050,350,70,1,1.0,1,['wifi','ac','furnished']],
            ['short_term','apartment','1BR — Wadi Musa',"Wadi Musa, Ma'an",'Tourism Street, Wadi Musa',30.3220,35.4820,90,55,1,1.0,1,['wifi','ac','furnished']],
            ['long_term','apartment','2BR — Ajloun','Ajloun, Ajloun','Ajloun Main Street, Ajloun',32.3320,35.7520,400,110,2,1.5,2,['wifi','ac','semi-furnished']],
            ['long_term','apartment','3BR — Zarqa New','Zarqa, Zarqa','New Zarqa District, Zarqa',32.0800,36.0950,580,160,3,2.0,3,['wifi','parking','semi-furnished']],
        ];

        foreach ($rentPersonals as $i => $r) {
            [$dur,$type,$name,$loc,$addr,$lat,$lng,$price,$area,$beds,$baths,$mates,$amen] = $r;
            $rp = RentPersonal::create([
                'user_id' => $hostIds[$i % 3],
                'rental_duration' => $dur, 'type' => $type, 'name' => $name,
                'location' => $loc, 'address' => $addr,
                'latitude' => $lat, 'longitude' => $lng,
                'price' => $price, 'area' => $area,
                'bedrooms' => $beds, 'bathrooms' => $baths, 'roommates' => $mates,
            ]);
            $attachPhoto($rp, $i);
            $attachAmenities($rp, $amen);
        }

        // --- 6. RENT BUSINESSES (20) ---
        $rentBusinesses = [
            ['long_term','office','Office — Abdali','Abdali, Amman','Abdali Boulevard, Amman',31.9660,35.9080,2500,120,0,1.0,0,['wifi','ac','parking']],
            ['long_term','office','Office Suite — Shmeisani','Shmeisani, Amman','Shmeisani Main St, Amman',31.9720,35.8980,1800,90,0,1.0,0,['wifi','ac','parking']],
            ['long_term','office','Co-Working — Sweifieh','Sweifieh, Amman','Wakalat Street, Sweifieh',31.9560,35.8580,1200,60,0,1.0,0,['wifi','ac']],
            ['long_term','office','Private Office — Abdoun','Abdoun, Amman','Abdoun Boulevard, Amman',31.9500,35.8800,1600,80,0,1.0,0,['wifi','ac','parking']],
            ['long_term','office','Corporate Floor — Dabouq','Dabouq, Amman','Dabouq Circle, Amman',31.9820,35.8280,4500,300,0,2.0,0,['wifi','ac','parking']],
            ['long_term','shop','Retail Shop — Jabal Amman','Jabal Amman, Amman','Rainbow Street, Amman',31.9520,35.9230,2200,90,0,1.0,0,['wifi','ac']],
            ['long_term','shop','Showroom — Sweifieh','Sweifieh, Amman','Wakalat Street, Sweifieh',31.9560,35.8580,3800,180,0,1.5,0,['wifi','ac','parking']],
            ['long_term','shop','Boutique — Abdoun','Abdoun, Amman','Abdoun Boulevard, Amman',31.9500,35.8800,2900,110,0,1.0,0,['wifi','ac']],
            ['long_term','shop','Retail — Zarqa','Zarqa, Zarqa','King Hussein Street, Zarqa',32.0720,36.0880,1400,100,0,1.0,0,['wifi','parking']],
            ['long_term','shop','Shop — Irbid','Irbid, Irbid','University Street, Irbid',32.5550,35.8500,1200,85,0,1.0,0,['wifi','ac']],
            ['long_term','shop','Shop — Aqaba','Aqaba, Aqaba','Al-Nahda Street, Aqaba',29.5320,35.0060,1600,95,0,1.0,0,['wifi','ac']],
            ['long_term','warehouse','Warehouse — Zarqa','Zarqa, Zarqa','Zarqa Industrial Zone',32.0850,36.1000,3200,600,0,1.0,0,['parking']],
            ['long_term','warehouse','Warehouse — Madaba','Madaba, Madaba','Madaba Industrial Area',31.7160,35.7940,2200,450,0,1.0,0,['parking']],
            ['long_term','warehouse','Storage — Aqaba Port','Aqaba, Aqaba','Aqaba Port Zone',29.5100,35.0000,4500,800,0,1.0,0,['parking']],
            ['long_term','warehouse','Warehouse — Irbid','Irbid, Irbid','Irbid Industrial City',32.5700,35.8700,2000,500,0,1.0,0,['parking']],
            ['long_term','showroom','Showroom — Abdali','Abdali, Amman','Abdali Boulevard, Amman',31.9660,35.9080,5200,250,0,2.0,0,['wifi','ac','parking']],
            ['long_term','showroom','Showroom — Sweifieh','Sweifieh, Amman','Al-Madina Al-Munawara St, Amman',31.9540,35.8560,4100,220,0,1.5,0,['wifi','ac','parking']],
            ['long_term','showroom','Showroom — Zarqa','Zarqa, Zarqa','Zarqa Main Road',32.0700,36.0900,2600,180,0,1.5,0,['wifi','ac','parking']],
            ['long_term','office','Office — Aqaba','Aqaba, Aqaba','Aqaba Downtown',29.5320,35.0060,1500,85,0,1.0,0,['wifi','ac']],
            ['long_term','office','Office — Irbid','Irbid, Irbid','Irbid City Center',32.5600,35.8450,1100,75,0,1.0,0,['wifi','ac','parking']],
        ];

        foreach ($rentBusinesses as $i => $b) {
            [$dur,$type,$name,$loc,$addr,$lat,$lng,$price,$area,$beds,$baths,$mates,$amen] = $b;
            $rb = RentBusiness::create([
                'user_id' => $hostIds[$i % 3],
                'rental_duration' => $dur, 'type' => $type, 'name' => $name,
                'location' => $loc, 'address' => $addr,
                'latitude' => $lat, 'longitude' => $lng,
                'price' => $price, 'area' => $area,
                'bedrooms' => $beds, 'bathrooms' => $baths, 'roommates' => $mates,
            ]);
            $attachPhoto($rb, $i);
            $attachAmenities($rb, $amen);
        }

        // --- 7. BOOKINGS (3) + RATING (1) ---
        $rpByHost = [];
        foreach (RentPersonal::all() as $rp) {
            $rpByHost[$rp->user_id] = $rpByHost[$rp->user_id] ?? $rp;
        }

        $b1 = Booking::create([
            'rent_personal_id' => $rpByHost[$h1->id]->id, 'renter_id' => $renter1->id, 'host_id' => $h1->id,
            'check_in' => now()->subDays(25)->toDateString(), 'check_out' => now()->subDays(5)->toDateString(),
            'nights' => 20, 'nightly_rate' => 32.50, 'subtotal' => 650.00,
            'commission' => 65.00, 'host_payout' => 585.00, 'total_paid' => 650.00,
            'status' => 'completed', 'payment_method' => 'mock', 'payment_reference' => 'MOCK-DEMO-001',
            'notes' => 'Completed booking — Phase C host bookings demo',
        ]);

        $b2 = Booking::create([
            'rent_personal_id' => $rpByHost[$h2->id]->id, 'renter_id' => $renter2->id, 'host_id' => $h2->id,
            'check_in' => now()->addDays(3)->toDateString(), 'check_out' => now()->addDays(10)->toDateString(),
            'nights' => 7, 'nightly_rate' => 128.57, 'subtotal' => 900.00,
            'commission' => 90.00, 'host_payout' => 810.00, 'total_paid' => 900.00,
            'status' => 'pending', 'payment_method' => 'mock', 'payment_reference' => 'MOCK-DEMO-002',
            'notes' => 'Pending — awaiting host confirmation',
        ]);

        $b3 = Booking::create([
            'rent_personal_id' => $rpByHost[$h3->id]->id, 'renter_id' => $renter1->id, 'host_id' => $h3->id,
            'check_in' => now()->addDays(2)->toDateString(), 'check_out' => now()->addDays(9)->toDateString(),
            'nights' => 7, 'nightly_rate' => 71.43, 'subtotal' => 500.00,
            'commission' => 50.00, 'host_payout' => 450.00, 'total_paid' => 500.00,
            'status' => 'confirmed', 'payment_method' => 'mock', 'payment_reference' => 'MOCK-DEMO-003',
            'notes' => 'Confirmed — future stay',
        ]);

        DB::table('ratings')->insert([
            'booking_id' => $b1->id, 'rater_id' => $renter1->id,
            'rateable_type' => RentPersonal::class, 'rateable_id' => $rpByHost[$h1->id]->id,
            'host_id' => $h1->id,
            'listing_rating' => 5, 'host_rating' => 5,
            'review' => 'Excellent stay in Amman — clean, central, and the host was very responsive.',
            'created_at' => now(), 'updated_at' => now(),
        ]);

        // --- 8. Any remaining owner accounts with base role -> host (parity with host migration) ---
        $this->promoteListingOwnersToHost();

        // --- 9. Summary ---
        $this->command->info('===== DEMO SEED COMPLETE =====');
        $this->command->info('Sales:          ' . Sale::count());
        $this->command->info('RentPersonals:  ' . RentPersonal::count());
        $this->command->info('RentBusinesses: ' . RentBusiness::count());
        $this->command->info('Bookings:       ' . Booking::count());
        $this->command->info('Ratings:        ' . DB::table('ratings')->count());
        $this->command->info('Photos:         ' . PropertyPhoto::count());
        $this->command->info('Amenities:      ' . PropertyAmenity::count());
        $this->command->info('Demo login: host1@demo.test');
    }
}