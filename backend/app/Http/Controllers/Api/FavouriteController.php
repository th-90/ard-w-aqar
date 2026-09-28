<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\RentBusinessResource;
use App\Http\Resources\RentPersonalResource;
use App\Http\Resources\SaleResource;
use App\Models\Favourite;
use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Sale;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class FavouriteController extends Controller
{
    /**
     * Map of type string → Model class + Resource class
     */
    private const TYPE_MAP = [
        'sale' => [
            'model' => Sale::class,
            'resource' => SaleResource::class,
            'label' => 'sale',
        ],
        'rent_personal' => [
            'model' => RentPersonal::class,
            'resource' => RentPersonalResource::class,
            'label' => 'personal',
        ],
        'rent_business' => [
            'model' => RentBusiness::class,
            'resource' => RentBusinessResource::class,
            'label' => 'business',
        ],
    ];

    /**
     * Get all favourite IDs grouped by type.
     */
    public function index(Request $request): JsonResponse
    {
        $favourites = $request->user()->favourites()->get();

        $grouped = [
            'sale' => [],
            'rent_personal' => [],
            'rent_business' => [],
        ];

        // Build reverse map: model class => type key
        $reverseMap = [];
        foreach (self::TYPE_MAP as $typeKey => $config) {
            $reverseMap[$config['model']] = $typeKey;
        }

        foreach ($favourites as $favourite) {
            $typeKey = $reverseMap[$favourite->favouritable_type] ?? null;

            if ($typeKey !== null) {
                $grouped[$typeKey][] = $favourite->favouritable_id;
            }
        }

        return response()->json([
            'data' => $grouped,
        ]);
    }

    /**
     * Toggle a favourite (create if not exists, delete if exists).
     *
     * Route: POST /favourites/toggle/{type}/{id}
     */
    public function toggle(Request $request, string $type, int $id): JsonResponse
    {
        if (!isset(self::TYPE_MAP[$type])) {
            return response()->json(['message' => 'Invalid type.'], 400);
        }

        $modelClass = self::TYPE_MAP[$type]['model'];
        $model = $modelClass::find($id);

        if (!$model) {
            return response()->json(['message' => 'Item not found.'], 404);
        }

        $user = $request->user();
        $existing = $user->favourites()
            ->where('favouritable_type', $modelClass)
            ->where('favouritable_id', $id)
            ->first();

        if ($existing) {
            $existing->delete();
            return response()->json(['is_favourite' => false]);
        }

        Favourite::create([
            'user_id' => $user->id,
            'favouritable_type' => $modelClass,
            'favouritable_id' => $id,
        ]);

        return response()->json(['is_favourite' => true]);
    }

    /**
     * Check if an item is favourited.
     *
     * Route: GET /favourites/check/{type}/{id}
     */
    public function check(Request $request, string $type, int $id): JsonResponse
    {
        if (!isset(self::TYPE_MAP[$type])) {
            return response()->json(['message' => 'Invalid type.'], 400);
        }

        $modelClass = self::TYPE_MAP[$type]['model'];

        $isFavourite = $request->user()->favourites()
            ->where('favouritable_type', $modelClass)
            ->where('favouritable_id', $id)
            ->exists();

        return response()->json(['is_favourite' => $isFavourite]);
    }

    /**
     * Get all favourited items (mixed types), paginated.
     */
    public function favouritedProperties(Request $request): JsonResponse
    {
        $user = $request->user();
        $favourites = $user->favourites()->get();

        if ($favourites->isEmpty()) {
            return response()->json([
                'data' => [],
                'meta' => ['current_page' => 1, 'last_page' => 1, 'per_page' => 12, 'total' => 0],
            ]);
        }

        // Build reverse map: model class => type key
        $reverseMap = [];
        foreach (self::TYPE_MAP as $typeKey => $config) {
            $reverseMap[$config['model']] = $typeKey;
        }

        // Group favourite IDs by model class
        $grouped = [];
        foreach ($favourites as $favourite) {
            $grouped[$favourite->favouritable_type][] = $favourite->favouritable_id;
        }

        // Reverse-map model class → eager-load set for each resource type.
        $eagerLoads = [
            Sale::class => ['photos', 'primaryPhoto'],
            RentPersonal::class => ['photos', 'primaryPhoto', 'amenities'],
            RentBusiness::class => ['photos', 'primaryPhoto', 'amenities'],
        ];

        $result = [];

        foreach ($grouped as $modelClass => $ids) {
            $typeKey = $reverseMap[$modelClass] ?? null;

            if ($typeKey === null) {
                continue;
            }

            $items = $modelClass::whereIn('id', $ids)
                ->with($eagerLoads[$modelClass] ?? [])
                ->get();
            $resourceClass = self::TYPE_MAP[$typeKey]['resource'];

            foreach ($items as $item) {
                $result[] = (new $resourceClass($item))->resolve();
            }
        }

        // Sort by created_at descending
        usort($result, function ($a, $b) {
            return strtotime($b['created_at']) - strtotime($a['created_at']);
        });

        // Manual pagination — page/per_page clamped (1-50)
        $perPage = min(max((int) $request->input('per_page', 12), 1), 50);
        $page = max((int) $request->input('page', 1), 1);
        $total = count($result);
        $lastPage = (int) ceil($total / $perPage);
        $offset = ($page - 1) * $perPage;

        $paginated = array_slice($result, $offset, $perPage);

        return response()->json([
            'data' => $paginated,
            'meta' => [
                'current_page' => $page,
                'last_page' => $lastPage ?: 1,
                'per_page' => $perPage,
                'total' => $total,
            ],
        ]);
    }
}