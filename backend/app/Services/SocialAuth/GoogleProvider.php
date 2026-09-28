<?php

namespace App\Services\SocialAuth;

use App\Exceptions\SocialAuthException;
use App\Services\SocialAuth\Contracts\SocialProvider;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

final class GoogleProvider implements SocialProvider
{
    private const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';

    private const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';

    private const USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';

    private const JWKS_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/certs';

    public function slug(): string
    {
        return 'google';
    }

    public function authorizationUrl(PendingAuthorization $pending): string
    {
        $query = [
            'client_id' => $this->config('client_id'),
            'redirect_uri' => $this->redirectUri(),
            'response_type' => 'code',
            // Asking for `id_token` as well means the caller can validate the
            // id_token signature; it is still cross-checked against userinfo.
            'scope' => 'openid email profile',
            'state' => $pending->state,
            'nonce' => $pending->nonce,
            'access_type' => 'online',
            // Force the consent screen so a refresh token is never issued.
            // We do not want one: this app holds no provider token.
            'prompt' => 'select_account',
        ];

        // PKCE. Google supports it for both web and installed clients, and it
        // means a stolen authorization code is useless without the verifier,
        // which never leaves our encrypted state token.
        if ($pending->codeVerifier !== null) {
            $query['code_challenge'] = $this->base64UrlEncode(hash('sha256', $pending->codeVerifier, true));
            $query['code_challenge_method'] = 'S256';
        }

        return self::AUTH_ENDPOINT.'?'.http_build_query($query);
    }

    public function verifyCode(string $code, PendingAuthorization $pending): SocialIdentity
    {
        if (trim($code) === '') {
            throw SocialAuthException::generic('Missing authorization code.');
        }

        $tokens = $this->exchangeCode($code, $pending);
        $accessToken = $tokens['access_token'] ?? null;

        if (! is_string($accessToken) || $accessToken === '') {
            throw SocialAuthException::generic('Provider returned no access token.');
        }

        $claims = $this->userinfo($accessToken);

        // If Google gave us an id_token we verify it properly and require it to
        // describe the same person as userinfo, so a mix-up between the two
        // responses cannot be used to attach someone else's account.
        $idToken = $tokens['id_token'] ?? null;

        if (is_string($idToken) && $idToken !== '') {
            $this->assertIdTokenMatches($idToken, $claims, $pending->nonce);
        }

        $email = $claims['email'] ?? null;
        $subject = $claims['sub'] ?? null;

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
            // userinfo reports this as a real boolean. Anything that is not
            // literally true is treated as unverified, including the strings
            // "false" and "1" that a sloppy provider might send.
            emailVerified: ($claims['email_verified'] ?? null) === true,
            givenName: is_string($claims['given_name'] ?? null) ? $claims['given_name'] : null,
            familyName: is_string($claims['family_name'] ?? null) ? $claims['family_name'] : null,
            avatar: is_string($claims['picture'] ?? null) ? $claims['picture'] : null,
        );

        $identity->assertUsable();

        return $identity;
    }

    /**
     * @return array<string, mixed>
     */
    private function exchangeCode(string $code, PendingAuthorization $pending): array
    {
        $payload = [
            'grant_type' => 'authorization_code',
            'code' => $code,
            'redirect_uri' => $this->redirectUri(),
            'client_id' => $this->config('client_id'),
            'client_secret' => $this->config('client_secret'),
        ];

        if ($pending->codeVerifier !== null) {
            $payload['code_verifier'] = $pending->codeVerifier;
        }

        $response = $this->post(self::TOKEN_ENDPOINT, $payload);

        return $this->json($response, 'token');
    }

    /**
     * @return array<string, mixed>
     */
    private function userinfo(string $accessToken): array
    {
        $response = $this->getWithBearer(self::USERINFO_ENDPOINT, $accessToken);

        return $this->json($response, 'userinfo');
    }

    /**
     * Verify the id_token's signature, issuer, audience, expiry and nonce, then
     * require its subject to match the one userinfo reported.
     *
     * @param  array<string, mixed>  $userinfoClaims
     */
    private function assertIdTokenMatches(string $idToken, array $userinfoClaims, string $nonce): void
    {
        $claims = $this->verifyJwt($idToken, $nonce);

        $audience = $claims['aud'] ?? null;
        $audiences = is_array($audience) ? $audience : [$audience];

        if (! in_array($this->config('client_id'), array_map('strval', $audiences), true)) {
            throw SocialAuthException::generic('Identity token audience is not this client.');
        }

        $userinfoSubject = $userinfoClaims['sub'] ?? null;

        if (! is_string($userinfoSubject) || ! hash_equals($userinfoSubject, (string) ($claims['sub'] ?? ''))) {
            throw SocialAuthException::generic('Identity token does not match the userinfo subject.');
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function verifyJwt(string $jwt, string $nonce): array
    {
        try {
            $claims = (array) Jwks::decode($jwt, self::JWKS_ENDPOINT);
        } catch (SocialAuthException $exception) {
            throw $exception;
        } catch (\Throwable) {
            // Bad signature, unknown key id, expired, wrong issuer, wrong
            // audience, missing nonce -- all refused here.
            throw SocialAuthException::generic('Identity token could not be verified.');
        }

        $issuer = $claims['iss'] ?? null;
        $allowedIssuers = ['https://accounts.google.com', 'accounts.google.com'];

        if (! is_string($issuer) || ! in_array($issuer, $allowedIssuers, true)) {
            throw SocialAuthException::generic('Identity token issuer is not Google.');
        }

        if (! isset($claims['nonce']) || ! is_string($claims['nonce']) || ! hash_equals($nonce, $claims['nonce'])) {
            throw SocialAuthException::generic('Identity token nonce does not match.');
        }

        return $claims;
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function post(string $url, array $payload): Response
    {
        try {
            $response = Http::asForm()
                ->timeout(10)
                ->connectTimeout(5)
                ->post($url, $payload);
        } catch (ConnectionException) {
            throw SocialAuthException::generic('Could not reach the provider.');
        }

        if (! $response->successful()) {
            throw SocialAuthException::generic("Provider token endpoint returned {$response->status()}.");
        }

        return $response;
    }

    private function getWithBearer(string $url, string $accessToken): Response
    {
        try {
            $response = Http::withToken($accessToken)
                ->timeout(10)
                ->connectTimeout(5)
                ->acceptJson()
                ->get($url);
        } catch (ConnectionException) {
            throw SocialAuthException::generic('Could not reach the provider.');
        }

        if (! $response->successful()) {
            throw SocialAuthException::generic("Provider userinfo endpoint returned {$response->status()}.");
        }

        return $response;
    }

    /**
     * @return array<string, mixed>
     */
    private function json(Response $response, string $what): array
    {
        $data = $response->json();

        if (! is_array($data)) {
            throw SocialAuthException::generic("Provider {$what} response was not an object.");
        }

        return $data;
    }

    private function redirectUri(): string
    {
        $redirect = $this->config('redirect');

        if (! is_string($redirect) || $redirect === '') {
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

    private function base64UrlEncode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }
}
