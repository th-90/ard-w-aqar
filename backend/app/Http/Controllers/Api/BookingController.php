<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\RentPersonalResource;
use App\Models\Booking;
use App\Models\RentPersonal;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class BookingController extends Controller
{
    /**
     * The platform commission rate (10%).
     */
    private const COMMISSION_RATE = 0.10;

    /**
     * Get all blocked dates for a listing.
     *
     * GET /rent-personal/{id}/availability
     */
    public function availability(RentPersonal $rentPersonal): JsonResponse
    {
        $bookings = $rentPersonal->activeBookings()
            ->select('check_in', 'check_out')
            ->get();

        // Return an array of { check_in, check_out } objects
        return response()->json([
            'data' => $bookings->map(function ($booking) {
                return [
                    'check_in' => $booking->check_in->format('Y-m-d'),
                    'check_out' => $booking->check_out->format('Y-m-d'),
                ];
            }),
        ]);
    }

    /**
     * Check if a date range is available for a listing.
     *
     * POST /bookings/check-availability
     * Body: { rent_personal_id, check_in, check_out }
     */
    public function checkAvailability(Request $request): JsonResponse
    {
        $request->validate([
            'rent_personal_id' => 'required|integer|exists:rent_personals,id',
            'check_in' => 'required|date|after_or_equal:today',
            'check_out' => 'required|date|after:check_in',
        ]);

        $conflict = $this->findConflict(
            $request->input('rent_personal_id'),
            $request->input('check_in'),
            $request->input('check_out')
        );

        return response()->json([
            'available' => ! $conflict,
            'message' => $conflict
                ? 'These dates are not available.'
                : 'Dates are available.',
        ]);
    }

    /**
     * Create a new booking.
     *
     * POST /bookings
     * Body: { rent_personal_id, check_in, check_out, notes }
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'rent_personal_id' => 'required|integer|exists:rent_personals,id',
            'check_in' => 'required|date|after_or_equal:today',
            'check_out' => 'required|date|after:check_in',
            'notes' => 'nullable|string|max:500',
        ]);

        $user = $request->user();

        return DB::transaction(function () use ($user, $validated) {
            $listing = RentPersonal::query()
                ->whereKey($validated['rent_personal_id'])
                ->lockForUpdate()
                ->firstOrFail();

            if ((int) $listing->user_id === (int) $user->id) {
                return response()->json([
                    'message' => 'You cannot book your own listing.',
                ], 403);
            }

            if ($listing->rental_duration !== 'short_term') {
                return response()->json([
                    'message' => 'Only short-term rentals can be booked online. Please contact the host directly.',
                ], 422);
            }

            $conflict = $this->findConflict(
                $listing->id,
                $validated['check_in'],
                $validated['check_out'],
                lock: true
            );

            if ($conflict) {
                return response()->json([
                    'message' => 'These dates were just booked by someone else. Please pick another range.',
                ], 409);
            }

            // Calculate pricing
            $checkIn = Carbon::parse($validated['check_in']);
            $checkOut = Carbon::parse($validated['check_out']);
            $nights = $checkIn->diffInDays($checkOut);

            $nightlyRate = (float) $listing->price;
            $subtotal = round($nightlyRate * $nights, 2);
            $commission = round($subtotal * self::COMMISSION_RATE, 2);
            $hostPayout = round($subtotal - $commission, 2);

            // Create the booking
            // NOTE: For the demo, we're using mock payment. In production, this
            // would be created only after Stripe/HyperPay confirms the charge.
            $booking = Booking::create([
                'rent_personal_id' => $listing->id,
                'renter_id' => $user->id,
                'host_id' => $listing->user_id,
                'check_in' => $validated['check_in'],
                'check_out' => $validated['check_out'],
                'nights' => $nights,
                'nightly_rate' => $nightlyRate,
                'subtotal' => $subtotal,
                'commission' => $commission,
                'host_payout' => $hostPayout,
                'total_paid' => $subtotal,
                'status' => 'confirmed', // auto-confirmed for demo
                'payment_method' => 'mock',
                'payment_reference' => 'MOCK-'.strtoupper(\Str::random(10)),
                'notes' => $validated['notes'] ?? null,
            ]);

            return response()->json([
                'message' => 'Booking confirmed successfully.',
                'data' => $this->formatBooking($booking),
            ], 201);
        });
    }

    /**
     * Get the authenticated user's bookings (as a renter).
     *
     * GET /my-bookings
     */
    public function myBookings(Request $request): JsonResponse
    {
        $bookings = $request->user()
            ->bookingsAsRenter()
            ->with([
                'rentPersonal' => fn ($q) => $q->withRatingAggregates(),
                'rentPersonal.user',
                'rentPersonal.photos',
                'rentPersonal.primaryPhoto',
                'rentPersonal.amenities',
            ])
            ->latest('created_at')
            ->paginate(10);

        return response()->json([
            'data' => $bookings->map(function ($booking) {
                return $this->formatBooking($booking, includeListing: true);
            }),
            'meta' => [
                'current_page' => $bookings->currentPage(),
                'last_page' => $bookings->lastPage(),
                'per_page' => $bookings->perPage(),
                'total' => $bookings->total(),
            ],
        ]);
    }

    /**
     * Get the authenticated user's bookings (as a host).
     *
     * GET /host-bookings
     *
     * SECURITY:
     * - Scoped to $request->user()->bookingsAsHost() — a user can ONLY
     *   ever see bookings where host_id === auth()->id(). No host_id
     *   query parameter is accepted (IDOR guard).
     * - Renter payload is built inline with an explicit field whitelist
     *   (id, first_name, last_name, profile_picture_url, country).
     *   Email + phone are deliberately NOT included — contact info stays
     *   gated behind /users/{id}/profile.
     * - payment_intent_id is never included in the response.
     */
    public function hostBookings(Request $request): JsonResponse
    {
        $bookings = $request->user()
            ->bookingsAsHost()
            ->with([
                'renter',
                'rentPersonal' => fn ($q) => $q->withRatingAggregates(),
                'rentPersonal.user',
                'rentPersonal.photos',
                'rentPersonal.primaryPhoto',
                'rentPersonal.amenities',
            ])
            ->latest('created_at')
            ->paginate(10);

        return response()->json([
            'data' => $bookings->map(function ($booking) {
                return $this->formatBooking(
                    $booking,
                    includeListing: true,
                    includeRenter: true,
                    includePayout: true
                );
            }),
            'meta' => [
                'current_page' => $bookings->currentPage(),
                'last_page' => $bookings->lastPage(),
                'per_page' => $bookings->perPage(),
                'total' => $bookings->total(),
            ],
        ]);
    }

    /**
     * Find an overlapping booking for a given date range.
     * Returns the conflicting booking or null if none.
     */
    private function findConflict(int $listingId, string $checkIn, string $checkOut, bool $lock = false): ?Booking
    {
        $query = Booking::where('rent_personal_id', $listingId)
            ->whereIn('status', ['pending', 'confirmed'])
            // Overlap logic: existing.check_in < new.check_out AND existing.check_out > new.check_in
            ->where('check_in', '<', $checkOut)
            ->where('check_out', '>', $checkIn);

        if ($lock) {
            $query->lockForUpdate();
        }

        return $query->first();
    }

    /**
     * Format a booking for API response.
     *
     * @param  bool  $includeListing  Attach the full RentPersonalResource listing block.
     * @param  bool  $includeRenter  Attach a minimal renter block (inline whitelist:
     *                               id, first_name, last_name, profile_picture_url,
     *                               country). Only used by hostBookings() — the renter
     *                               view does not need to render their own identity.
     * @param  bool  $includePayout  Include host-side commission/host_payout. TRUE only
     *                               for hostBookings() — the host's own revenue view.
     *                               Renter-facing payloads (store, myBookings) MUST NOT
     *                               expose host math (rule: commission is host-side,
     *                               guest-invisible).
     *
     * SECURITY: When $includeRenter is true, the renter payload is built with
     * an explicit field whitelist. Email + phone_number are intentionally
     * omitted. payment_intent_id is never included.
     */
    private function formatBooking(
        Booking $booking,
        bool $includeListing = false,
        bool $includeRenter = false,
        bool $includePayout = false
    ): array {
        $data = [
            'id' => $booking->id,
            'check_in' => $booking->check_in->format('Y-m-d'),
            'check_out' => $booking->check_out->format('Y-m-d'),
            'nights' => $booking->nights,
            'nightly_rate' => $booking->nightly_rate,
            'subtotal' => $booking->subtotal,
            'total_paid' => $booking->total_paid,
            'status' => $booking->status,
            'payment_method' => $booking->payment_method,
            'payment_reference' => $booking->payment_reference,
            'notes' => $booking->notes,
            'created_at' => $booking->created_at,
        ];

        // Host view only — commission/host_payout is host-side math and must not
        // reach the renter (store() / myBookings() keep $includePayout = false).
        if ($includePayout) {
            $data['commission'] = $booking->commission;
            $data['host_payout'] = $booking->host_payout;
        }

        if ($includeListing && $booking->rentPersonal) {
            $data['listing'] = (new RentPersonalResource($booking->rentPersonal))->resolve();
        }

        // Host view only. SECURITY: explicit whitelist — do NOT pipe through
        // UserResource here. UserResource exposes email + phone_number for
        // the "own profile" and "public profile with listings" contexts.
        // The host booking card must show NEITHER (decision: option b).
        // Contact info stays gated behind /users/{id}/profile.
        if ($includeRenter && $booking->relationLoaded('renter') && $booking->renter) {
            $renter = $booking->renter;
            $data['renter'] = [
                'id' => $renter->id,
                'first_name' => $renter->first_name,
                'last_name' => $renter->last_name,
                'profile_picture_url' => $renter->profile_picture
                    ? '/storage/'.$renter->profile_picture
                    : null,
                'country' => $renter->country,
            ];
        }

        return $data;
    }
}
