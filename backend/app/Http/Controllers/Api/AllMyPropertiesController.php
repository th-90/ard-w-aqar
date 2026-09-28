<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Sale;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class AllMyPropertiesController extends Controller
{
    /**
     * Get all properties (sales + personal rentals + business rentals)
     * owned by the authenticated user, paginated and sorted by newest first.
     *
     * GET /my-all-properties?page=1&per_page=10
     */
    public function index(Request $request): JsonResponse
    {
        $userId = $request->user()->id;

        // Fetch all three types for this user (with photos eager-loaded)
        $sales = Sale::with(['photos', 'primaryPhoto', 'user'])->where('user_id', $userId)->get();
        $personalRentals = RentPersonal::with(['photos', 'primaryPhoto', 'amenities', 'user'])->where('user_id', $userId)->get();
        $businessRentals = RentBusiness::with(['photos', 'primaryPhoto', 'amenities', 'user'])->where('user_id', $userId)->get();

        // Normalize each item into a common shape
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
                'photos' => $sale->photos->map(function ($photo) {
                    return [
                        'id' => $photo->id,
                        'url' => $photo->url,
                        'is_primary' => $photo->is_primary,
                        'order' => $photo->order,
                    ];
                }),
                'primary_photo_url' => $sale->primaryPhoto?->url,
                'host' => $sale->user ? [
                    'id' => $sale->user->id,
                    'first_name' => $sale->user->first_name,
                    'last_name' => $sale->user->last_name,
                    'profile_picture_url' => $sale->user->profile_picture
                        ? '/storage/' . $sale->user->profile_picture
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
                'photos' => $rental->photos->map(function ($photo) {
                    return [
                        'id' => $photo->id,
                        'url' => $photo->url,
                        'is_primary' => $photo->is_primary,
                        'order' => $photo->order,
                    ];
                }),
                'primary_photo_url' => $rental->primaryPhoto?->url,
                'host' => $rental->user ? [
                    'id' => $rental->user->id,
                    'first_name' => $rental->user->first_name,
                    'last_name' => $rental->user->last_name,
                    'profile_picture_url' => $rental->user->profile_picture
                        ? '/storage/' . $rental->user->profile_picture
                        : null,
                ] : null,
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
                'photos' => $rental->photos->map(function ($photo) {
                    return [
                        'id' => $photo->id,
                        'url' => $photo->url,
                        'is_primary' => $photo->is_primary,
                        'order' => $photo->order,
                    ];
                }),
                'primary_photo_url' => $rental->primaryPhoto?->url,
                'host' => $rental->user ? [
                    'id' => $rental->user->id,
                    'first_name' => $rental->user->first_name,
                    'last_name' => $rental->user->last_name,
                    'profile_picture_url' => $rental->user->profile_picture
                        ? '/storage/' . $rental->user->profile_picture
                        : null,
                ] : null,
                'created_at' => $rental->created_at,
                'updated_at' => $rental->updated_at,
            ]);
        }

        // Sort all combined by created_at descending
        $sorted = $normalized->sortByDesc('created_at')->values();

        // Manual pagination
        $perPage = (int) $request->input('per_page', 10);
        $page = (int) $request->input('page', 1);
        $total = $sorted->count();
        $offset = ($page - 1) * $perPage;

        $paginated = $sorted->slice($offset, $perPage)->values();

        return response()->json([
            'data' => $paginated,
            'meta' => [
                'current_page' => $page,
                'last_page' => (int) ceil($total / $perPage) ?: 1,
                'per_page' => $perPage,
                'total' => $total,
            ],
        ]);
    }

    /**
     * Get the current user's property statistics.
     * Moved here from PropertyController for cleaner organization.
     *
     * GET /my-properties-stats
     */
    public function myPropertiesStats(Request $request): JsonResponse
    {
        $userId = $request->user()->id;

        $sale = Sale::where('user_id', $userId)->count();
        $rentPersonal = RentPersonal::where('user_id', $userId)->count();
        $rentBusiness = RentBusiness::where('user_id', $userId)->count();

        $total = $sale + $rentPersonal + $rentBusiness;

        return response()->json([
            'total' => $total,
            'sale' => $sale,
            'rentPersonal' => $rentPersonal,
            'rentBusiness' => $rentBusiness,
        ]);
    }
}