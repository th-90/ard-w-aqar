<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\FiltersListings;
use App\Http\Controllers\Concerns\SavesAmenities;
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
    use FiltersListings;
    use SavesAmenities;

    /**
     * Display all business rentals (public).
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $query = RentBusiness::query()->with(['user', 'photos', 'primaryPhoto', 'amenities']);

        $this->applyListingFilters($query, $request, 'rental_duration');

        // Limit (for homepage) — clamped (1-100)
        if ($request->has('limit') && !$request->has('page')) {
            return RentBusinessResource::collection($this->limitedListings($query, $request));
        }

        // Pagination — clamped (1-50)
        return RentBusinessResource::collection($this->paginateListings($query, $request, 12));
    }

    /**
     * Get authenticated user's business rentals.
     */
    public function myRentals(Request $request): AnonymousResourceCollection
    {
        $query = RentBusiness::with(['user', 'photos', 'primaryPhoto', 'amenities'])->where('user_id', $request->user()->id);

        $this->applyListingFilters($query, $request, 'rental_duration');

        return RentBusinessResource::collection($this->paginateListings($query, $request, 10));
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
     * Delete business rental.
     */
    public function destroy(RentBusiness $rentBusiness, Request $request): JsonResponse|Response
    {
        Gate::authorize('delete', $rentBusiness);

        $rentBusiness->delete();
        return response()->noContent();
    }
}
