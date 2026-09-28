<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\SetPasswordRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Lets a social-only account choose a password of its own.
 *
 * An account provisioned from a provider sign-in (P4 10.4) is created with an
 * unguessable random password that nobody knows and that is never mailed, so
 * it cannot be used to sign in or to reset. Until this endpoint is used, the
 * only way in is the provider. After it, the account behaves like any other:
 * email/password login and password reset both work.
 *
 * This is deliberately NOT a "change password" endpoint. It refuses an account
 * that already has a password, so it can never become a way to replace a
 * password without proving you know the old one.
 */
class SetPasswordController extends Controller
{
    public function __invoke(SetPasswordRequest $request): JsonResponse
    {
        $user = $request->user();

        if (! $user instanceof User) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        // The guard that keeps this from being a password-change endpoint.
        // Someone who already has a password uses forgot-password, which
        // proves control of the mailbox first.
        if ($user->hasPassword()) {
            Log::notice('Set-password refused: account already has a password.', [
                'user_id' => $user->id,
            ]);

            return response()->json([
                'message' => 'This account already has a password. Please use the password reset flow instead.',
            ], 422);
        }

        // No transaction needed: the only row we touch is this one, and the
        // token revocations below are their own statements.
        //
        // forceFill bypasses the $fillable list, NOT the `hashed` cast — the
        // cast is applied on attribute set, so the password is still hashed.
        // (A query-builder update() would bypass the cast and store plaintext.
        // That has happened here before; do not "simplify" this into one.)
        $user->forceFill([
            'password' => $request->validated()['password'],
            'remember_token' => Str::random(60),
            // The account now has a password the person chose, so it is no
            // longer a social-only account.
            'password_set_at' => now(),
        ])->save();

        // Every existing session is revoked, including the one making this
        // request, so the new password is the only outstanding credential.
        // This mirrors the password-reset flow exactly: after either one the
        // person signs in again with the password they just chose.
        $user->tokens()
            ->where('revoked', false)
            ->update(['revoked' => true]);

        Log::notice('Password set on a social-only account.', [
            'user_id' => $user->id,
            'linked_providers' => $user->socialAccounts()->pluck('provider')->all(),
        ]);

        return response()->json([
            // Explicit, because the caller's own token is now revoked and the
            // next request with it will 401.
            'message' => 'Password set successfully. Please sign in with your new password.',
            'requires_reauthentication' => true,
            'data' => (new UserResource($user->fresh()))->withContact(),
        ]);
    }
}
