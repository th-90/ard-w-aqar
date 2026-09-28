<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\RentPersonal;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class RatingsSeeder extends Seeder
{
    /**
     * Seed 2 ratings per RentPersonal (26 listings → 52 bookings + 52 ratings).
     *
     * - Uses existing demo renters only: renter1@demo.test, renter2@demo.test
     * - Preserves the 3 Phase C bookings from DemoSeeder (MOCK-DEMO-001/002/003)
     * - Idempotent: wipes prior MOCK-RATING-* bookings + their ratings before re-seeding
     *
     * Usage: php artisan db:seed --class=RatingsSeeder
     */
    public function run(): void
    {
        // --- 1. Resolve renters (existing only) ---
        $renter1 = User::where('email', 'renter1@demo.test')->firstOrFail();
        $renter2 = User::where('email', 'renter2@demo.test')->firstOrFail();
        $renters = [$renter1, $renter2];

        // --- 2. Wipe prior rating-seed bookings + their ratings (safe re-run) ---
        $priorBookingIds = Booking::where('payment_reference', 'like', 'MOCK-RATING-%')->pluck('id');
        if ($priorBookingIds->isNotEmpty()) {
            DB::table('ratings')->whereIn('booking_id', $priorBookingIds)->delete();
            Booking::whereIn('id', $priorBookingIds)->delete();
        }

        // --- 3. Load all RentPersonals ---
        $listings = RentPersonal::with('user')->get();

        if ($listings->isEmpty()) {
            $this->command->warn('No RentPersonals found. Run DemoSeeder + ExtraUsersSeeder first.');
            return;
        }

        // --- 4. Rating pool: realistic spread (70% 5, 20% 4, 10% 3) ---
        // We assign each rating a (listing_rating, host_rating, review) triple.
        // Deterministic pattern per listing so re-runs produce the same data.
        $ratingPool = [
            [5, 5, 'Excellent stay — clean, central, and the host was very responsive.'],
            [5, 5, 'Perfect location, exactly as described. Would book again.'],
            [5, 4, 'Great apartment, small issue with hot water but host fixed it fast.'],
            [4, 5, 'Good value for the price. Host was friendly and helpful.'],
            [5, 5, 'Spotless, quiet, and walking distance to everything we needed.'],
            [4, 4, 'Nice place overall. Parking was a bit tight but manageable.'],
            [5, 5, 'Beautiful view and very comfortable. Highly recommend.'],
            [3, 4, 'Decent apartment. A bit noisy at night, but host was responsive.'],
            [5, 5, 'Wonderful stay — the amenities were exactly as listed.'],
            [4, 5, 'Comfortable and well-located. Would stay here again.'],
        ];

        $reviewIndex = 0;
        $bookingCounter = 0;
        $ratingCounter = 0;

        // --- 5. Create 2 bookings + 2 ratings per listing ---
        foreach ($listings as $i => $listing) {
            foreach ($renters as $renterIdx => $renter) {
                // Unique payment_reference so idempotency is reliable
                $ref = sprintf('MOCK-RATING-%03d-%d-%d', $i + 1, $listing->id, $renter->id);

                // Dates: stagger so they're all in the past (completed)
                $daysAgo = 40 + ($i * 3) + ($renterIdx * 7);
                $checkIn  = now()->subDays($daysAgo)->toDateString();
                $checkOut = now()->subDays($daysAgo - 5)->toDateString();
                $nights   = 5;

                $nightlyRate = round(((float) $listing->price) / 30, 2);
                if ($nightlyRate <= 0) { $nightlyRate = 50.00; }

                $subtotal   = round($nightlyRate * $nights, 2);
                $commission = round($subtotal * 0.10, 2);
                $payout     = round($subtotal - $commission, 2);

                $booking = Booking::create([
                    'rent_personal_id' => $listing->id,
                    'renter_id'        => $renter->id,
                    'host_id'          => $listing->user_id,
                    'check_in'         => $checkIn,
                    'check_out'        => $checkOut,
                    'nights'           => $nights,
                    'nightly_rate'     => $nightlyRate,
                    'subtotal'         => $subtotal,
                    'commission'       => $commission,
                    'host_payout'      => $payout,
                    'total_paid'       => $subtotal,
                    'status'           => 'completed',
                    'payment_method'   => 'mock',
                    'payment_reference'=> $ref,
                    'notes'            => 'Rating seed booking',
                ]);
                $bookingCounter++;

                // Pick a rating triple from the pool, cycling through
                [$listingRating, $hostRating, $review] = $ratingPool[$reviewIndex % count($ratingPool)];
                $reviewIndex++;

                // Raw insert: Rating::$fillable deliberately excludes server-derived fields
                DB::table('ratings')->insert([
                    'booking_id'     => $booking->id,
                    'rater_id'       => $renter->id,
                    'rateable_type'  => RentPersonal::class,
                    'rateable_id'    => $listing->id,
                    'host_id'        => $listing->user_id,
                    'listing_rating' => $listingRating,
                    'host_rating'    => $hostRating,
                    'review'         => $review,
                    'created_at'     => now(),
                    'updated_at'     => now(),
                ]);
                $ratingCounter++;
            }
        }

        // --- 6. Summary ---
        $this->command->info('===== RATINGS SEED COMPLETE =====');
        $this->command->info('RentPersonals rated:  ' . $listings->count());
        $this->command->info('New bookings created: ' . $bookingCounter);
        $this->command->info('New ratings created:  ' . $ratingCounter);
        $this->command->info('Total ratings in DB:  ' . DB::table('ratings')->count());
        $this->command->info('==================================');
    }
}