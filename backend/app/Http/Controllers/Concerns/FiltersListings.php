<?php

namespace App\Http\Controllers\Concerns;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;

/**
 * The filter / search / paginate behaviour every public listing endpoint
 * shares: a duration-or-type filter, a name/location search, an optional
 * homepage `limit`, and clamped pagination.
 */
trait FiltersListings
{
    /**
     * Apply the listing's filter column (e.g. `rental_duration`, `type`) and
     * the name/location search.
     *
     * @param  \Illuminate\Database\Eloquent\Builder  $query
     */
    protected function applyListingFilters($query, Request $request, string $filterColumn): void
    {
        if ($request->has($filterColumn)) {
            $query->where($filterColumn, $request->input($filterColumn));
        }

        if ($request->has('search')) {
            $search = $request->input('search');
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('location', 'like', "%{$search}%");
            });
        }
    }

    /**
     * Paginate a listing query, clamped to 1–50 per page.
     *
     * @param  \Illuminate\Database\Eloquent\Builder  $query
     */
    protected function paginateListings($query, Request $request, int $defaultPerPage = 12): LengthAwarePaginator
    {
        $perPage = min(max((int) $request->input('per_page', $defaultPerPage), 1), 50);

        return $query->latest('id')->paginate($perPage);
    }

    /**
     * Return the homepage `limit` slice, clamped to 1–100.
     *
     * @param  \Illuminate\Database\Eloquent\Builder  $query
     */
    protected function limitedListings($query, Request $request): Collection
    {
        $limit = min(max((int) $request->input('limit'), 1), 100);

        return $query->latest('id')->limit($limit)->get();
    }
}
