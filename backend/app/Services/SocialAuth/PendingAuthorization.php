<?php

namespace App\Services\SocialAuth;

/**
 * A sign-in attempt that has been started but not yet completed.
 *
 * Produced by SocialState when the browser is sent to the provider, and
 * recovered from the state token when the provider calls back. It carries the
 * per-attempt secrets (nonce, PKCE verifier) that must match on the way back.
 */
final readonly class PendingAuthorization
{
    public function __construct(
        public string $provider,
        public string $client,
        public string $state,
        public string $nonce,
        public ?string $codeVerifier,
        public ?int $linkUserId,
    ) {}
}
