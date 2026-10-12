<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Refuse any authenticated request from a suspended account (ROADMAP 12.8).
 *
 * Suspension revokes the account's tokens at the moment it is applied, so this
 * is the second line of defence: it catches a token that was minted before the
 * suspension (or re-minted through a provider flow) and would otherwise still
 * authenticate. Applied to the whole authenticated group, so no route can
 * forget it.
 */
class EnsureUserIsNotSuspended
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && $user->isSuspended()) {
            return response()->json([
                'message' => 'Your account has been suspended.',
                'reason' => 'account_suspended',
            ], 403);
        }

        return $next($request);
    }
}
