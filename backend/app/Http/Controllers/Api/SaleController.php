<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreSaleRequest;
use App\Http\Requests\UpdateSaleRequest;
use App\Http\Resources\SaleResource;
use App\Models\Sale;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class SaleController extends Controller
{
    /**
     * Display all sales (public).
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        // Eager-load the relations the SaleResource touches (photos,
        // primaryPhoto) to avoid N+1 across collection responses.
        $query = Sale::query()->with(['user', 'photos', 'primaryPhoto']);

        // Filter by type (apartment, building, land)
        if ($request->has('type')) {
            $query->where('type', $request->type);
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
            $sales = $query->latest('id')->limit($limit)->get();
            return SaleResource::collection($sales);
        }

        // Pagination — clamped (1-50)
        $perPage = min(max((int) $request->input('per_page', 12), 1), 50);
        $sales = $query->latest('id')->paginate($perPage);

        return SaleResource::collection($sales);
    }

    /**
     * Get authenticated user's sales.
     */
    public function mySales(Request $request): AnonymousResourceCollection
    {
        $query = Sale::with(['user', 'photos', 'primaryPhoto'])->where('user_id', $request->user()->id);

        // Filter by type (apartment, building, land)
        if ($request->has('type')) {
            $query->where('type', $request->type);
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
        $sales = $query->latest('id')->paginate($perPage);

        return SaleResource::collection($sales);
    }

    /**
     * Store a new sale.
     */
    public function store(StoreSaleRequest $request): JsonResponse
    {
        Gate::authorize('create', Sale::class);

        $sale = Sale::create([
            'user_id' => $request->user()->id,
            'type' => $request->type,
            'name' => $request->name,
            'location' => $request->location,
            'address' => $request->address,
            'latitude' => $request->latitude,
            'longitude' => $request->longitude,
            'price' => $request->price,
            'area' => $request->area,
            'bedrooms' => $request->bedrooms,
            'bathrooms' => $request->bathrooms,
            'floors' => $request->floors,
            'apartments' => $request->apartments,
            'video_url' => $request->video_url,
        ]);

        return (new SaleResource($sale->fresh(['photos', 'primaryPhoto', 'user'])))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /**
     * Display one sale (public).
     */
    public function show(Sale $sale): SaleResource
    {
        $sale->load(['user', 'photos', 'primaryPhoto']);

        return new SaleResource($sale);
    }

    /**
     * Update sale.
     */
    public function update(UpdateSaleRequest $request, Sale $sale): JsonResponse|SaleResource
    {
        Gate::authorize('update', $sale);

        $sale->update($request->validated());
        $sale->refresh();

        return (new SaleResource($sale->fresh(['photos', 'primaryPhoto', 'user'])))
            ->response()
            ->setStatusCode(Response::HTTP_ACCEPTED);
    }

    /**
     * Delete sale.
     */
    public function destroy(Sale $sale, Request $request): JsonResponse|Response
    {
        Gate::authorize('delete', $sale);

        $sale->delete();
        return response()->noContent();
    }
}