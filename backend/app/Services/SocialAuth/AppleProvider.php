<?php

namespace App\Services\SocialAuth;

use App\Exceptions\SocialAuthException;
use App\Services\SocialAuth\Contracts\SocialProvider;
use Firebase\JWT\JWT;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

final class AppleProvider implements SocialProvider
{
    private const AUTH_ENDPOINT = 'https://appleid.apple.com/auth/authorize';

    private const TOKEN_ENDPOINT = 'https://appleid.apple.com/auth/token';

    private const JWKS_ENDPOINT = 'https://appleid.apple.com/auth/keys';

    private const ISSUER = 'https://appleid.apple.com';

    /**
     * Apple is the one provider where the person's name is delivered only in
     * the *first* authorization, carried in this parameter. On every later
     * sign-in Apple returns nothing, so the name is whatever was stored at
     * provisioning time.
     */
    private const NAME_DELIVERY_STATE = 'apple_name';

    public function slug(): string
    {
        return 'apple';
    }

    public function authorizationUrl(PendingAuthorization $pending): string
    {
        $query = [
            'client_id' => $this->config('client_id'),
            'redirect_uri' => $this->redirectUri(),
            'response_type' => 'code id_token',
            'scope' => 'name email',
            'state' => $pending->state,
            'nonce' => $pending->nonce,
            'response_mode' => 'form_post',
        ];

        if ($pending->codeVerifier !== null) {
            $query['code_challenge'] = rtrim(strtr(
                base64_encode(hash('sha256', $pending->codeVerifier, true)),
                '+/',
                '-_'
            ), '=');
            $query['code_challenge_method'] = 'S256';
        }

        return self::AUTH_ENDPOINT.'?'.http_build_query($query);
    }

    public function verifyCode(string $code, PendingAuthorization $pending): SocialIdentity
    {
        if (trim($code) === '') {
            throw SocialAuthException::generic('Missing authorization code.');
        }

        $tokens = $this->exchangeCode($code);
        $idToken = $tokens['id_token'] ?? null;

        // Apple is not required to expose a userinfo endpoint, and the claims we
        // need (including email_verified) are in the id_token, so the id_token
        // *is* the identity here and must be fully verified.
        if (! is_string($idToken) || $idToken === '') {
            throw SocialAuthException::generic('Provider returned no identity token.');
        }

        $claims = $this->verifyIdToken($idToken, $pending->nonce);

        $subject = $claims['sub'] ?? null;
        $email = $claims['email'] ?? null;

        if (! is_string($subject) || $subject === '') {
            throw SocialAuthException::generic('Provider returned no subject identifier.');
        }

        if (! is_string($email) || $email === '') {
            throw SocialAuthException::generic('Provider returned no email address.');
        }

        $identity = new SocialIdentity(
            provider: $this->slug(),
            providerUserId: $subject,
            email: mb_strtolower($email),
            emailVerified: ($claims['email_verified'] ?? null) === true,
            // Only present on the very first authorization.
            givenName: $this->claimName($claims, 'firstName'),
            familyName: $this->claimName($claims, 'lastName'),
            avatar: null,
        );

        $identity->assertUsable();

        return $identity;
    }

    /**
     * @return array<string, mixed>
     */
    private function exchangeCode(string $code): array
    {
        $payload = [
            'grant_type' => 'authorization_code',
            'code' => $code,
            'redirect_uri' => $this->redirectUri(),
            'client_id' => $this->config('client_id'),
            'client_secret' => $this->clientSecret(),
        ];

        try {
            $response = Http::asForm()
                ->timeout(10)
                ->connectTimeout(5)
                ->post(self::TOKEN_ENDPOINT, $payload);
        } catch (ConnectionException) {
            throw SocialAuthException::generic('Could not reach the provider.');
        }

        if (! $response->successful()) {
            throw SocialAuthException::generic("Provider token endpoint returned {$response->status()}.");
        }

        $data = $response->json();

        if (! is_array($data)) {
            throw SocialAuthException::generic('Provider token response was not an object.');
        }

        return $data;
    }

    /**
     * @return array<string, mixed>
     */
    private function verifyIdToken(string $idToken, string $nonce): array
    {
        try {
            $claims = (array) Jwks::decode($idToken, self::JWKS_ENDPOINT);
        } catch (SocialAuthException $exception) {
            throw $exception;
        } catch (\Throwable) {
            throw SocialAuthException::generic('Identity token could not be verified.');
        }

        if (! hash_equals(self::ISSUER, (string) ($claims['iss'] ?? ''))) {
            throw SocialAuthException::generic('Identity token issuer is not Apple.');
        }

        $audience = $claims['aud'] ?? null;
        $audiences = is_array($audience) ? $audience : [$audience];

        if (! in_array($this->config('client_id'), array_map('strval', $audiences), true)) {
            throw SocialAuthException::generic('Identity token audience is not this client.');
        }

        if (! isset($claims['nonce']) || ! is_string($claims['nonce']) || ! hash_equals($nonce, $claims['nonce'])) {
            throw SocialAuthException::generic('Identity token nonce does not match.');
        }

        return $claims;
    }

    /**
     * Apple's client secret is not a stored secret but a short-lived JWT we
     * mint on demand with the team's private key. It is valid for minutes, so
     * there is no long-lived value to leak.
     */
    private function clientSecret(): string
    {
        try {
            return JWT::encode([
                'iss' => $this->config('team_id'),
                'iat' => time() - 5,
                'exp' => time() + 3600,
                'aud' => 'https://appleid.apple.com',
                'sub' => $this->config('client_id'),
            ], $this->privateKey(), 'ES256', $this->config('key_id'));
        } catch (\Throwable) {
            throw SocialAuthException::generic('Could not sign the Apple client secret.');
        }
    }

    private function privateKey(): string
    {
        $key = $this->config('private_key');

        // Support both a PEM with real newlines and one pasted with the
        // newlines escaped, which is how a value usually survives .env.
        return str_contains($key, '\n') ? str_replace('\n', "\n", $key) : $key;
    }

    /**
     * @param  array<string, mixed>  $claims
     */
    private function claimName(array $claims, string $key): ?string
    {
        $value = $claims[$key] ?? null;

        return is_string($value) ? $value : null;
    }

    private function redirectUri(): string
    {
        $redirect = $this->config('redirect');

        if ($redirect === '') {
            throw SocialAuthException::generic('Provider redirect uri is not configured.');
        }

        return $redirect;
    }

    private function config(string $key): string
    {
        $value = config("social_auth.providers.{$this->slug()}.{$key}");

        if (! is_string($value) || trim($value) === '') {
            throw SocialAuthException::generic("Provider {$key} is not configured.");
        }

        return $value;
    }
}
