<?php

namespace App\Services\SocialAuth;

use App\Exceptions\SocialAuthException;

/**
 * A provider identity that has already been verified server-side.
 *
 * Nothing constructs this from request input. It only ever comes out of a
 * provider verifier after the authorization code was exchanged over TLS and the
 * resulting token was validated, which is what lets the rest of the sign-in
 * flow trust `providerUserId` and `email`.
 */
final readonly class SocialIdentity
{
    public function __construct(
        public string $provider,
        public string $providerUserId,
        public string $email,
        public bool $emailVerified,
        public ?string $givenName = null,
        public ?string $familyName = null,
        public ?string $avatar = null,
    ) {}

    public function name(): ?string
    {
        $parts = array_filter([$this->givenName, $this->familyName]);

        return $parts === [] ? null : implode(' ', $parts);
    }

    /**
     * Google and Apple both let a person hide their name, and both can return
     * a name that is only a fragment, so a value has to be sane before it is
     * ever stored or rendered.
     */
    public function sanitisedGivenName(): ?string
    {
        return $this->cleanNamePart($this->givenName);
    }

    public function sanitisedFamilyName(): ?string
    {
        return $this->cleanNamePart($this->familyName);
    }

    /**
     * The provider's avatar is an off-site URL. It is kept only if it is plain
     * http(s) so no client is ever handed a `javascript:` or `data:` value to
     * place in an image source.
     */
    public function sanitisedAvatar(): ?string
    {
        $avatar = $this->avatar === null ? null : trim($this->avatar);

        if ($avatar === null || $avatar === '') {
            return null;
        }

        $scheme = mb_strtolower((string) parse_url($avatar, PHP_URL_SCHEME));

        return in_array($scheme, ['http', 'https'], true) ? $avatar : null;
    }

    /**
     * @throws SocialAuthException
     */
    public function assertUsable(): void
    {
        if ($this->providerUserId === '') {
            throw SocialAuthException::generic('Provider returned no subject identifier.');
        }

        if (! filter_var($this->email, FILTER_VALIDATE_EMAIL)) {
            throw SocialAuthException::generic('Provider returned an unusable email address.');
        }

        // An unverified provider email proves nothing about who owns the
        // mailbox, so it can never be used to identify or provision a person.
        if (! $this->emailVerified) {
            throw SocialAuthException::generic('Provider email is not verified.');
        }
    }

    private function cleanNamePart(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $clean = preg_replace('/[\p{C}\p{Z}]+/u', ' ', trim($value)) ?? '';
        $clean = trim($clean);

        if ($clean === '') {
            return null;
        }

        return mb_substr($clean, 0, 120);
    }
}
