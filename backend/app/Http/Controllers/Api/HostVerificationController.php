<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\HostVerificationResource;
use App\Models\HostVerification;
use Illuminate\Http\Request;

class HostVerificationController extends Controller
{
    /**
     * Submit (or resubmit) a host verification request.
     *
     * A user may only have one active request: submitting while a request is
     * pending is rejected; submitting while the latest request was rejected
     * creates a fresh one (resubmission).
     */
    public function store(Request $request)
    {
        $user = $request->user();

        $latest = HostVerification::latestFor($user->id);

        if ($latest && $latest->status === HostVerification::STATUS_APPROVED) {
            return response()->json([
                'message' => 'Your host verification is already approved.',
                'data' => new HostVerificationResource($latest),
            ], 409);
        }

        if ($latest && $latest->status === HostVerification::STATUS_PENDING) {
            return response()->json([
                'message' => 'Your host verification is still pending review.',
                'data' => new HostVerificationResource($latest),
            ], 409);
        }

        $validated = $request->validate([
            'national_id' => ['required', 'string', 'max:255'],
            'address' => ['required', 'string', 'max:255'],
            'statement' => ['required', 'string', 'max:2000'],
        ]);

        $verification = HostVerification::create([
            'user_id' => $user->id,
            'national_id' => $validated['national_id'],
            'address' => $validated['address'],
            'statement' => $validated['statement'],
            'status' => HostVerification::STATUS_PENDING,
        ]);

        return response()->json([
            'message' => 'Host verification submitted. An admin will review it shortly.',
            'data' => new HostVerificationResource($verification),
        ], 201);
    }

    /**
     * The authenticated user's current verification status.
     */
    public function show(Request $request)
    {
        $verification = HostVerification::latestFor($request->user()->id);

        return response()->json([
            'data' => $verification ? new HostVerificationResource($verification) : null,
        ]);
    }

    /**
     * Admin: list verification requests, pending first.
     */
    public function index(Request $request)
    {
        if (! in_array($request->user()->role->slug, ['admin', 'support', 'super_admin'])) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $verifications = HostVerification::with(['user.role', 'reviewer'])
            ->orderByRaw("CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END")
            ->latest('id')
            ->get();

        return response()->json([
            'data' => HostVerificationResource::collection($verifications),
        ]);
    }

    /**
     * Admin: approve a verification request.
     */
    public function approve(Request $request, $id)
    {
        if (! in_array($request->user()->role->slug, ['admin', 'super_admin'])) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $verification = HostVerification::findOrFail($id);

        if ($verification->status !== HostVerification::STATUS_PENDING) {
            return response()->json([
                'message' => 'Only pending requests can be approved.',
            ], 422);
        }

        $verification->update([
            'status' => HostVerification::STATUS_APPROVED,
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
            'rejection_reason' => null,
        ]);

        return response()->json([
            'message' => 'Host verification approved. The user can now switch to a host account.',
            'data' => new HostVerificationResource($verification->load(['user.role', 'reviewer'])),
        ]);
    }

    /**
     * Admin: reject a verification request with a reason.
     */
    public function reject(Request $request, $id)
    {
        if (! in_array($request->user()->role->slug, ['admin', 'super_admin'])) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $verification = HostVerification::findOrFail($id);

        if ($verification->status !== HostVerification::STATUS_PENDING) {
            return response()->json([
                'message' => 'Only pending requests can be rejected.',
            ], 422);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:1000'],
        ]);

        $verification->update([
            'status' => HostVerification::STATUS_REJECTED,
            'rejection_reason' => $validated['reason'],
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
        ]);

        return response()->json([
            'message' => 'Host verification rejected.',
            'data' => new HostVerificationResource($verification->load(['user.role', 'reviewer'])),
        ]);
    }
}