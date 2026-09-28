<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Sale;
use App\Models\User;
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
                'contact_info' => $this->canViewContact($request, $user)
                    ? [
                        'email' => $user->email,
                        'phone_number' => $user->phone_number,
                    ]
                    : null,
            ],
        ]);
    }

    private function canViewContact(Request $request, User $user): bool
    {
        $viewer = $request->user();

        if (! $viewer) {
            return false;
        }

        if ((int) $viewer->getAuthIdentifier() === (int) $user->getAuthIdentifier()) {
            return true;
        }

        return in_array($viewer->role->slug ?? null, ['admin', 'support', 'super_admin'], true);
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

        // Normalize each into a common shape (same as AllMyPropertiesController)
        $normalized = collect();

        foreach ($sales as $sale) {
            $normalized->push([
                'id' => $sale->id,
                'user_id' => $sale->user_id,
                '_type' => 'sale',
                'listing_type' => 'sale',
                'rental_type' => null,
                'rental_duration' => null,
                'type' => $sale->type,
                'name' => $sale->name,
                'location' => $sale->location,
                'address' => $sale->address,
                'latitude' => $sale->latitude,
                'longitude' => $sale->longitude,
                'price' => $sale->price,
                'area' => $sale->area,
                'bedrooms' => $sale->bedrooms,
                'bathrooms' => $sale->bathrooms,
                'floors' => $sale->floors,
                'apartments' => $sale->apartments,
                'roommates' => null,
                'amenities' => null,
                'video_url' => $sale->video_url,
                'tour_url' => $sale->tour_url,
                'photos' => $sale->photos->map(fn ($p) => [
                    'id' => $p->id,
                    'url' => $p->url,
                    'is_primary' => $p->is_primary,
                    'order' => $p->order,
                ]),
                'primary_photo_url' => $sale->primaryPhoto?->url,
                'host' => $sale->user ? [
                    'id' => $sale->user->id,
                    'first_name' => $sale->user->first_name,
                    'last_name' => $sale->user->last_name,
                    'profile_picture_url' => $sale->user->profile_picture
                        ? '/storage/'.$sale->user->profile_picture
                        : null,
                ] : null,
                'created_at' => $sale->created_at,
                'updated_at' => $sale->updated_at,
            ]);
        }

        foreach ($personalRentals as $rental) {
            $amenitiesKeyed = [];
            if ($rental->amenities) {
                foreach ($rental->amenities as $amenity) {
                    $amenitiesKeyed[$amenity->slug] = $amenity->is_available;
                }
            }

            $normalized->push([
                'id' => $rental->id,
                'user_id' => $rental->user_id,
                '_type' => 'rent-personal',
                'listing_type' => 'rent',
                'rental_type' => 'personal',
                'rental_duration' => $rental->rental_duration,
                'type' => $rental->type,
                'name' => $rental->name,
                'location' => $rental->location,
                'address' => $rental->address,
                'latitude' => $rental->latitude,
                'longitude' => $rental->longitude,
                'price' => $rental->price,
                'area' => $rental->area,
                'bedrooms' => $rental->bedrooms,
                'bathrooms' => $rental->bathrooms,
                'floors' => null,
                'apartments' => null,
                'roommates' => $rental->roommates,
                'amenities' => $amenitiesKeyed,
                'video_url' => $rental->video_url,
                'tour_url' => $rental->tour_url,
                'photos' => $rental->photos->map(fn ($p) => [
                    'id' => $p->id,
                    'url' => $p->url,
                    'is_primary' => $p->is_primary,
                    'order' => $p->order,
                ]),
                'primary_photo_url' => $rental->primaryPhoto?->url,
                'host' => $rental->user ? [
                    'id' => $rental->user->id,
                    'first_name' => $rental->user->first_name,
                    'last_name' => $rental->user->last_name,
                    'profile_picture_url' => $rental->user->profile_picture
                        ? '/storage/'.$rental->user->profile_picture
                        : null,
                ] : null,
                'avg_listing_rating' => $rental->avg_listing_rating !== null
                    ? round((float) $rental->avg_listing_rating, 1)
                    : null,
                'avg_host_rating' => $rental->avg_host_rating !== null
                    ? round((float) $rental->avg_host_rating, 1)
                    : null,
                'total_ratings' => (int) ($rental->total_ratings ?? 0),
                'created_at' => $rental->created_at,
                'updated_at' => $rental->updated_at,
            ]);
        }

        foreach ($businessRentals as $rental) {
            $amenitiesKeyed = [];
            if ($rental->amenities) {
                foreach ($rental->amenities as $amenity) {
                    $amenitiesKeyed[$amenity->slug] = $amenity->is_available;
                }
            }

            $normalized->push([
                'id' => $rental->id,
                'user_id' => $rental->user_id,
                '_type' => 'rent-business',
                'listing_type' => 'rent',
                'rental_type' => 'business',
                'rental_duration' => $rental->rental_duration,
                'type' => $rental->type,
                'name' => $rental->name,
                'location' => $rental->location,
                'address' => $rental->address,
                'latitude' => $rental->latitude,
                'longitude' => $rental->longitude,
                'price' => $rental->price,
                'area' => $rental->area,
                'bedrooms' => $rental->bedrooms,
                'bathrooms' => $rental->bathrooms,
                'floors' => null,
                'apartments' => null,
                'roommates' => $rental->roommates,
                'amenities' => $amenitiesKeyed,
                'video_url' => $rental->video_url,
                'tour_url' => $rental->tour_url,
                'photos' => $rental->photos->map(fn ($p) => [
                    'id' => $p->id,
                    'url' => $p->url,
                    'is_primary' => $p->is_primary,
                    'order' => $p->order,
                ]),
                'primary_photo_url' => $rental->primaryPhoto?->url,
                'host' => $rental->user ? [
                    'id' => $rental->user->id,
                    'first_name' => $rental->user->first_name,
                    'last_name' => $rental->user->last_name,
                    'profile_picture_url' => $rental->user->profile_picture
                        ? '/storage/'.$rental->user->profile_picture
                        : null,
                ] : null,
                'created_at' => $rental->created_at,
                'updated_at' => $rental->updated_at,
            ]);
        }

        // Sort by created_at descending
        $sorted = $normalized->sortByDesc('created_at')->values();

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
