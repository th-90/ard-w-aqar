<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreRatingRequest;
use App\Models\Booking;
use App\Models\Rating;
use App\Models\RentPersonal;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RatingController extends Controller
{
    /**
     * Submit a rating for a completed booking.
     *
     * POST /bookings/{booking}/rating
     *
     * Rules (enforced server-side):
     * - Booking must belong to the authenticated user (as renter)
     * - Booking status must be 'completed'
     * - Booking must not already have a rating
     * - Listing rating + host rating are stored in a single row
     *
     * SECURITY: rater_id, host_id, rateable_*, booking_id are derived
     * server-side from the route binding + auth()->id(). Never trusted
     * from request input.
     */
    public function store(StoreRatingRequest $request, Booking $booking): JsonResponse
    {
        $user = $request->user();

        // =========================================
        // Authorization checks
        // =========================================
        if ($booking->renter_id !== $user->id) {
            return response()->json([
                'message' => 'You can only rate bookings you made.',
            ], 403);
        }

        if ($booking->status !== 'completed') {
            return response()->json([
                'message' => 'You can only rate completed bookings.',
            ], 422);
        }

        // Prevent duplicate rating for the same booking
        if ($booking->rating()->exists()) {
            return response()->json([
                'message' => 'This booking has already been rated.',
            ], 409);
        }

        // =========================================
        // Create the rating
        // =========================================
        $validated = $request->validated();

        $rating = new Rating();
        $rating->booking_id = $booking->id;
        $rating->rater_id = $user->id;
        $rating->host_id = $booking->host_id;
        $rating->rateable_type = RentPersonal::class;
        $rating->rateable_id = $booking->rent_personal_id;
        $rating->listing_rating = $validated['listing_rating'];
        $rating->host_rating = $validated['host_rating'];
        $rating->review = $validated['review'] ?? null;
        $rating->save();

        return response()->json([
            'message' => 'Rating submitted successfully.',
            'data' => $this->formatRating($rating),
        ], 201);
    }

    /**
     * Update an existing rating.
     *
     * PUT /ratings/{rating}
     *
     * Only the original rater can edit. Host responses are handled
     * separately (deferred to P4 compliance).
     */
    public function update(StoreRatingRequest $request, Rating $rating): JsonResponse
    {
        $user = $request->user();

        if ($rating->rater_id !== $user->id) {
            return response()->json([
                'message' => 'You can only edit your own ratings.',
            ], 403);
        }

        $validated = $request->validated();

        $rating->listing_rating = $validated['listing_rating'];
        $rating->host_rating = $validated['host_rating'];
        $rating->review = $validated['review'] ?? null;
        $rating->save();

        return response()->json([
            'message' => 'Rating updated successfully.',
            'data' => $this->formatRating($rating->fresh()),
        ]);
    }

    /**
     * Delete a rating.
     *
     * DELETE /ratings/{rating}
     *
     * Only the original rater can delete.
     */
    public function destroy(Request $request, Rating $rating): JsonResponse
    {
        $user = $request->user();

        if ($rating->rater_id !== $user->id) {
            return response()->json([
                'message' => 'You can only delete your own ratings.',
            ], 403);
        }

        $rating->delete();

        return response()->json([
            'message' => 'Rating deleted successfully.',
        ]);
    }

    /**
     * List all ratings for a listing (public).
     *
     * GET /rent-personal/{rentPersonal}/ratings
     *
     * Returns paginated ratings + aggregate summary (avg + count).
     */
    public function forListing(Request $request, RentPersonal $rentPersonal): JsonResponse
    {
        $perPage = (int) $request->input('per_page', 10);
        $perPage = max(1, min($perPage, 50)); // clamp 1–50

        $ratings = Rating::with(['rater:id,first_name,last_name,profile_picture'])
            ->where('rateable_type', RentPersonal::class)
            ->where('rateable_id', $rentPersonal->id)
            ->latest('created_at')
            ->paginate($perPage);

        // Aggregate summary
        $aggregate = Rating::where('rateable_type', RentPersonal::class)
            ->where('rateable_id', $rentPersonal->id)
            ->selectRaw('AVG(listing_rating) as avg_listing, AVG(host_rating) as avg_host, COUNT(*) as total')
            ->first();

        return response()->json([
            'data' => $ratings->map(fn($r) => $this->formatRating($r, includeRater: true)),
            'summary' => [
                'avg_listing_rating' => $aggregate->avg_listing !== null
                    ? round((float) $aggregate->avg_listing, 2)
                    : null,
                'avg_host_rating' => $aggregate->avg_host !== null
                    ? round((float) $aggregate->avg_host, 2)
                    : null,
                'total_ratings' => (int) $aggregate->total,
            ],
            'meta' => [
                'current_page' => $ratings->currentPage(),
                'last_page' => $ratings->lastPage(),
                'per_page' => $ratings->perPage(),
                'total' => $ratings->total(),
            ],
        ]);
    }

    /**
     * List all ratings received by a host (public).
     *
     * GET /users/{id}/ratings
     */
    public function forHost(Request $request, $id): JsonResponse
    {
        $perPage = (int) $request->input('per_page', 10);
        $perPage = max(1, min($perPage, 50));

        $ratings = Rating::with(['rater:id,first_name,last_name,profile_picture'])
            ->where('host_id', $id)
            ->latest('created_at')
            ->paginate($perPage);

        $aggregate = Rating::where('host_id', $id)
            ->selectRaw('AVG(host_rating) as avg_host, COUNT(*) as total')
            ->first();

        return response()->json([
            'data' => $ratings->map(fn($r) => $this->formatRating($r, includeRater: true)),
            'summary' => [
                'avg_host_rating' => $aggregate->avg_host !== null
                    ? round((float) $aggregate->avg_host, 2)
                    : null,
                'total_ratings' => (int) $aggregate->total,
            ],
            'meta' => [
                'current_page' => $ratings->currentPage(),
                'last_page' => $ratings->lastPage(),
                'per_page' => $ratings->perPage(),
                'total' => $ratings->total(),
            ],
        ]);
    }

    /**
     * Get the rating for a specific booking (if any).
     *
     * GET /bookings/{booking}/rating
     *
     * Only the renter or the host can view. Prevents random users
     * from checking "did this booking get rated?".
     */
    public function forBooking(Request $request, Booking $booking): JsonResponse
    {
        $user = $request->user();

        if ($booking->renter_id !== $user->id && $booking->host_id !== $user->id) {
            return response()->json([
                'message' => 'You are not authorized to view this rating.',
            ], 403);
        }

        $rating = $booking->rating;

        if (!$rating) {
            return response()->json([
                'data' => null,
            ]);
        }

        return response()->json([
            'data' => $this->formatRating($rating, includeRater: true),
        ]);
    }

    /**
     * Format a Rating for API response.
     */
    private function formatRating(Rating $rating, bool $includeRater = false): array
    {
        $data = [
            'id' => $rating->id,
            'booking_id' => $rating->booking_id,
            'rateable_type' => $rating->rateable_type,
            'rateable_id' => $rating->rateable_id,
            'listing_rating' => $rating->listing_rating,
            'host_rating' => $rating->host_rating,
            'review' => $rating->review,
            'host_response' => $rating->host_response,
            'host_responded_at' => $rating->host_responded_at,
            'created_at' => $rating->created_at,
            'updated_at' => $rating->updated_at,
        ];

        if ($includeRater && $rating->rater) {
            $data['rater'] = [
                'id' => $rating->rater->id,
                'first_name' => $rating->rater->first_name,
                'last_name' => $rating->rater->last_name,
                'profile_picture_url' => $rating->rater->profile_picture
                    ? '/storage/' . $rating->rater->profile_picture
                    : null,
            ];
        }

        return $data;
    }
}