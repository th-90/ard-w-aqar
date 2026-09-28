<?php

namespace App\Services\SocialAuth;

use App\Exceptions\SocialAuthException;
use App\Support\SocialAuth;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;

/**
 * Issues and verifies the `state` value that binds a provider round trip to
 * the sign-in attempt that started it.
 *
 * The API is stateless (Passport bearer tokens, no session), so the usual
 * "keep state in the session" approach does not apply. Instead the state is a
 * self-contained token that is **encrypted and authenticated** with APP_KEY:
 *
 *  - encrypted, so the nonce and PKCE verifier inside are not readable by the
 *    browser or by anyone who can see the URL;
 *  - authenticated, so it cannot be forged, edited to change provider or
 *    client, or replayed against a different provider;
 *  - short-lived, so a captured URL is worthless shortly after it is issued.
 *
 * Without this, an attacker could start their own sign-in, feed the resulting
 * callback to a victim, and have the victim's browser complete the attacker's
 * login (login CSRF).
 */
final class SocialState
{
    private const TTL_SECONDS = 600;

    /**
     * @param  int|null  $linkUserId  when set, the flow is a LINK, not a
     *                                sign-in: on success the provider is
     *                                attached to this already-authenticated
     *                                user instead of resolving an account by
     *                                email. It is written into the encrypted
     *                                state, so a client cannot point someone
     *                                else's link at their own account.
     */
    public function issue(
        string $provider,
        string $client,
        bool $usesPkce,
        ?int $linkUserId = null,
    ): PendingAuthorization {
        if (! SocialAuth::supports($provider)) {
            throw SocialAuthException::generic('Unsupported provider.');
        }

        $nonce = Str::random(40);
        $codeVerifier = $usesPkce ? Str::random(64) : null;

        $state = Crypt::encryptString(json_encode([
            'provider' => $provider,
            'client' => $client,
            'nonce' => $nonce,
            'code_verifier' => $codeVerifier,
            'link_user_id' => $linkUserId,
            'expires_at' => time() + self::TTL_SECONDS,
        ], JSON_THROW_ON_ERROR));

        return new PendingAuthorization(
            provider: $provider,
            client: $client,
            state: $state,
            nonce: $nonce,
            codeVerifier: $codeVerifier,
            linkUserId: $linkUserId,
        );
    }

    /**
     * @throws SocialAuthException
     */
    public function verify(string $state, string $expectedProvider): PendingAuthorization
    {
        if ($state === '') {
            throw SocialAuthException::generic('Missing state parameter.');
        }

        $payload = $this->decrypt($state);

        foreach (['provider', 'client', 'nonce', 'expires_at'] as $key) {
            if (! array_key_exists($key, $payload)) {
                throw SocialAuthException::generic("State token is missing {$key}.");
            }
        }

        if (! is_int($payload['expires_at']) || $payload['expires_at'] < time()) {
            throw SocialAuthException::generic('State token has expired.');
        }

        if (! hash_equals($expectedProvider, (string) $payload['provider'])) {
            // A state minted for one provider must never be redeemable at
            // another provider's callback.
            throw SocialAuthException::generic('State token provider mismatch.');
        }

        return new PendingAuthorization(
            provider: (string) $payload['provider'],
            client: (string) $payload['client'],
            state: $state,
            nonce: (string) $payload['nonce'],
            codeVerifier: isset($payload['code_verifier']) && is_string($payload['code_verifier'])
                ? $payload['code_verifier']
                : null,
            linkUserId: isset($payload['link_user_id']) && is_int($payload['link_user_id'])
                ? $payload['link_user_id']
                : null,
        );
    }

    /**
     * @return array<string, mixed>
     *
     * @throws SocialAuthException
     */
    private function decrypt(string $state): array
    {
        try {
            $payload = json_decode(Crypt::decryptString($state), true, flags: JSON_THROW_ON_ERROR);
        } catch (DecryptException) {
            // Wrong key, truncated value, or a value that was never issued by
            // us. All indistinguishable to an attacker, and that is the point.
            throw SocialAuthException::generic('State token could not be decrypted.');
        } catch (\JsonException) {
            throw SocialAuthException::generic('State token payload was malformed.');
        }

        if (! is_array($payload)) {
            throw SocialAuthException::generic('State token payload was malformed.');
        }

        return $payload;
    }
}
