<?php

namespace App\Support;

class SocialAuth
{
    /**
     * The canonical allow-list of provider slugs, taken from the config so the
     * model, the request validation and the API all agree on one source.
     *
     * @return array<int, string>
     */
    public static function providers(): array
    {
        return array_keys((array) config('social_auth.providers', []));
    }

    public static function supports(string $provider): bool
    {
        return in_array(mb_strtolower(trim($provider)), self::providers(), true);
    }

    public static function enabled(): bool
    {
        return (bool) config('social_auth.enabled', false);
    }

    /**
     * A provider may only be offered when the master switch is on, its own
     * flag is on, and it has a complete set of credentials. Anything less and
     * the sign-in attempt would fail mid-flow, so it is treated as absent.
     */
    public static function isReady(string $provider): bool
    {
        $provider = mb_strtolower(trim($provider));
        $config = config("social_auth.providers.{$provider}");

        if (! is_array($config) || ! self::supports($provider)) {
            return false;
        }

        if (! self::enabled() || ! (bool) ($config['enabled'] ?? false)) {
            return false;
        }

        $required = ['client_id', 'redirect'];

        // Google's client secret is a stored credential. Apple's is not: it is a
        // short-lived JWT we sign on demand with the team key, so requiring a
        // stored secret for Apple would be asking for a value we never use.
        if ($provider !== 'apple') {
            $required[] = 'client_secret';
        }

        // Apple's client secret is assembled from these three values.
        if ($provider === 'apple') {
            $required[] = 'team_id';
            $required[] = 'key_id';
            $required[] = 'private_key';
        }

        foreach ($required as $key) {
            if (! is_string($config[$key] ?? null) || trim($config[$key]) === '') {
                return false;
            }
        }

        return true;
    }

    /**
     * The slugs that are actually usable right now, for GET
     * /api/auth/social/providers. Secrets are never included.
     *
     * @return array<int, string>
     */
    public static function readyProviders(): array
    {
        return array_values(array_filter(
            self::providers(),
            static fn (string $provider): bool => self::isReady($provider)
        ));
    }
}
