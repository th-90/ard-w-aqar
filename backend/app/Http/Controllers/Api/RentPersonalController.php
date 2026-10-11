<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\FiltersListings;
use App\Http\Controllers\Concerns\SavesAmenities;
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
    use FiltersListings;
    use SavesAmenities;

    /**
     * Display all personal rentals (public).
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $query = RentPersonal::query()
            ->with(['user', 'photos', 'primaryPhoto', 'amenities'])
            ->withRatingAggregates();

        $this->applyListingFilters($query, $request, 'rental_duration');

        // Limit (for homepage) — clamped (1-100)
        if ($request->has('limit') && !$request->has('page')) {
            return RentPersonalResource::collection($this->limitedListings($query, $request));
        }

        // Pagination — clamped (1-50)
        return RentPersonalResource::collection($this->paginateListings($query, $request, 12));
    }

    /**
     * Get authenticated user's personal rentals.
     */
    public function myRentals(Request $request): AnonymousResourceCollection
    {
        $query = RentPersonal::with(['user', 'photos', 'primaryPhoto', 'amenities'])
            ->withRatingAggregates()
            ->where('user_id', $request->user()->id);

        $this->applyListingFilters($query, $request, 'rental_duration');

        return RentPersonalResource::collection($this->paginateListings($query, $request, 10));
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
     * Delete personal rental.
     */
    public function destroy(RentPersonal $rentPersonal, Request $request): JsonResponse|Response
    {
        Gate::authorize('delete', $rentPersonal);

        $rentPersonal->delete();
        return response()->noContent();
    }
}
