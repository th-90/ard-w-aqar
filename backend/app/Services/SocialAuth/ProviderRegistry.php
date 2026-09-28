<?php

namespace App\Services\SocialAuth;

use App\Exceptions\SocialAuthException;
use App\Services\SocialAuth\Contracts\SocialProvider;
use App\Support\SocialAuth as SocialAuthConfig;
use Illuminate\Contracts\Container\Container;

final class ProviderRegistry
{
    /**
     * @var array<string, class-string<SocialProvider>>
     */
    private const PROVIDERS = [
        'google' => GoogleProvider::class,
        'apple' => AppleProvider::class,
    ];

    public function __construct(private readonly Container $container) {}

    /**
     * Resolve a provider, but only if it may actually be used right now: the
     * slug has to be one we support, the master switch has to be on, and the
     * provider needs a complete set of credentials.
     *
     * Every entry point goes through here, so a disabled or half-configured
     * provider is indistinguishable from one that does not exist.
     *
     * @throws SocialAuthException
     */
    public function resolve(string $provider): SocialProvider
    {
        $provider = mb_strtolower(trim($provider));

        if (! SocialAuthConfig::supports($provider) || ! isset(self::PROVIDERS[$provider])) {
            throw SocialAuthException::generic('Unsupported provider.');
        }

        if (! SocialAuthConfig::isReady($provider)) {
            throw SocialAuthException::generic('Provider is not available.');
        }

        $instance = $this->container->make(self::PROVIDERS[$provider]);

        if (! $instance instanceof SocialProvider || ! hash_equals($provider, $instance->slug())) {
            throw SocialAuthException::generic('Provider could not be initialised.');
        }

        return $instance;
    }

    /**
     * The providers a client may offer, as `[{slug, name}]`. Names are safe to
     * hardcode: they are labels, not configuration.
     *
     * @return array<int, array{slug: string, name: string}>
     */
    public function offered(): array
    {
        $names = [
            'google' => 'Google',
            'apple' => 'Apple',
        ];

        $offered = [];

        foreach (SocialAuthConfig::readyProviders() as $slug) {
            if (isset(self::PROVIDERS[$slug])) {
                $offered[] = ['slug' => $slug, 'name' => $names[$slug] ?? ucfirst($slug)];
            }
        }

        return $offered;
    }
}
