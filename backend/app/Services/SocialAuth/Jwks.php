<?php

namespace App\Services\SocialAuth;

use App\Exceptions\SocialAuthException;
use Firebase\JWT\JWK;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

/**
 * Verifies provider id_tokens against the provider's published JWKS.
 *
 * Keys are cached briefly so a sign-in does not refetch them every time, but a
 * token signed with a key id we have never seen is never rejected on the
 * strength of a stale cache -- the cache is dropped and refetched once, which
 * is how a provider key rotation presents itself.
 */
final class Jwks
{
    private const CACHE_TTL_SECONDS = 3600;

    /**
     * @return object the decoded token claims
     */
    public static function decode(string $jwt, string $jwksUrl)
    {
        try {
            return self::decodeWith($jwt, self::keys($jwksUrl));
        } catch (SocialAuthException $exception) {
            throw $exception;
        } catch (\Throwable) {
            // Most likely an unknown key id, i.e. a rotation we have not seen.
            self::forget($jwksUrl);

            return self::decodeWith($jwt, self::keys($jwksUrl));
        }
    }

    /**
     * @return array<string, Key>
     */
    private static function keys(string $jwksUrl): array
    {
        $cacheKey = self::cacheKey($jwksUrl);
        $jwks = Cache::get($cacheKey);

        if (! is_array($jwks)) {
            $jwks = self::fetch($jwksUrl);
            Cache::put($cacheKey, $jwks, self::CACHE_TTL_SECONDS);
        }

        try {
            return JWK::parseKeySet($jwks);
        } catch (\Throwable) {
            self::forget($jwksUrl);

            return JWK::parseKeySet(self::fetch($jwksUrl));
        }
    }

    /**
     * @param  array<string, Key>  $keys
     */
    private static function decodeWith(string $jwt, array $keys)
    {
        if ($keys === []) {
            throw SocialAuthException::generic('No provider signing keys are available.');
        }

        return JWT::decode($jwt, $keys);
    }

    /**
     * @return array<string, mixed>
     */
    private static function fetch(string $jwksUrl): array
    {
        try {
            $response = Http::timeout(10)
                ->connectTimeout(5)
                ->acceptJson()
                ->get($jwksUrl);
        } catch (ConnectionException) {
            throw SocialAuthException::generic('Could not reach the provider key endpoint.');
        }

        if (! $response->successful()) {
            throw SocialAuthException::generic("Provider key endpoint returned {$response->status()}.");
        }

        $jwks = $response->json();

        if (! is_array($jwks) || ! isset($jwks['keys']) || ! is_array($jwks['keys']) || $jwks['keys'] === []) {
            throw SocialAuthException::generic('Provider key set was empty or malformed.');
        }

        return $jwks;
    }

    private static function forget(string $jwksUrl): void
    {
        Cache::forget(self::cacheKey($jwksUrl));
    }

    private static function cacheKey(string $jwksUrl): string
    {
        return 'social_auth:jwks:'.hash('sha256', $jwksUrl);
    }
}
