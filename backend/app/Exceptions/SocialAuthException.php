<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * Raised when a provider sign-in attempt cannot be trusted: a forged or stale
 * state token, a provider error, a token that fails signature/issuer/audience
 * checks, or an identity we refuse to accept.
 *
 * Two audiences, one object:
 *
 *  - `logReason` is for the server log only. It is specific enough to debug
 *    with and carries no identity data. NEVER sent to a client.
 *  - `reason` is a short slug that names a class of outcome and no person, so
 *    it is safe to return. The client branches on it to show the right
 *    guidance.
 *
 * The human-facing message is deliberately coarse, so a failure cannot be used
 * to probe which part of the handshake went wrong, nor to discover whether an
 * email address has an account.
 */
class SocialAuthException extends RuntimeException
{
    private function __construct(
        string $message,
        public readonly string $reason,
        public readonly string $logReason,
    ) {
        parent::__construct($message);
    }

    public static function generic(string $logReason): self
    {
        return new self(
            'Sign-in with this provider could not be completed. Please try again.',
            'generic',
            $logReason,
        );
    }

    /**
     * The provider verified an email that already has a local account.
     *
     * The only case with a specific, actionable outcome, because the fix is
     * something the person can do: sign in with their password, then link the
     * provider from inside the app. It is a refusal, not a merge — nothing
     * about the existing account is revealed beyond the fact the person
     * already knew by trying.
     */
    public static function accountAlreadyExists(): self
    {
        return new self(
            'An account already exists for this email. Please sign in with your password, then link this provider from your profile.',
            'account_exists',
            'Refused to auto-link: provider email already has a local account.',
        );
    }

    /**
     * A provider identity is already attached to a different local account.
     *
     * Never says whose, and never offers a way round it.
     */
    public static function providerAlreadyLinked(): self
    {
        return new self(
            'That sign-in method is already linked to another account.',
            'provider_already_linked',
            'Refused to link: provider identity already attached to another account.',
        );
    }

    /**
     * An exchange code was unknown, already redeemed, or expired.
     *
     * All three are deliberately indistinguishable to the caller.
     */
    public static function codeUnusable(): self
    {
        return new self(
            'This sign-in link has expired. Please try again.',
            'code_expired',
            'Exchange code could not be redeemed (unknown, already used, or expired).',
        );
    }

    /**
     * A social-only account was about to lose its last way in.
     */
    public static function lastSignInMethod(): self
    {
        return new self(
            'Set a password before removing your last sign-in method.',
            'last_sign_in_method',
            'Refused to unlink the only sign-in method of a passwordless account.',
        );
    }
}
