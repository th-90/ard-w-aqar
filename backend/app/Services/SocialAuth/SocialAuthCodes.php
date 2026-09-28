<?php

namespace App\Services\SocialAuth;

use App\Models\SocialAuthCode;
use App\Models\User;

/**
 * Storage for the single-use codes that bridge the browser callback to the
 * token endpoint.
 *
 * The code itself is never persisted — only its SHA-256. A dump of
 * social_auth_codes is therefore useless to an attacker.
 */
final class SocialAuthCodes
{
    public function store(User $user, string $provider, string $plain): void
    {
        // Opportunistic cleanup: a stale row can never be redeemed, so there
        // is no reason to keep it.
        SocialAuthCode::where('expires_at', '<', now())->delete();

        SocialAuthCode::create([
            'user_id' => $user->id,
            'provider' => $provider,
            'code_hash' => $this->hash($plain),
            'expires_at' => now()->addSeconds(AccountResolver::CODE_TTL_SECONDS),
        ]);
    }

    /**
     * Atomically claim a code. Returns null unless this call is the one that
     * marked it used.
     *
     * The conditional UPDATE below is the ONLY thing that decides whether a
     * code may be redeemed. There is deliberately no read-then-write path as
     * well: two guards for one property means one of them is untested, and it
     * is the weaker one that gets relied on. Here, `whereNull('used_at')`
     * plus `where('expires_at','>',now())` means the database itself refuses
     * the second redemption, so two concurrent requests cannot both win even
     * though both passed the same checks a moment earlier.
     *
     * The pre-read exists only to locate the row; its contents are discarded
     * in favour of a fresh copy after the claim succeeds.
     */
    public function claim(string $plain): ?SocialAuthCode
    {
        $row = SocialAuthCode::where('code_hash', $this->hash($plain))->first();

        if (! $row instanceof SocialAuthCode) {
            return null;
        }

        $claimed = SocialAuthCode::whereKey($row->id)
            ->whereNull('used_at')
            ->where('expires_at', '>', now())
            ->update(['used_at' => now()]);

        if ($claimed !== 1) {
            return null;
        }

        return $row->fresh();
    }

    private function hash(string $plain): string
    {
        return hash('sha256', $plain);
    }
}
