<?php

namespace Database\Seeders;

use App\Models\HostVerification;
use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Sale;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Fills the surfaces the listing/booking seeders leave empty, so a fresh seed
 * looks like a site that has been in use:
 *
 * - host_verifications in every state (approved / pending / rejected) so the
 *   admin review page and the "become a host" status branch are exercised.
 * - favourites across all three listing types so the favourites page is not empty.
 *
 * Prices/data are intentionally minimal — the point is coverage, not volume.
 * Idempotent: wipes its own rows (scoped to the demo users) before re-inserting.
 *
 * Usage: php artisan db:seed --class=DemoExperienceSeeder
 */
class DemoExperienceSeeder extends Seeder
{
    public function run(): void
    {
        $admin = User::where('email', 'admin@awa.com')->first();
        $hosts = User::whereIn('email', ['host1@demo.test', 'host2@demo.test', 'host3@demo.test'])->get();
        $renter1 = User::where('email', 'renter1@demo.test')->first();
        $renter2 = User::where('email', 'renter2@demo.test')->first();
        $regular = User::where('email', 'user@awa.com')->first();

        $demoUserIds = collect([
            $hosts->pluck('id'),
            $renter1?->id,
            $renter2?->id,
            $regular?->id,
        ])->flatten()->filter()->all();

        // --- 1. Host verifications (one state per user, wiped first) ---
        DB::table('host_verifications')->whereIn('user_id', $demoUserIds)->delete();

        $now = now();

        // Active demo hosts are already verified hosts — give them an approved record.
        foreach ($hosts->values() as $i => $host) {
            HostVerification::create([
                'user_id' => $host->id,
                'national_id' => sprintf('98010000%02d', $i + 1),
                'address' => 'Amman, Jordan',
                'statement' => 'I own and rent out properties on Ard W Aqar and would like to be a verified host.',
                'status' => HostVerification::STATUS_APPROVED,
                'reviewed_by' => $admin?->id,
                'reviewed_at' => $now,
            ]);
        }

        // A pending application so the admin page has something to approve/reject.
        if ($regular) {
            HostVerification::create([
                'user_id' => $regular->id,
                'national_id' => '978200001234',
                'address' => 'Irbid, Jordan',
                'statement' => 'I would like to list my family apartment for rent.',
                'status' => HostVerification::STATUS_PENDING,
            ]);
        }

        // A rejected application so the user-side "rejected" branch is visible.
        if ($renter2) {
            HostVerification::create([
                'user_id' => $renter2->id,
                'national_id' => '978200005678',
                'address' => 'Zarqa, Jordan',
                'statement' => 'Applying to become a host on Ard W Aqar.',
                'status' => HostVerification::STATUS_REJECTED,
                'rejection_reason' => 'The submitted national ID did not match the account details. Please resubmit.',
                'reviewed_by' => $admin?->id,
                'reviewed_at' => $now,
            ]);
        }

        // --- 2. Favourites (wiped first for these users) ---
        DB::table('favourites')->whereIn('user_id', $demoUserIds)->delete();

        $favourite = function (User $user, string $type, int $listingId) {
            DB::table('favourites')->insert([
                'user_id' => $user->id,
                'favouritable_type' => $type,
                'favouritable_id' => $listingId,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        };

        $rentalIds = RentPersonal::orderBy('id')->pluck('id');
        $saleIds = Sale::orderBy('id')->pluck('id');
        $businessIds = RentBusiness::orderBy('id')->pluck('id');

        if ($renter1) {
            foreach ($rentalIds->take(3) as $id) {
                $favourite($renter1, RentPersonal::class, $id);
            }
        }

        if ($renter2) {
            foreach ($rentalIds->slice(3, 2) as $id) {
                $favourite($renter2, RentPersonal::class, $id);
            }
            if ($saleIds->isNotEmpty()) {
                $favourite($renter2, Sale::class, $saleIds->first());
            }
            if ($businessIds->isNotEmpty()) {
                $favourite($renter2, RentBusiness::class, $businessIds->first());
            }
        }

        if ($regular) {
            foreach ($saleIds->take(2) as $id) {
                $favourite($regular, Sale::class, $id);
            }
            if ($rentalIds->isNotEmpty()) {
                $favourite($regular, RentPersonal::class, $rentalIds->last());
            }
        }

        // --- 3. Summary ---
        $this->command->info('===== DEMO EXPERIENCE SEED COMPLETE =====');
        $this->command->info('Host verifications: ' . DB::table('host_verifications')->count());
        $this->command->info('  pending:  ' . HostVerification::where('status', HostVerification::STATUS_PENDING)->count());
        $this->command->info('  approved: ' . HostVerification::where('status', HostVerification::STATUS_APPROVED)->count());
        $this->command->info('  rejected: ' . HostVerification::where('status', HostVerification::STATUS_REJECTED)->count());
        $this->command->info('Favourites: ' . DB::table('favourites')->count());
        $this->command->info('=========================================');
    }
}
