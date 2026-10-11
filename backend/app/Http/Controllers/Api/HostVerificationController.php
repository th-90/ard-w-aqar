<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\HostVerificationResource;
use App\Models\HostVerification;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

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

        $validated = $request->validate([
            'national_id' => ['required', 'string', 'regex:/^\d{10}$/'],
            'address' => ['required', 'string', 'max:255'],
            'statement' => ['required', 'string', 'max:2000'],
        ]);

        $validated['national_id'] = trim($validated['national_id']);

        $verification = DB::transaction(function () use ($user, $validated) {
            // Lock the user row to serialise concurrent submissions
            User::whereKey($user->id)->lockForUpdate()->first();

            $latest = HostVerification::latestFor($user->id);

            if ($latest && $latest->status === HostVerification::STATUS_APPROVED) {
                abort(409, 'Your host verification is already approved.');
            }

            if ($latest && $latest->status === HostVerification::STATUS_PENDING) {
                abort(409, 'Your host verification is still pending review.');
            }

            return HostVerification::create([
                'user_id' => $user->id,
                'national_id' => $validated['national_id'],
                'address' => $validated['address'],
                'statement' => $validated['statement'],
                'status' => HostVerification::STATUS_PENDING,
            ]);
        });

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

        $status = $request->query('status');
        $allowedStatuses = [HostVerification::STATUS_PENDING, HostVerification::STATUS_APPROVED, HostVerification::STATUS_REJECTED, HostVerification::STATUS_LEGACY];

        $query = HostVerification::with(['user.role', 'reviewer'])
            ->orderByRaw("CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 WHEN 'rejected' THEN 2 WHEN 'legacy' THEN 3 ELSE 4 END")
            ->latest('id');

        // Optional explicit filter. Default is all statuses (pending first) so
        // the admin UI keeps showing the full review history; pagination bounds
        // the response size.
        if ($status && in_array($status, $allowedStatuses)) {
            $query->where('status', $status);
        }

        $verifications = $query->paginate(50);

        // Wrap in the resource so national_id stays gated (owner/permission).
        // Returning the raw paginator would leak PII to every staff role.
        return HostVerificationResource::collection($verifications);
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