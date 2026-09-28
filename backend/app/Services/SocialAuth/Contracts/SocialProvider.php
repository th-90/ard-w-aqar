<?php

namespace App\Services\SocialAuth\Contracts;

use App\Exceptions\SocialAuthException;
use App\Services\SocialAuth\PendingAuthorization;
use App\Services\SocialAuth\SocialIdentity;

interface SocialProvider
{
    /**
     * The provider slug, e.g. `google`.
     */
    public function slug(): string;

    /**
     * Where to send the browser to begin sign-in.
     *
     * The callback URL is read from this provider's own configuration and is
     * deliberately not a parameter: a redirect_uri taken from the request would
     * let a caller aim the provider's callback at an address we do not control.
     */
    public function authorizationUrl(PendingAuthorization $pending): string;

    /**
     * Exchange an authorization code for a verified identity.
     *
     * Implementations must talk to the provider over TLS and must not trust any
     * value that did not come back from the provider itself.
     *
     * @throws SocialAuthException
     */
    public function verifyCode(string $code, PendingAuthorization $pending): SocialIdentity;
}
