<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Sale;
use App\Support\ListingNormalizer;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class AllMyPropertiesController extends Controller
{
    /**
     * Get all properties (sales + personal rentals + business rentals)
     * owned by the authenticated user, paginated and sorted by newest first.
     *
     * GET /all-my-properties?page=1&per_page=10
     */
    public function index(Request $request): JsonResponse
    {
        $userId = $request->user()->id;

        // Fetch all three types for this user (with photos eager-loaded)
        $sales = Sale::with(['photos', 'primaryPhoto', 'user'])->where('user_id', $userId)->get();
        $personalRentals = RentPersonal::with(['photos', 'primaryPhoto', 'amenities', 'user'])->where('user_id', $userId)->get();
        $businessRentals = RentBusiness::with(['photos', 'primaryPhoto', 'amenities', 'user'])->where('user_id', $userId)->get();

        // Normalize each item into a common shape, then sort newest first.
        $sorted = collect()
            ->concat($sales->map(fn ($listing) => ListingNormalizer::normalize($listing, 'sale')))
            ->concat($personalRentals->map(fn ($listing) => ListingNormalizer::normalize($listing, 'rent-personal')))
            ->concat($businessRentals->map(fn ($listing) => ListingNormalizer::normalize($listing, 'rent-business')))
            ->sortByDesc('created_at')
            ->values();

        // Manual pagination
        $perPage = (int) $request->input('per_page', 10);
        $perPage = max(1, min($perPage, 50)); // clamp 1–50 (DoS guard)
        $page = max(1, (int) $request->input('page', 1));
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
