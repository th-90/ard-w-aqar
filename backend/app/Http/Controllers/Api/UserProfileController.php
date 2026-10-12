<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Sale;
use App\Models\User;
use App\Support\ListingNormalizer;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class UserProfileController extends Controller
{
    /**
     * Get the public profile of a user by ID.
     *
     * Only users who have at least one active listing have a public profile.
     * This prevents the "empty ghost profile" problem — if someone has nothing
     * to show, they don't need a public profile page.
     *
     * GET /users/{id}/profile
     */
    public function show(Request $request, $id): JsonResponse
    {
        $user = User::with('role')
            ->withCount(['sales', 'rentPersonals', 'rentBusinesses'])
            ->withAvg('ratingsReceived as avg_host_rating', 'host_rating')
            ->withCount('ratingsReceived as total_host_ratings')
            ->find($id);

        if (! $user) {
            return response()->json([
                'message' => 'User not found.',
            ], 404);
        }

        // Use the counts already loaded by withCount (no extra queries)
        $salesCount = $user->sales_count;
        $rentPersonalCount = $user->rent_personals_count;
        $rentBusinessCount = $user->rent_businesses_count;

        $totalListings = $salesCount + $rentPersonalCount + $rentBusinessCount;

        // Renter visibility: a user with completed bookings as a renter has
        // likely written or received ratings, so their profile is meaningful
        // to hosts evaluating them. Query runs only when listings == 0
        // (the common case short-circuits above).
        $completedBookingsAsRenter = 0;
        if ($totalListings === 0) {
            $completedBookingsAsRenter = $user->bookingsAsRenter()
                ->where('status', 'completed')
                ->count();
        }

        // Users with nothing to show don't have a public profile
        if ($totalListings === 0 && $completedBookingsAsRenter === 0) {
            return response()->json([
                'message' => 'This user does not have a public profile.',
            ], 404);
        }

        return response()->json([
            'data' => [
                'user' => (new UserResource($user))->withoutSensitive(),
                'stats' => [
                    'total_listings' => $totalListings,
                    'sales' => $salesCount,
                    'rent_personal' => $rentPersonalCount,
                    'rent_business' => $rentBusinessCount,
                    'avg_host_rating' => $user->avg_host_rating !== null
                        ? round((float) $user->avg_host_rating, 1)
                        : null,
                    'total_host_ratings' => (int) ($user->total_host_ratings ?? 0),
                ],
                'contact_info' => $this->contactInfoFor($request, $user),
            ],
        ]);
    }

    /**
     * Contact details a viewer may see, resolved per field. Null when none.
     *
     * Owner and privileged roles (admin/support/super_admin) always see both
     * fields. Everyone else sees a field only when the owner opted in
     * (users.show_email_publicly / show_phone_publicly). Both columns default
     * to false, so a missing flag hides the field — fail-closed.
     *
     * @return array{email: ?string, phone_number: ?string}|null
     */
    private function contactInfoFor(Request $request, User $user): ?array
    {
        $viewer = $request->user();

        $isSelf = $viewer
            && (int) $viewer->getAuthIdentifier() === (int) $user->getAuthIdentifier();
        $isPrivileged = $viewer
            && in_array($viewer->role->slug ?? null, ['admin', 'support', 'super_admin'], true);

        $showAll = $isSelf || $isPrivileged;

        $email = ($showAll || $user->show_email_publicly) ? $user->email : null;
        $phone = ($showAll || $user->show_phone_publicly) ? $user->phone_number : null;

        if ($email === null && $phone === null) {
            return null;
        }

        return [
            'email' => $email,
            'phone_number' => $phone,
        ];
    }

    /**
     * Get all listings for a user (paginated).
     *
     * GET /users/{id}/listings
     */
    public function listings(Request $request, $id): JsonResponse
    {
        $user = User::find($id);

        if (! $user) {
            return response()->json([
                'message' => 'User not found.',
            ], 404);
        }

        $perPage = (int) $request->input('per_page', 12);
        $perPage = max(1, min($perPage, 50)); // clamp 1–50 (DoS guard)
        $page = max(1, (int) $request->input('page', 1));
        $type = $request->input('type', 'all'); // 'all' | 'sale' | 'rent_personal' | 'rent_business'

        // Whitelist type — reject anything not in the known set
        if (! in_array($type, ['all', 'sale', 'rent_personal', 'rent_business'], true)) {
            $type = 'all';
        }

        $listingQuery = $this->listingKeyQuery((int) $user->id, $type)
            ->orderByDesc('created_at')
            ->orderBy('listing_order')
            ->orderByDesc('id');

        $total = (clone $listingQuery)->count();
        $listingKeys = (clone $listingQuery)
            ->forPage($page, $perPage)
            ->get();

        $idsByType = [
            'sale' => [],
            'rent_personal' => [],
            'rent_business' => [],
        ];

        foreach ($listingKeys as $listingKey) {
            $idsByType[$listingKey->listing_type][] = (int) $listingKey->id;
        }

        $sales = collect();
        $personalRentals = collect();
        $businessRentals = collect();

        if ($idsByType['sale'] !== []) {
            $sales = Sale::with([
                'photos',
                'primaryPhoto',
                'user:id,first_name,last_name,profile_picture',
            ])
                ->where('user_id', $user->id)
                ->whereIn('id', $idsByType['sale'])
                ->get();
        }

        if ($idsByType['rent_personal'] !== []) {
            $personalRentals = RentPersonal::with([
                'photos',
                'primaryPhoto',
                'amenities',
                'user:id,first_name,last_name,profile_picture',
            ])
                ->withRatingAggregates()
                ->where('user_id', $user->id)
                ->whereIn('id', $idsByType['rent_personal'])
                ->get();
        }

        if ($idsByType['rent_business'] !== []) {
            $businessRentals = RentBusiness::with([
                'photos',
                'primaryPhoto',
                'amenities',
                'user:id,first_name,last_name,profile_picture',
            ])
                ->where('user_id', $user->id)
                ->whereIn('id', $idsByType['rent_business'])
                ->get();
        }

        // Normalize each into a common shape (same as AllMyPropertiesController),
        // then sort newest first.
        $sorted = collect()
            ->concat($sales->map(fn ($listing) => ListingNormalizer::normalize($listing, 'sale')))
            ->concat($personalRentals->map(fn ($listing) => ListingNormalizer::normalize($listing, 'rent-personal', true)))
            ->concat($businessRentals->map(fn ($listing) => ListingNormalizer::normalize($listing, 'rent-business')))
            ->sortByDesc('created_at')
            ->values();

        return response()->json([
            'data' => $sorted,
            'meta' => [
                'current_page' => $page,
                'last_page' => (int) ceil($total / $perPage) ?: 1,
                'per_page' => $perPage,
                'total' => $total,
            ],
        ]);
    }

    private function listingKeyQuery(int $userId, string $type): Builder
    {
        $queries = [];

        if ($type === 'all' || $type === 'sale') {
            $queries[] = DB::table('sales')
                ->selectRaw("1 AS listing_order, 'sale' AS listing_type, id, created_at")
                ->where('user_id', $userId);
        }

        if ($type === 'all' || $type === 'rent_personal') {
            $queries[] = DB::table('rent_personals')
                ->selectRaw("2 AS listing_order, 'rent_personal' AS listing_type, id, created_at")
                ->where('user_id', $userId);
        }

        if ($type === 'all' || $type === 'rent_business') {
            $queries[] = DB::table('rent_businesses')
                ->selectRaw("3 AS listing_order, 'rent_business' AS listing_type, id, created_at")
                ->where('user_id', $userId);
        }

        $query = array_shift($queries);

        foreach ($queries as $part) {
            $query->unionAll($part);
        }

        if ($queries !== []) {
            return DB::query()->fromSub($query, 'listing_keys');
        }

        return $query;
    }
}
