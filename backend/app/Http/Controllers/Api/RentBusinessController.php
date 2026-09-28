<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreRentBusinessRequest;
use App\Http\Requests\UpdateRentBusinessRequest;
use App\Http\Resources\RentBusinessResource;
use App\Models\RentBusiness;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class RentBusinessController extends Controller
{
    /**
     * Display all business rentals (public).
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $query = RentBusiness::query()->with(['user', 'photos', 'primaryPhoto', 'amenities']);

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
            return RentBusinessResource::collection($rentals);
        }

        // Pagination — clamped (1-50)
        $perPage = min(max((int) $request->input('per_page', 12), 1), 50);
        $rentals = $query->latest('id')->paginate($perPage);

        return RentBusinessResource::collection($rentals);
    }

    /**
     * Get authenticated user's business rentals.
     */
    public function myRentals(Request $request): AnonymousResourceCollection
    {
        $query = RentBusiness::with(['user', 'photos', 'primaryPhoto', 'amenities'])->where('user_id', $request->user()->id);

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

        return RentBusinessResource::collection($rentals);
    }

    /**
     * Store a new business rental.
     */
    public function store(StoreRentBusinessRequest $request): JsonResponse
    {
        Gate::authorize('create', RentBusiness::class);

        $rental = RentBusiness::create([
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
        $this->saveAmenities($rental, $request->input('amenities', []), 'rent-business');

        return (new RentBusinessResource($rental->fresh(['photos', 'primaryPhoto', 'amenities', 'user'])))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /**
     * Display one business rental (public).
     */
    public function show(RentBusiness $rentBusiness): RentBusinessResource
    {
        $rentBusiness->load(['user', 'photos', 'primaryPhoto', 'amenities']);

        return new RentBusinessResource($rentBusiness);
    }

    /**
     * Update business rental.
     */
    public function update(UpdateRentBusinessRequest $request, RentBusiness $rentBusiness): JsonResponse|RentBusinessResource
    {
        Gate::authorize('update', $rentBusiness);

        // Update non-amenity fields
        $data = $request->validated();
        unset($data['amenities']); // amenities handled separately
        $rentBusiness->update($data);

        // Sync amenities if provided
        if ($request->has('amenities')) {
            $this->saveAmenities($rentBusiness, $request->input('amenities'), 'rent-business');
        }

        $rentBusiness->refresh();
        
        return (new RentBusinessResource($rentBusiness->fresh(['photos', 'primaryPhoto', 'amenities', 'user'])))
            ->response()
            ->setStatusCode(Response::HTTP_ACCEPTED);
    }

    /**
     * Save or update amenity records for a business rental.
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
     * Delete business rental.
     */
    public function destroy(RentBusiness $rentBusiness, Request $request): JsonResponse|Response
    {
        Gate::authorize('delete', $rentBusiness);

        $rentBusiness->delete();
        return response()->noContent();
    }
}