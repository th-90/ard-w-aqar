<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreRentPersonalRequest;
use App\Http\Requests\UpdateRentPersonalRequest;
use App\Http\Resources\RentPersonalResource;
use App\Models\RentPersonal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class RentPersonalController extends Controller
{
    /**
     * Display all personal rentals (public).
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $query = RentPersonal::query()
            ->with(['user', 'photos', 'primaryPhoto', 'amenities'])
            ->withRatingAggregates();

        // Filter by rental duration
        if ($request->has('rental_duration')) {
            $query->where('rental_duration', $request->rental_duration);
        }

        // Search by name or location
        if ($request->has('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('location', 'like', "%{$search}%");
            });
        }

        // Limit (for homepage) — clamped (1-100)
        if ($request->has('limit') && !$request->has('page')) {
            $limit = min(max((int) $request->limit, 1), 100);
            $rentals = $query->latest('id')->limit($limit)->get();
            return RentPersonalResource::collection($rentals);
        }

        // Pagination — clamped (1-50)
        $perPage = min(max((int) $request->input('per_page', 12), 1), 50);
        $rentals = $query->latest('id')->paginate($perPage);

        return RentPersonalResource::collection($rentals);
    }

    /**
     * Get authenticated user's personal rentals.
     */
    public function myRentals(Request $request): AnonymousResourceCollection
    {
        $query = RentPersonal::with(['user', 'photos', 'primaryPhoto', 'amenities'])
            ->withRatingAggregates()
            ->where('user_id', $request->user()->id);

        // Filter by rental duration
        if ($request->has('rental_duration')) {
            $query->where('rental_duration', $request->rental_duration);
        }

        // Search by name or location
        if ($request->has('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('location', 'like', "%{$search}%");
            });
        }

        $perPage = min(max((int) $request->input('per_page', 10), 1), 50);
        $rentals = $query->latest('id')->paginate($perPage);

        return RentPersonalResource::collection($rentals);
    }

    /**
     * Store a new personal rental.
     */
    public function store(StoreRentPersonalRequest $request): JsonResponse
    {
        Gate::authorize('create', RentPersonal::class);

        $rental = RentPersonal::create([
            'user_id' => $request->user()->id,
            'rental_duration' => $request->rental_duration,
            'type' => 'apartment',
            'name' => $request->name,
            'location' => $request->location,
            'address' => $request->address,
            'latitude' => $request->latitude,
            'longitude' => $request->longitude,
            'price' => $request->price,
            'area' => $request->area,
            'bedrooms' => $request->bedrooms,
            'bathrooms' => $request->bathrooms,
            'roommates' => $request->roommates,
            'video_url' => $request->video_url,
        ]);

        // Save amenity records
        $this->saveAmenities($rental, $request->input('amenities', []), 'rent-personal');

        return (new RentPersonalResource($rental->fresh(['photos', 'primaryPhoto', 'amenities', 'user'])))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /**
     * Display one personal rental (public).
     */
    public function show(RentPersonal $rentPersonal): RentPersonalResource
    {
        $rentPersonal->load(['user', 'photos', 'primaryPhoto', 'amenities'])->loadAvg('ratings as avg_listing_rating', 'listing_rating')
            ->loadAvg('ratings as avg_host_rating', 'host_rating')
            ->loadCount('ratings as total_ratings');

        return new RentPersonalResource($rentPersonal);
    }

    /**
     * Update personal rental.
     */
    public function update(UpdateRentPersonalRequest $request, RentPersonal $rentPersonal): JsonResponse|RentPersonalResource
    {
        Gate::authorize('update', $rentPersonal);

        // Update non-amenity fields
        $data = $request->validated();
        unset($data['amenities']); // amenities handled separately
        $rentPersonal->update($data);

        // Sync amenities if provided
        if ($request->has('amenities')) {
            $this->saveAmenities($rentPersonal, $request->input('amenities'), 'rent-personal');
        }

        $rentPersonal->refresh();

        return (new RentPersonalResource($rentPersonal->fresh(['photos', 'primaryPhoto', 'amenities', 'user'])))
            ->response()
            ->setStatusCode(Response::HTTP_ACCEPTED);
    }

    /**
     * Save or update amenity records for a rental.
     */
    private function saveAmenities($rental, array $amenityData, string $rentalType): void
    {
        $validSlugs = config("property_amenities.{$rentalType}", []);

        foreach ($validSlugs as $slug) {
            $isAvailable = isset($amenityData[$slug]) ? (bool) $amenityData[$slug] : false;
            $description = $amenityData["{$slug}_description"] ?? null;

            $rental->amenities()->updateOrCreate(
                ['slug' => $slug],
                [
                    'is_available' => $isAvailable,
                    'description' => $description,
                ]
            );
        }
    }

    /**
     * Delete personal rental.
     */
    public function destroy(RentPersonal $rentPersonal, Request $request): JsonResponse|Response
    {
        Gate::authorize('delete', $rentPersonal);

        $rentPersonal->delete();
        return response()->noContent();
    }
}