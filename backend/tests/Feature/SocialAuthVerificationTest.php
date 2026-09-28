<?php

namespace Tests\Feature;

use App\Exceptions\SocialAuthException;
use App\Services\SocialAuth\Jwks;
use App\Services\SocialAuth\ProviderRegistry;
use App\Services\SocialAuth\SocialIdentity;
use App\Services\SocialAuth\SocialState;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Server-side provider verification (P4 10.3).
 *
 * Every provider response is faked, so the whole verification path is exercised
 * — including all the ways it must refuse — without any real credentials and
 * without a single packet leaving the machine.
 */
class SocialAuthVerificationTest extends TestCase
{
    use RefreshDatabase;

    private const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';

    private const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';

    private const GOOGLE_USERINFO = 'https://openidconnect.googleapis.com/v1/userinfo';

    private const GOOGLE_JWKS = 'https://www.googleapis.com/oauth2/v3/certs';

    private const APPLE_AUTH = 'https://appleid.apple.com/auth/authorize';

    private const APPLE_TOKEN = 'https://appleid.apple.com/auth/token';

    private const APPLE_JWKS = 'https://appleid.apple.com/auth/keys';

    private const CLIENT_ID = 'test-client-id.apps.googleusercontent.com';

    private const REDIRECT = 'https://api.example.test/api/auth/social/google/callback';

    protected function setUp(): void
    {
        parent::setUp();

        $this->enableProviders();
    }

    // ------------------------------------------------------------------
    // Feature gating
    // ------------------------------------------------------------------

    public function test_registry_refuses_a_provider_while_the_master_switch_is_off(): void
    {
        config(['social_auth.enabled' => false]);

        $this->expectException(SocialAuthException::class);

        app(ProviderRegistry::class)->resolve('google');
    }

    public function test_registry_refuses_a_provider_missing_credentials(): void
    {
        config(['social_auth.providers.google.client_secret' => '']);

        $this->expectException(SocialAuthException::class);

        app(ProviderRegistry::class)->resolve('google');
    }

    public function test_registry_refuses_an_unknown_provider(): void
    {
        $this->expectException(SocialAuthException::class);

        app(ProviderRegistry::class)->resolve('facebook');
    }

    public function test_no_providers_are_offered_while_the_feature_is_off(): void
    {
        config(['social_auth.enabled' => false]);

        $this->assertSame([], app(ProviderRegistry::class)->offered());
    }

    public function test_configured_providers_are_offered_without_leaking_secrets(): void
    {
        $offered = app(ProviderRegistry::class)->offered();

        $this->assertSame([
            ['slug' => 'google', 'name' => 'Google'],
            ['slug' => 'apple', 'name' => 'Apple'],
        ], $offered);

        $this->assertStringNotContainsString('secret', json_encode($offered));
        $this->assertStringNotContainsString('PRIVATE KEY', json_encode($offered));
    }

    // ------------------------------------------------------------------
    // State token
    // ------------------------------------------------------------------

    public function test_state_round_trips(): void
    {
        $state = app(SocialState::class);

        $pending = $state->issue('google', 'web', true);
        $recovered = $state->verify($pending->state, 'google');

        $this->assertSame('google', $recovered->provider);
        $this->assertSame('web', $recovered->client);
        $this->assertSame($pending->nonce, $recovered->nonce);
        $this->assertSame($pending->codeVerifier, $recovered->codeVerifier);
    }

    public function test_state_is_not_readable_by_the_client(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);

        // The nonce and PKCE verifier must not be recoverable from the URL.
        $this->assertStringNotContainsString($pending->nonce, $pending->state);
        $this->assertStringNotContainsString((string) $pending->codeVerifier, $pending->state);
    }

    public function test_state_tampering_is_rejected(): void
    {
        $state = app(SocialState::class);
        $pending = $state->issue('google', 'web', true);

        $forged = Crypt::encryptString(json_encode([
            'provider' => 'google',
            'client' => 'web',
            'nonce' => 'attacker-nonce',
            'code_verifier' => 'attacker-verifier',
            'expires_at' => time() + 600,
        ]));

        // Even a well-formed encrypted payload is only trusted because only we
        // hold APP_KEY, so a byte-level tamper must fail to decrypt.
        $tampered = substr($pending->state, 0, -4).'AAAA';

        $this->expectException(SocialAuthException::class);
        $state->verify($tampered, 'google');
    }

    public function test_state_from_one_provider_cannot_be_redeemed_at_another(): void
    {
        $state = app(SocialState::class);
        $pending = $state->issue('google', 'web', true);

        $this->expectException(SocialAuthException::class);
        $state->verify($pending->state, 'apple');
    }

    public function test_expired_state_is_rejected(): void
    {
        $state = app(SocialState::class);

        $expired = Crypt::encryptString(json_encode([
            'provider' => 'google',
            'client' => 'web',
            'nonce' => 'n',
            'code_verifier' => 'v',
            'expires_at' => time() - 1,
        ]));

        $this->expectException(SocialAuthException::class);
        $state->verify($expired, 'google');
    }

    public function test_state_from_an_unknown_provider_cannot_be_issued(): void
    {
        $this->expectException(SocialAuthException::class);
        app(SocialState::class)->issue('facebook', 'web', true);
    }

    public function test_garbage_state_is_rejected(): void
    {
        $this->expectException(SocialAuthException::class);
        app(SocialState::class)->verify('not-a-state', 'google');
    }

    // ------------------------------------------------------------------
    // Authorization URL
    // ------------------------------------------------------------------

    public function test_google_authorization_url_carries_state_nonce_and_pkce(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);
        $url = app(ProviderRegistry::class)->resolve('google')->authorizationUrl($pending);

        $this->assertStringStartsWith(self::GOOGLE_AUTH, $url);

        parse_str((string) parse_url($url, PHP_URL_QUERY), $query);

        $this->assertSame($pending->state, $query['state']);
        $this->assertSame($pending->nonce, $query['nonce']);
        $this->assertSame('S256', $query['code_challenge_method']);
        $this->assertSame(
            rtrim(strtr(base64_encode(hash('sha256', (string) $pending->codeVerifier, true)), '+/', '-_'), '='),
            $query['code_challenge']
        );
        $this->assertSame(self::CLIENT_ID, $query['client_id']);
        $this->assertSame('code', $query['response_type']);
        $this->assertStringNotContainsString('access_token', $url);
    }

    public function test_google_authorization_url_never_leaks_the_secret(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);
        $url = app(ProviderRegistry::class)->resolve('google')->authorizationUrl($pending);

        $this->assertStringNotContainsString(config('social_auth.providers.google.client_secret'), $url);
    }

    public function test_apple_authorization_url_requests_a_nonce(): void
    {
        $pending = app(SocialState::class)->issue('apple', 'ios', false);
        $url = app(ProviderRegistry::class)->resolve('apple')->authorizationUrl($pending);

        $this->assertStringStartsWith(self::APPLE_AUTH, $url);

        parse_str((string) parse_url($url, PHP_URL_QUERY), $query);

        $this->assertSame($pending->nonce, $query['nonce']);
        // No PKCE verifier was requested, so none is sent.
        $this->assertArrayNotHasKey('code_challenge', $query);
    }

    // ------------------------------------------------------------------
    // Google: happy path
    // ------------------------------------------------------------------

    public function test_google_verification_returns_a_trusted_identity(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);

        $idToken = $this->googleIdToken([
            'sub' => 'google-sub-1',
            'aud' => self::CLIENT_ID,
            'iss' => 'https://accounts.google.com',
            'nonce' => $pending->nonce,
            'email' => 'Person@Example.TEST',
            'email_verified' => true,
        ]);

        Http::fake([
            self::GOOGLE_JWKS => Http::response($this->jwks()),
            self::GOOGLE_TOKEN => Http::response([
                'access_token' => 'provider-access-token',
                'id_token' => $idToken,
                'token_type' => 'Bearer',
            ]),
            self::GOOGLE_USERINFO => Http::response([
                'sub' => 'google-sub-1',
                'email' => 'Person@Example.TEST',
                'email_verified' => true,
                'given_name' => 'Ada',
                'family_name' => 'Lovelace',
                'picture' => 'https://lh3.googleusercontent.com/a/abc',
            ]),
        ]);

        $identity = app(ProviderRegistry::class)->resolve('google')->verifyCode('auth-code', $pending);

        $this->assertSame('google', $identity->provider);
        $this->assertSame('google-sub-1', $identity->providerUserId);
        // Normalised so the same person cannot end up with two accounts that
        // differ only by email casing.
        $this->assertSame('person@example.test', $identity->email);
        $this->assertTrue($identity->emailVerified);
        $this->assertSame('Ada Lovelace', $identity->name());
        $this->assertSame('https://lh3.googleusercontent.com/a/abc', $identity->sanitisedAvatar());
    }

    public function test_google_exchange_sends_the_pkce_verifier(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);

        Http::fake([
            self::GOOGLE_JWKS => Http::response($this->jwks()),
            self::GOOGLE_TOKEN => Http::response(['access_token' => 'at', 'id_token' => $this->googleIdToken([
                'sub' => 's', 'aud' => self::CLIENT_ID, 'iss' => 'https://accounts.google.com',
                'nonce' => $pending->nonce, 'email' => 'a@b.test', 'email_verified' => true,
            ])]),
            self::GOOGLE_USERINFO => Http::response([
                'sub' => 's', 'email' => 'a@b.test', 'email_verified' => true,
            ]),
        ]);

        app(ProviderRegistry::class)->resolve('google')->verifyCode('auth-code', $pending);

        Http::assertSent(function ($request) use ($pending) {
            return $request->url() === self::GOOGLE_TOKEN
                && $request['code_verifier'] === $pending->codeVerifier
                && $request['grant_type'] === 'authorization_code'
                && $request['redirect_uri'] === self::REDIRECT;
        });
    }

    // ------------------------------------------------------------------
    // Google: refusals
    // ------------------------------------------------------------------

    public function test_google_refuses_an_unverified_email(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);

        Http::fake([
            self::GOOGLE_TOKEN => Http::response(['access_token' => 'at']),
            self::GOOGLE_USERINFO => Http::response([
                'sub' => 's', 'email' => 'attacker@example.test',
                // The string "true" is not the boolean true and must not pass.
                'email_verified' => 'true',
            ]),
        ]);

        $this->expectException(SocialAuthException::class);
        app(ProviderRegistry::class)->resolve('google')->verifyCode('auth-code', $pending);
    }

    public function test_google_refuses_an_id_token_signed_by_the_wrong_key(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);

        $foreign = openssl_pkey_new([
            'private_key_bits' => 2048,
            'private_key_type' => OPENSSL_KEYTYPE_RSA,
        ]);
        openssl_pkey_export($foreign, $foreignPem);
        $details = openssl_pkey_get_details($foreign);

        $attackerToken = JWT::encode([
            'sub' => 'attacker-sub',
            'aud' => self::CLIENT_ID,
            'iss' => 'https://accounts.google.com',
            'nonce' => $pending->nonce,
            'email' => 'attacker@example.test',
            'email_verified' => true,
            'iat' => time(),
            'exp' => time() + 3600,
        ], $foreignPem, 'RS256', 'attacker-key');

        Http::fake([
            self::GOOGLE_JWKS => Http::response($this->jwks()),
            self::GOOGLE_TOKEN => Http::response(['access_token' => 'at', 'id_token' => $attackerToken]),
            self::GOOGLE_USERINFO => Http::response([
                'sub' => 'attacker-sub', 'email' => 'attacker@example.test', 'email_verified' => true,
            ]),
        ]);

        $this->expectException(SocialAuthException::class);
        app(ProviderRegistry::class)->resolve('google')->verifyCode('auth-code', $pending);
    }

    public function test_google_refuses_an_id_token_for_a_different_client(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);

        Http::fake([
            self::GOOGLE_JWKS => Http::response($this->jwks()),
            self::GOOGLE_TOKEN => Http::response(['access_token' => 'at', 'id_token' => $this->googleIdToken([
                'sub' => 's',
                'aud' => 'somebody-elses-client',
                'iss' => 'https://accounts.google.com',
                'nonce' => $pending->nonce,
            ])]),
            self::GOOGLE_USERINFO => Http::response([
                'sub' => 's', 'email' => 'a@b.test', 'email_verified' => true,
            ]),
        ]);

        $this->expectException(SocialAuthException::class);
        app(ProviderRegistry::class)->resolve('google')->verifyCode('auth-code', $pending);
    }

    public function test_google_refuses_a_nonce_mismatch(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);

        Http::fake([
            self::GOOGLE_JWKS => Http::response($this->jwks()),
            self::GOOGLE_TOKEN => Http::response(['access_token' => 'at', 'id_token' => $this->googleIdToken([
                'sub' => 's',
                'aud' => self::CLIENT_ID,
                'iss' => 'https://accounts.google.com',
                'nonce' => 'a-different-nonce',
                'email' => 'a@b.test',
                'email_verified' => true,
            ])]),
            self::GOOGLE_USERINFO => Http::response([
                'sub' => 's', 'email' => 'a@b.test', 'email_verified' => true,
            ]),
        ]);

        $this->expectException(SocialAuthException::class);
        app(ProviderRegistry::class)->resolve('google')->verifyCode('auth-code', $pending);
    }

    public function test_google_refuses_when_the_id_token_subject_differs_from_userinfo(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);

        Http::fake([
            self::GOOGLE_JWKS => Http::response($this->jwks()),
            self::GOOGLE_TOKEN => Http::response(['access_token' => 'at', 'id_token' => $this->googleIdToken([
                'sub' => 'victim-sub',
                'aud' => self::CLIENT_ID,
                'iss' => 'https://accounts.google.com',
                'nonce' => $pending->nonce,
                'email' => 'victim@example.test',
                'email_verified' => true,
            ])]),
            // userinfo says somebody else entirely.
            self::GOOGLE_USERINFO => Http::response([
                'sub' => 'attacker-sub', 'email' => 'attacker@example.test', 'email_verified' => true,
            ]),
        ]);

        $this->expectException(SocialAuthException::class);
        app(ProviderRegistry::class)->resolve('google')->verifyCode('auth-code', $pending);
    }

    public function test_google_refuses_an_expired_identity_token(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);

        Http::fake([
            self::GOOGLE_JWKS => Http::response($this->jwks()),
            self::GOOGLE_TOKEN => Http::response(['access_token' => 'at', 'id_token' => $this->googleIdToken([
                'sub' => 's',
                'aud' => self::CLIENT_ID,
                'iss' => 'https://accounts.google.com',
                'nonce' => $pending->nonce,
                'email' => 'a@b.test',
                'email_verified' => true,
                'iat' => time() - 7200,
                'exp' => time() - 3600,
            ])]),
            self::GOOGLE_USERINFO => Http::response([
                'sub' => 's', 'email' => 'a@b.test', 'email_verified' => true,
            ]),
        ]);

        $this->expectException(SocialAuthException::class);
        app(ProviderRegistry::class)->resolve('google')->verifyCode('auth-code', $pending);
    }

    public function test_google_refuses_a_provider_error(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);

        Http::fake([
            self::GOOGLE_TOKEN => Http::response(['error' => 'invalid_grant'], 400),
        ]);

        $this->expectException(SocialAuthException::class);
        app(ProviderRegistry::class)->resolve('google')->verifyCode('bad-code', $pending);
    }

    public function test_google_refuses_a_missing_access_token(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);

        Http::fake([
            self::GOOGLE_TOKEN => Http::response(['token_type' => 'Bearer']),
        ]);

        $this->expectException(SocialAuthException::class);
        app(ProviderRegistry::class)->resolve('google')->verifyCode('auth-code', $pending);
    }

    public function test_google_refuses_an_empty_code(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);

        $this->expectException(SocialAuthException::class);
        app(ProviderRegistry::class)->resolve('google')->verifyCode('   ', $pending);
    }

    public function test_google_refuses_a_userinfo_response_without_a_subject(): void
    {
        $pending = app(SocialState::class)->issue('google', 'web', true);

        Http::fake([
            self::GOOGLE_TOKEN => Http::response(['access_token' => 'at']),
            self::GOOGLE_USERINFO => Http::response(['email' => 'a@b.test', 'email_verified' => true]),
        ]);

        $this->expectException(SocialAuthException::class);
        app(ProviderRegistry::class)->resolve('google')->verifyCode('auth-code', $pending);
    }

    // ------------------------------------------------------------------
    // Apple
    // ------------------------------------------------------------------

    public function test_apple_refuses_an_identity_token_from_another_issuer(): void
    {
        $pending = app(SocialState::class)->issue('apple', 'ios', false);

        Http::fake([
            self::APPLE_JWKS => Http::response($this->jwks()),
            self::APPLE_TOKEN => Http::response([
                'id_token' => $this->googleIdToken([
                    'sub' => 'apple-sub',
                    'aud' => config('social_auth.providers.apple.client_id'),
                    // Forged issuer: Apple's own key must not vouch for this.
                    'iss' => 'https://evil.example',
                    'nonce' => $pending->nonce,
                    'email' => 'a@b.test',
                    'email_verified' => true,
                ]),
            ]),
        ]);

        $this->expectException(SocialAuthException::class);
        app(ProviderRegistry::class)->resolve('apple')->verifyCode('auth-code', $pending);
    }

    public function test_apple_refuses_a_nonce_mismatch(): void
    {
        $pending = app(SocialState::class)->issue('apple', 'ios', false);

        Http::fake([
            self::APPLE_JWKS => Http::response($this->jwks()),
            self::APPLE_TOKEN => Http::response([
                'id_token' => $this->googleIdToken([
                    'sub' => 'apple-sub',
                    'aud' => config('social_auth.providers.apple.client_id'),
                    'iss' => 'https://appleid.apple.com',
                    'nonce' => 'wrong-nonce',
                    'email' => 'a@b.test',
                    'email_verified' => true,
                ]),
            ]),
        ]);

        $this->expectException(SocialAuthException::class);
        app(ProviderRegistry::class)->resolve('apple')->verifyCode('auth-code', $pending);
    }

    public function test_apple_refuses_an_unverified_email(): void
    {
        $pending = app(SocialState::class)->issue('apple', 'ios', false);

        Http::fake([
            self::APPLE_JWKS => Http::response($this->jwks()),
            self::APPLE_TOKEN => Http::response([
                'id_token' => $this->googleIdToken([
                    'sub' => 'apple-sub',
                    'aud' => config('social_auth.providers.apple.client_id'),
                    'iss' => 'https://appleid.apple.com',
                    'nonce' => $pending->nonce,
                    'email' => 'a@b.test',
                    'email_verified' => false,
                ]),
            ]),
        ]);

        $this->expectException(SocialAuthException::class);
        app(ProviderRegistry::class)->resolve('apple')->verifyCode('auth-code', $pending);
    }

    public function test_apple_signs_its_client_secret_with_the_team_key(): void
    {
        $pending = app(SocialState::class)->issue('apple', 'ios', false);

        Http::fake([
            self::APPLE_JWKS => Http::response($this->jwks()),
            self::APPLE_TOKEN => Http::response([
                'id_token' => $this->googleIdToken([
                    'sub' => 'apple-sub',
                    'aud' => config('social_auth.providers.apple.client_id'),
                    'iss' => 'https://appleid.apple.com',
                    'nonce' => $pending->nonce,
                    'email' => 'apple@example.test',
                    'email_verified' => true,
                ]),
            ]),
        ]);

        app(ProviderRegistry::class)->resolve('apple')->verifyCode('auth-code', $pending);

        Http::assertSent(function ($request) {
            if ($request->url() !== self::APPLE_TOKEN) {
                return false;
            }

            $secret = JWT::decode(
                $request['client_secret'],
                new Key($this->applePublicKey(), 'ES256')
            );

            return $request['client_secret'] !== config('social_auth.providers.apple.client_secret')
                && $secret->iss === config('social_auth.providers.apple.team_id')
                && $secret->sub === config('social_auth.providers.apple.client_id')
                && $secret->aud === 'https://appleid.apple.com'
                && $secret->exp > time();
        });
    }

    // ------------------------------------------------------------------
    // Identity hardening
    // ------------------------------------------------------------------

    public function test_a_non_http_avatar_is_discarded(): void
    {
        $identity = new SocialIdentity(
            provider: 'google',
            providerUserId: 's',
            email: 'a@b.test',
            emailVerified: true,
            avatar: 'javascript:alert(1)',
        );

        $this->assertNull($identity->sanitisedAvatar());
    }

    public function test_control_characters_are_stripped_from_names(): void
    {
        $identity = new SocialIdentity(
            provider: 'google',
            providerUserId: 's',
            email: 'a@b.test',
            emailVerified: true,
            givenName: "  Ada\u{0007}\n\t ",
            familyName: 'Lovelace',
        );

        // Control characters and padding are removed, but the name survives.
        $this->assertSame('Ada', $identity->sanitisedGivenName());
        $this->assertSame('Lovelace', $identity->sanitisedFamilyName());
    }

    public function test_a_name_that_is_only_whitespace_becomes_null(): void
    {
        $identity = new SocialIdentity(
            provider: 'google',
            providerUserId: 's',
            email: 'a@b.test',
            emailVerified: true,
            givenName: " \n\t ",
            familyName: null,
        );

        $this->assertNull($identity->sanitisedGivenName());
    }

    public function test_jwks_refuses_an_empty_key_set(): void
    {
        Http::fake([self::GOOGLE_JWKS => Http::response(['keys' => []])]);

        $this->expectException(SocialAuthException::class);
        Jwks::decode('a.b.c', self::GOOGLE_JWKS);
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    private function enableProviders(): void
    {
        config([
            'social_auth.enabled' => true,
            'social_auth.providers.google' => [
                'enabled' => true,
                'client_id' => self::CLIENT_ID,
                'client_secret' => 'google-secret',
                'redirect' => self::REDIRECT,
            ],
            'social_auth.providers.apple' => [
                'enabled' => true,
                'client_id' => 'com.example.service',
                'client_secret' => '',
                'redirect' => 'https://api.example.test/api/auth/social/apple/callback',
                'team_id' => 'TEAM123456',
                'key_id' => 'KEY1234567',
                // A real ES256 key so the signed client secret is verifiable.
                'private_key' => file_get_contents(base_path('tests/Fixtures/apple_private_key.pem')),
            ],
        ]);
    }

    /**
     * @param  array<string, mixed>  $claims
     */
    private function googleIdToken(array $claims, string $keyId = 'test-key-1'): string
    {
        $claims += [
            'iat' => time(),
            'exp' => time() + 3600,
        ];

        return JWT::encode(
            $claims,
            file_get_contents(base_path('tests/Fixtures/jwks_test.pem')),
            'RS256',
            $keyId
        );
    }

    private function applePublicKey(): string
    {
        $private = openssl_pkey_get_details(
            openssl_pkey_get_private(file_get_contents(base_path('tests/Fixtures/apple_private_key.pem')))
        );

        return $private['key'];
    }

    /**
     * @return array{keys: array<int, array<string, string>>}
     */
    private function jwks(): array
    {
        return json_decode((string) file_get_contents(base_path('tests/Fixtures/jwks.json')), true);
    }
}
