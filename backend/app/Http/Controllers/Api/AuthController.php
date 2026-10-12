<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterationRequest;
use App\Http\Requests\UpdateProfileRequest;
use App\Http\Resources\UserResource;
use App\Models\HostVerification;
use App\Models\ImpersonationAudit;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Laravel\Passport\Passport;

class AuthController extends Controller
{
    public function register(
        RegisterationRequest $request
    ): JsonResponse {

        $data = $request->validated();

        try {
            $user = new User;
            $user->fill([
                'first_name' => $data['first_name'],

                // Validated as nullable, so a client is allowed to omit it
                // entirely and the key is then absent from the validated
                // array. Read it defensively rather than assuming it exists.
                'middle_name' => $data['middle_name'] ?? null,
                'last_name' => $data['last_name'],
                'phone_number' => $data['phone_number'],
                'country' => $data['country'],
                'email' => $data['email'],
                'password' => Hash::make($data['password']),
                // New accounts always start as the base 'user' role (resolved by
                // slug — never a hardcoded id). They are not hosts until they
                // self-opt-in via the role toggle (or are auto-upgraded because
                // they already own listings).
                'role_id' => Role::where('slug', 'user')->value('id'),
            ]);

            // A password chosen by the person themselves, so the account can
            // use email/password sign-in and password reset. Accounts
            // provisioned from a provider sign-in leave this null.
            //
            // Assigned directly rather than through fill() because it is
            // system-managed provenance, not request input: keeping it out of
            // $fillable stops any request path from ever setting it.
            $user->password_set_at = now();

            $user->save();
        } catch (QueryException $exception) {
            if ($this->isUniqueConstraintViolation($exception)) {
                return response()->json([
                    'message' => 'Unable to create an account with the provided details.',
                ], 422);
            }

            throw $exception;
        }

        return response()->json([
            'message' => 'Registration Successful.',
            'data' => (new UserResource($user))->withContact(),
        ], 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $data = $request->validated();

        $user = User::withCount(['sales', 'rentPersonals', 'rentBusinesses'])
            ->where('email', $data['email'])
            ->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            return response()->json([
                'message' => 'Invalid Credentials.',
            ], 401);
        }

        // Checked AFTER the password so suspension status is not disclosed to
        // someone who does not hold the credentials (ROADMAP 12.8).
        if ($user->isSuspended()) {
            return response()->json([
                'message' => 'Your account has been suspended.',
                'reason' => 'account_suspended',
            ], 403);
        }

        // Passport token creation
        $token = $user->createToken($data['device_name'])->accessToken;

        return response()->json([
            'message' => 'Login Successful.',
            'token_type' => 'Bearer',
            'access_token' => $token,
            'data' => (new UserResource($user))->withContact(),
        ]);
    }

    /**
     * Update the authenticated user's profile.
     *
     * Only allows updating:
     * - first_name
     * - middle_name
     * - last_name
     * - phone_number
     * - country
     *
     * Email and password changes are NOT allowed here — they require
     * dedicated verification flows (deferred to post-demo).
     *
     * PUT /auth/profile
     */
    public function updateProfile(UpdateProfileRequest $request): JsonResponse
    {
        $user = $request->user();

        // Only update fields that were sent
        $data = $request->validated();

        // Whitelist the allowed fields as a defense-in-depth measure
        $allowedFields = ['first_name', 'middle_name', 'last_name', 'phone_number', 'country', 'show_email_publicly', 'show_phone_publicly'];
        $updateData = array_intersect_key($data, array_flip($allowedFields));

        if (! empty($updateData)) {
            $user->update($updateData);
            $user->refresh();
        }

        // Reload with counts so has_listings reflects reality
        $user->loadCount(['sales', 'rentPersonals', 'rentBusinesses']);

        return response()->json([
            'message' => 'Profile updated successfully.',
            'data' => (new UserResource($user))->withContact(),
        ]);
    }

    public function profile(Request $request): JsonResponse
    {
        $user = $request->user()->loadCount(['sales', 'rentPersonals', 'rentBusinesses']);

        return response()->json([
            'data' => (new UserResource($user))->withContact(),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->token()->revoke();

        return response()->json([
            'message' => 'Logout Successful.',
        ]);
    }

    public function allUsers(Request $request)
    {
        if (! in_array($request->user()->role->slug, ['admin', 'support', 'super_admin'])) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        // Load role + listing counts (avoids N+1)
        $users = User::with('role')
            ->withCount(['sales', 'rentPersonals', 'rentBusinesses'])
            ->get();

        return response()->json([
            'data' => UserResource::collectionWithContact($users),
        ]);
    }

    public function impersonate(Request $request, $userId)
    {
        $impersonator = $request->user();
        $impersonatorRole = $impersonator->role->slug ?? null;

        if (! $impersonator->hasPermission('users.impersonate_admin')) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $targetUser = User::withCount(['sales', 'rentPersonals', 'rentBusinesses'])
            ->findOrFail($userId);
        $targetRole = $targetUser->role->slug ?? null;

        // Cannot impersonate yourself
        if ($impersonator->id === $targetUser->id) {
            return response()->json(['message' => 'You cannot impersonate yourself.'], 403);
        }

        // Role hierarchy: rank by authority
        $roleRank = [
            'user' => 1,
            'support' => 2,
            'admin' => 3,
            'super_admin' => 4,
        ];

        $impersonatorRank = $roleRank[$impersonatorRole] ?? 0;
        $targetRank = $roleRank[$targetRole] ?? 0;

        // Cannot impersonate equal or higher role
        if ($targetRank >= $impersonatorRank) {
            return response()->json([
                'message' => 'You cannot impersonate a user with an equal or higher role.',
            ], 403);
        }

        // =========================================
        // SECURITY: Impersonation tokens expire after 4 hours
        // This limits the damage if a token is stolen.
        // =========================================
        $expiresAt = now()->addHours(4);
        $tokenResult = null;
        $personalAccessTokenTtl = Passport::personalAccessTokensExpireIn();

        try {
            Passport::personalAccessTokensExpireIn($expiresAt);

            try {
                $tokenResult = $targetUser->createToken('impersonation_token');
            } finally {
                Passport::personalAccessTokensExpireIn($personalAccessTokenTtl);
            }

            $tokenResult->token->forceFill([
                'name' => 'impersonation_token',
                'expires_at' => $expiresAt,
            ])->save();

            $audit = ImpersonationAudit::create([
                'impersonator_id' => $impersonator->id,
                'target_user_id' => $targetUser->id,
                'access_token_id' => $tokenResult->token->getKey(),
                'expires_at' => $expiresAt,
            ]);
        } catch (\Throwable $exception) {
            if ($tokenResult !== null) {
                $tokenResult->token->revoke();
            }

            throw $exception;
        }

        $token = $tokenResult->accessToken;

        \Log::info('User impersonated', [
            'audit_id' => $audit->id,
            'impersonator_id' => $impersonator->id,
            'target_user_id' => $targetUser->id,
        ]);

        return response()->json([
            'message' => 'Impersonating user',
            'token' => $token,
            'expires_at' => $tokenResult->token->expires_at->toIso8601String(),
            'user' => (new UserResource($targetUser))->withContact(),
        ]);
    }

    public function updateUserRole(Request $request, $userId)
    {
        $editor = $request->user();
        $editorRole = $editor->role->slug ?? null;

        // Only admin and super_admin can edit roles
        if (! in_array($editorRole, ['admin', 'super_admin'])) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $targetUser = User::findOrFail($userId);
        $targetRole = $targetUser->role->slug ?? null;

        // Cannot change your own role
        if ($editor->id === $targetUser->id) {
            return response()->json(['message' => 'You cannot change your own role.'], 403);
        }

        // Validate the new role
        $validated = $request->validate([
            'role' => 'required|string|in:user,support,admin,super_admin',
        ]);

        $newRoleSlug = $validated['role'];

        // Admin cannot edit Super Admins
        if ($editorRole === 'admin' && $targetRole === 'super_admin') {
            return response()->json([
                'message' => 'Admins cannot edit Super Admins.',
            ], 403);
        }

        // Only super_admin can promote to super_admin
        if ($newRoleSlug === 'super_admin' && $editorRole !== 'super_admin') {
            return response()->json([
                'message' => 'Only Super Admins can promote users to Super Admin.',
            ], 403);
        }

        // Cannot change another Super Admin's role (even if you're a Super Admin)
        if ($targetRole === 'super_admin' && $editorRole === 'super_admin') {
            return response()->json([
                'message' => 'You cannot change another Super Admin\'s role.',
            ], 403);
        }

        $newRole = Role::where('slug', $newRoleSlug)->firstOrFail();
        $targetUser->role_id = $newRole->id;
        $targetUser->save();

        return response()->json([
            'message' => 'Role updated successfully.',
            'data' => [
                'id' => $targetUser->id,
                'email' => $targetUser->email,
                'role' => $newRoleSlug,
                'role_id' => $newRole->id,
            ],
        ]);
    }

    public function deleteUser(Request $request, $userId)
    {
        $deleter = $request->user();
        $deleterRole = $deleter->role->slug ?? null;

        // Only admin and super_admin can delete users
        if (! in_array($deleterRole, ['admin', 'super_admin'])) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $targetUser = User::findOrFail($userId);
        $targetRole = $targetUser->role->slug ?? null;

        // Cannot delete yourself
        if ($deleter->id === $targetUser->id) {
            return response()->json(['message' => 'You cannot delete your own account.'], 403);
        }

        // Role hierarchy
        $roleRank = [
            'user' => 1,
            'support' => 2,
            'admin' => 3,
            'super_admin' => 4,
        ];

        $deleterRank = $roleRank[$deleterRole] ?? 0;
        $targetRank = $roleRank[$targetRole] ?? 0;

        // Cannot delete equal or higher role
        if ($targetRank >= $deleterRank) {
            return response()->json([
                'message' => 'You cannot delete a user with an equal or higher role.',
            ], 403);
        }

        $targetUser->delete();

        return response()->json([
            'message' => 'User deleted successfully.',
        ]);
    }

    /**
     * Self-service toggle between the base 'user' role and the 'host' role.
     *
     * Rules:
     *  - user -> host  : requires an admin-approved host verification
     *                    (approved or legacy grandfathered records are accepted).
     *  - host -> user  : BLOCKED while the account still owns at least one
     *                    listing (host dashboard/nav item stays available so
     *                    nothing is locked away silently).
     *  - Only touch the current, authenticated user (never someone else).
     *
     * POST /auth/role/toggle
     */
    public function toggleRole(Request $request): JsonResponse
    {
        $user = $request->user();

        $hostRole = Role::where('slug', 'host')->first();
        $userRole = Role::where('slug', 'user')->first();

        if (! $hostRole || ! $userRole) {
            return response()->json(['message' => 'Roles are not configured yet.'], 500);
        }

        $currentSlug = $user->role->slug ?? null;

        // Only allow toggling between the base user and host roles.
        if (! in_array($currentSlug, ['user', 'host'])) {
            return response()->json([
                'message' => 'This account is not eligible for role toggling.',
            ], 403);
        }

        if ($currentSlug === 'user') {
            // Hard gate: switching to host requires an admin-approved
            // verification. Existing hosts are grandfathered via a backfilled
            // record (approved or legacy) so they are not locked out.
            $verification = HostVerification::latestFor($user->id);

            if (! $verification) {
                return response()->json([
                    'message' => 'You must complete host verification before switching to a host account.',
                ], 403);
            }

            if ($verification->status === HostVerification::STATUS_PENDING) {
                return response()->json([
                    'message' => 'Your host verification is pending approval. You will be able to switch once an admin approves it.',
                ], 403);
            }

            if ($verification->status === HostVerification::STATUS_REJECTED) {
                return response()->json([
                    'message' => 'Your host verification was rejected: '.$verification->rejection_reason.' Please resubmit the form to try again.',
                ], 403);
            }

            if ($verification->status !== HostVerification::STATUS_APPROVED && $verification->status !== HostVerification::STATUS_LEGACY) {
                return response()->json([
                    'message' => 'You must complete host verification before switching to a host account.',
                ], 403);
            }

            $user->role()->associate($hostRole)->save();
            $message = 'You are now a host. You can list properties from the Host Dashboard.';

            return response()->json([
                'message' => $message,
                'data' => (new UserResource($user->fresh(['role'])))->withContact(),
            ]);
        }

        // host -> user: block while still owning listings
        $listingCount = $user->sales()->count()
            + $user->rentPersonals()->count()
            + $user->rentBusinesses()->count();

        if ($listingCount > 0) {
            return response()->json([
                'message' => 'You still own '.$listingCount.' listing(s). Manage or remove them before switching back to a regular user account.',
            ], 409);
        }

        $user->role()->associate($userRole)->save();

        return response()->json([
            'message' => 'You are now a regular user.',
            'data' => (new UserResource($user->fresh(['role'])))->withContact(),
        ]);
    }

    private function isUniqueConstraintViolation(QueryException $exception): bool
    {
        $sqlState = (string) ($exception->errorInfo[0] ?? $exception->getCode());

        return in_array($sqlState, ['23000', '23505'], true);
    }
}
