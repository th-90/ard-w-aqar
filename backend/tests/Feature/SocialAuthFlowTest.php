<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\SocialAccount;
use App\Models\SocialAuthCode;
use App\Models\User;
use App\Services\SocialAuth\SocialAuthCodes;
use Firebase\JWT\JWT;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Laravel\Passport\ClientRepository;
use Laravel\Passport\Token;
use Tests\TestCase;

/**
 * Provider sign-in end to end (P4 10.4): the redirect endpoints, the account
 * resolution rules, the one-time exchange code, and link/unlink.
 *
 * Provider HTTP is faked throughout, so this exercises the real routing, the
 * real controllers and the real database rules with no credentials and no
 * outbound traffic.
 */
class SocialAuthFlowTest extends TestCase
{
    use RefreshDatabase;

    private const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';

    private const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';

    private const GOOGLE_USERINFO = 'https://openidconnect.googleapis.com/v1/userinfo';

    private const GOOGLE_JWKS = 'https://www.googleapis.com/oauth2/v3/certs';

    private const APPLE_AUTH = 'https://appleid.apple.com/auth/authorize';

    private const REDIRECT = 'https://api.example.test/api/auth/social/google/callback';

    private const CLIENT_ID = 'test-client-id.apps.googleusercontent.com';

    private const FRONTEND = 'https://app.example.test';

    private ?string $nonce = null;

    private ?int $roleId = null;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'app.frontend_url' => self::FRONTEND,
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
                'redirect' => 'https://api.example.test/api/auth/social/apple/callback',
                'team_id' => 'TEAM123456',
                'key_id' => 'KEY1234567',
                'private_key' => file_get_contents(base_path('tests/Fixtures/apple_private_key.pem')),
            ],
        ]);

        // The exchange endpoint mints a real Passport token, which needs a
        // grant client to issue it against.
        app(ClientRepository::class)
            ->createPersonalAccessGrantClient('Social Auth Flow Test Client');

        // User::create writes role_id, so the base role must exist.
        $this->roleId = Role::create(['name' => 'User', 'slug' => 'user'])->id;
    }

    // ------------------------------------------------------------------
    // offered providers
    // ------------------------------------------------------------------

    public function test_offered_providers_are_public_and_reflect_the_flag(): void
    {
        $response = $this->getJson('/api/auth/social/providers');

        $response->assertOk();

        $body = $response->json();

        $this->assertNotEmpty($body['data']);
        $this->assertContains('google', array_column($body['data'], 'slug'));
        $this->assertContains('apple', array_column($body['data'], 'slug'));

        // The client renders whatever this returns, so the shape is the
        // contract: slug plus display name and nothing else.
        $this->assertSame(['slug', 'name'], array_keys($body['data'][0]));

        // No credential material may appear in a public endpoint.
        $this->assertStringNotContainsString('google-secret', $response->content());
        $this->assertStringNotContainsString('PRIVATE KEY', $response->content());
    }

    public function test_offered_providers_is_empty_while_the_feature_is_off(): void
    {
        config(['social_auth.enabled' => false]);

        $this->getJson('/api/auth/social/providers')
            ->assertOk()
            ->assertJsonPath('data', []);
    }

    // ------------------------------------------------------------------
    // start
    // ------------------------------------------------------------------

    public function test_start_redirects_to_the_provider_with_state_and_pkce(): void
    {
        $response = $this->get('/api/auth/social/google/start');

        $response->assertStatus(302);
        $response->assertRedirectContains(self::GOOGLE_AUTH);

        $url = $response->headers->get('Location');

        $this->assertStringContainsString('code_challenge=', $url);
        $this->assertStringContainsString('code_challenge_method=S256', $url);
        $this->assertStringNotContainsString('google-secret', $url);

        // The referer must not be able to carry the state onward.
        $this->assertSame('no-referrer', $response->headers->get('Referrer-Policy'));
    }

    public function test_start_refuses_an_unknown_provider(): void
    {
        $this->get('/api/auth/social/facebook/start')->assertStatus(422);
    }

    public function test_start_refuses_when_the_feature_is_off(): void
    {
        config(['social_auth.enabled' => false]);

        $this->get('/api/auth/social/google/start')->assertStatus(422);
    }

    public function test_start_cannot_link_without_being_authenticated(): void
    {
        // A link intent names a target account. Without a session there is
        // nothing to bind it to, so it must not be honoured.
        $response = $this->get('/api/auth/social/google/start?link=1');

        $response->assertStatus(422);
        $response->assertJsonPath('errors.link.0', 'Sign in before linking a provider.');
    }

    // ------------------------------------------------------------------
    // account resolution
    // ------------------------------------------------------------------

    public function test_a_first_sign_in_provisions_an_account_and_returns_a_one_time_code(): void
    {
        $this->fakeGoogle();

        $code = $this->completeCallback();

        $this->assertNotEmpty($code);

        $user = User::where('email', 'ada@example.test')->first();

        $this->assertNotNull($user, 'a first sign-in must provision an account');

        $this->assertTrue($user->email_verified_at !== null);
        $this->assertNull($user->phone_number);
        $this->assertNull($user->country);

        $this->assertDatabaseHas('social_accounts', [
            'user_id' => $user->id,
            'provider' => 'google',
            'provider_user_id' => 'google-sub-1',
        ]);

        // A code was issued and only its hash is on disk.
        $this->assertDatabaseHas('social_auth_codes', ['user_id' => $user->id]);
        $this->assertDatabaseMissing('social_auth_codes', ['code_hash' => $code]);
    }

    public function test_a_provisioned_password_is_hashed_and_unguessable(): void
    {
        $this->fakeGoogle();
        $this->completeCallback();

        $user = User::where('email', 'ada@example.test')->firstOrFail();

        // The account must not be reachable with any password a person could
        // guess, and must be marked as having no password of its own so the
        // app can offer to set one.
        $this->assertTrue(Str::startsWith($user->password, '$2y$'));
        $this->assertFalse(Hash::check('password', $user->password));
        $this->assertFalse(Hash::check('Password123!', $user->password));
        $this->assertNull($user->password_set_at);
    }

    public function test_a_returning_user_is_signed_in_and_not_duplicated(): void
    {
        $this->fakeGoogle();
        $this->completeCallback();

        $first = User::where('email', 'ada@example.test')->firstOrFail();

        $this->fakeGoogle();
        $this->completeCallback();

        $this->assertSame(1, User::where('email', 'ada@example.test')->count());
        $this->assertSame(1, SocialAccount::where('provider_user_id', 'google-sub-1')->count());
        $this->assertNotNull($first->fresh());
    }

    public function test_a_provider_without_a_name_falls_back_to_the_email_local_part(): void
    {
        Http::fake([
            self::GOOGLE_JWKS => Http::response($this->jwks()),
            self::GOOGLE_TOKEN => fn () => Http::response([
                'access_token' => 'at',
                'id_token' => $this->googleIdToken([
                    'sub' => 'google-sub-1',
                    'aud' => self::CLIENT_ID,
                    'iss' => 'https://accounts.google.com',
                    'email' => 'ada@example.test',
                    'email_verified' => true,
                    'nonce' => $this->nonce,
                ]),
            ]),
            // No given_name or family_name at all.
            self::GOOGLE_USERINFO => Http::response([
                'sub' => 'google-sub-1',
                'email' => 'ada@example.test',
                'email_verified' => true,
            ]),
            '*' => Http::response([], 404),
        ]);

        $this->completeCallback();

        // No given_name or family_name, so the name is built from the address.
        $this->assertDatabaseHas('users', [
            'email' => 'ada@example.test',
            'first_name' => 'ada',
        ]);
    }

    public function test_an_existing_email_is_never_auto_linked(): void
    {
        $existing = User::create([
            'first_name' => 'Someone',
            'last_name' => 'Else',
            'email' => 'ada@example.test',
            'password' => Hash::make('Password123!'),
            'role_id' => $this->roleId,
        ]);

        $this->fakeGoogle();

        $response = $this->getCallbackUrl();

        $response->assertStatus(302);
        $response->assertRedirectContains('error=account_exists');

        // The refusal must not touch the existing account in any way.
        $this->assertSame(0, SocialAccount::where('user_id', $existing->id)->count());
        $this->assertSame($existing->id, $existing->fresh()->id);
        $this->assertTrue(Hash::check('Password123!', $existing->fresh()->password));
        $this->assertSame(0, SocialAuthCode::count(), 'no code may be issued on a refusal');
    }

    public function test_an_existing_email_is_matched_case_insensitively(): void
    {
        $existing = User::create([
            'first_name' => 'Someone',
            'last_name' => 'Else',
            'email' => 'ADA@EXAMPLE.TEST',
            'password' => Hash::make('Password123!'),
            'role_id' => $this->roleId,
        ]);

        $this->fakeGoogle();

        // The provider sends 'ada@example.test'; the local account is stored
        // upper-cased. No second account may appear for the same person.
        $this->getCallbackUrl()->assertRedirectContains('error=account_exists');

        $this->assertSame(0, SocialAccount::where('user_id', $existing->id)->count());
        $this->assertSame(1, User::count(), 'the pre-existing account and no duplicate');
        $this->assertSame(0, SocialAuthCode::count());

        // Note: users.email is utf8mb4_unicode_ci, so this refusal is also
        // guaranteed by the column collation. The test pins the outcome; the
        // next one pins the normalisation the database does NOT do for us.
    }

    public function test_a_provisioned_email_is_stored_lowercase(): void
    {
        $this->fakeGoogle('Ada@Example.TEST');

        $this->completeCallback();

        $this->assertSame(
            1,
            User::where('email', 'ada@example.test')->count(),
            'the stored address must be normalised, not stored as the provider sent it'
        );
        $this->assertSame(0, User::where('email', 'Ada@Example.TEST')->count());
    }

    public function test_an_unverified_provider_email_never_provisions(): void
    {
        Http::fake([
            self::GOOGLE_JWKS => Http::response($this->jwks()),
            self::GOOGLE_TOKEN => fn () => Http::response([
                'access_token' => 'at',
                'id_token' => $this->googleIdToken([
                    'sub' => 'google-sub-1',
                    'aud' => self::CLIENT_ID,
                    'iss' => 'https://accounts.google.com',
                    'email' => 'ada@example.test',
                    'email_verified' => false,
                    'nonce' => $this->nonce,
                ]),
            ]),
            self::GOOGLE_USERINFO => Http::response([
                'sub' => 'google-sub-1',
                'email' => 'ada@example.test',
                'email_verified' => false,
            ]),
            '*' => Http::response([], 404),
        ]);

        $this->getCallbackUrl()->assertRedirectContains('error=generic');

        $this->assertSame(0, User::count(), 'an unverified email must not create an account');
    }

    // ------------------------------------------------------------------
    // link / unlink
    // ------------------------------------------------------------------

    public function test_an_authenticated_user_can_link_the_provider_after_signing_in(): void
    {
        $user = $this->passwordUser('ada@example.test');

        $this->actingAs($user, 'api');

        $start = $this->get('/api/auth/social/google/start?link=1');
        $start->assertStatus(302);

        $state = $this->stateFrom($start->headers->get('Location'));

        $this->fakeGoogle();

        $this->postJson('/api/auth/social/google/link?code=auth-code&state='.urlencode($state))
            ->assertOk()
            ->assertJsonPath('data.email', 'ada@example.test');

        $this->assertDatabaseHas('social_accounts', [
            'user_id' => $user->id,
            'provider' => 'google',
            'provider_user_id' => 'google-sub-1',
        ]);
    }

    public function test_a_link_flow_cannot_be_pointed_at_someone_elses_account(): void
    {
        $mine = $this->passwordUser('me@example.test');
        $theirs = $this->passwordUser('them@example.test');

        // A state minted while signed in as $mine names $mine. Replaying it
        // while signed in as $theirs must not attach the provider to $theirs.
        $this->actingAs($mine, 'api');
        $state = $this->stateFrom(
            $this->get('/api/auth/social/google/start?link=1')->headers->get('Location')
        );

        $this->actingAs($theirs, 'api');
        $this->fakeGoogle();

        $this->postJson('/api/auth/social/google/link?code=auth-code&state='.urlencode($state))
            ->assertStatus(422);

        $this->assertSame(0, SocialAccount::where('user_id', $theirs->id)->count());
        $this->assertSame(0, SocialAccount::where('user_id', $mine->id)->count());
    }

    public function test_a_provider_identity_owned_by_another_account_is_refused(): void
    {
        $owner = $this->passwordUser('owner@example.test');
        SocialAccount::create([
            'user_id' => $owner->id,
            'provider' => 'google',
            'provider_user_id' => 'google-sub-1',
        ]);

        $other = $this->passwordUser('other@example.test');
        $this->actingAs($other, 'api');

        $state = $this->stateFrom(
            $this->get('/api/auth/social/google/start?link=1')->headers->get('Location')
        );

        $this->fakeGoogle();

        $this->postJson('/api/auth/social/google/link?code=auth-code&state='.urlencode($state))
            ->assertStatus(422)
            ->assertJsonPath('reason', 'provider_already_linked');

        $this->assertSame(1, SocialAccount::where('user_id', $owner->id)->count());
        $this->assertSame(0, SocialAccount::where('user_id', $other->id)->count());
    }

    public function test_a_user_with_a_password_can_unlink(): void
    {
        $user = $this->passwordUser('ada@example.test');

        SocialAccount::create([
            'user_id' => $user->id,
            'provider' => 'google',
            'provider_user_id' => 'google-sub-1',
        ]);

        $this->actingAs($user, 'api')
            ->deleteJson('/api/auth/social/google/link')
            ->assertOk();

        $this->assertSame(0, SocialAccount::where('user_id', $user->id)->count());
    }

    public function test_a_passwordless_user_cannot_remove_their_last_sign_in_method(): void
    {
        $this->fakeGoogle();
        $this->completeCallback();

        $user = User::where('email', 'ada@example.test')->firstOrFail();

        $this->assertNull($user->password_set_at);

        $this->actingAs($user, 'api')
            ->deleteJson('/api/auth/social/google/link')
            ->assertStatus(422);

        // Still exactly one way in.
        $this->assertSame(1, SocialAccount::where('user_id', $user->id)->count());
    }

    public function test_unlink_requires_authentication(): void
    {
        $this->deleteJson('/api/auth/social/google/link')->assertStatus(401);
    }

    // ------------------------------------------------------------------
    // exchange
    // ------------------------------------------------------------------

    public function test_exchange_returns_a_working_token_for_a_fresh_code(): void
    {
        $this->fakeGoogle();
        $code = $this->completeCallback();

        $response = $this->postJson('/api/auth/social/exchange', [
            'code' => $code,
            'device_name' => 'phpunit',
        ]);

        $response->assertOk()
            ->assertJsonPath('token_type', 'Bearer')
            ->assertJsonPath('data.email', 'ada@example.test');

        $this->assertNotEmpty($response->json('access_token'));

        // Prove the token really works rather than merely that a row exists:
        // spend it against a protected endpoint.
        $token = $response->json('access_token');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/auth/profile')
            ->assertOk()
            ->assertJsonPath('data.email', 'ada@example.test');

        // And that the JWT it carries is bound to the provisioned user.
        $jti = $this->jtiFrom($token);
        $granted = Token::where('id', $jti)->first();
        $this->assertNotNull($granted, 'the exchange code must mint a real Passport token');
        $this->assertSame(
            User::where('email', 'ada@example.test')->value('id'),
            $granted->user_id
        );
    }

    public function test_an_exchange_code_is_single_use(): void
    {
        $this->fakeGoogle();
        $code = $this->completeCallback();

        $this->postJson('/api/auth/social/exchange', ['code' => $code])->assertOk();

        // The second attempt must fail even though the first succeeded.
        $this->postJson('/api/auth/social/exchange', ['code' => $code])->assertStatus(422);
    }

    public function test_an_expired_exchange_code_is_refused(): void
    {
        $this->fakeGoogle();
        $code = $this->completeCallback();

        SocialAuthCode::query()->update(['expires_at' => now()->subSecond()]);

        $this->postJson('/api/auth/social/exchange', ['code' => $code])->assertStatus(422);
    }

    public function test_a_concurrent_double_redemption_grants_exactly_one_token(): void
    {
        $this->fakeGoogle();
        $code = $this->completeCallback();

        $codes = app(SocialAuthCodes::class);

        $first = $codes->claim($code);
        $second = $codes->claim($code);

        $this->assertNotNull($first);
        $this->assertNull($second, 'a claimed code must not be claimable again');
    }

    public function test_exchange_requires_a_code(): void
    {
        $this->postJson('/api/auth/social/exchange', [])->assertStatus(422);
    }

    public function test_an_unknown_code_is_refused_with_a_generic_message(): void
    {
        $response = $this->postJson('/api/auth/social/exchange', ['code' => 'not-a-real-code']);

        $response->assertStatus(422);

        $this->assertStringNotContainsString('hash', strtolower($response->content()));
    }

    public function test_only_the_hash_of_an_exchange_code_is_stored(): void
    {
        $this->fakeGoogle();
        $code = $this->completeCallback();

        $stored = SocialAuthCode::firstOrFail();

        $this->assertNotSame($code, $stored->code_hash);
        $this->assertSame(hash('sha256', $code), $stored->code_hash);
    }

    public function test_the_exchange_code_is_not_serialised(): void
    {
        $this->fakeGoogle();
        $this->completeCallback();

        $stored = SocialAuthCode::firstOrFail();

        $this->assertArrayNotHasKey('code_hash', $stored->toArray());
        $this->assertStringNotContainsString($stored->code_hash, json_encode($stored->toArray()));
    }

    public function test_no_token_ever_appears_in_the_callback_redirect(): void
    {
        $this->fakeGoogle();
        $response = $this->getCallbackUrl();

        $location = (string) $response->headers->get('Location');

        $this->assertStringNotContainsString('access_token', $location);
        $this->assertStringNotContainsString('Bearer', $location);
        $this->assertStringNotContainsString('google-secret', $location);
    }

    /**
     * The web client is a page that reads `?code=` off this redirect and
     * redeems it. Pin the exact contract so renaming the landing path or the
     * parameter breaks a test here instead of silently 404ing the callback in
     * the browser.
     */
    public function test_the_success_redirect_points_at_the_web_landing_page_with_a_code(): void
    {
        config(['app.frontend_url' => self::FRONTEND]);

        $this->fakeGoogle();
        $response = $this->getCallbackUrl();

        $response->assertStatus(302);

        $location = (string) $response->headers->get('Location');

        $this->assertStringStartsWith(
            self::FRONTEND.'/auth/social/callback?',
            $location,
            'the callback must land on the web client, not the API host'
        );

        parse_str((string) parse_url($location, PHP_URL_QUERY), $query);

        $this->assertArrayHasKey('code', $query);
        $this->assertArrayHasKey('provider', $query);
        $this->assertSame('google', $query['provider']);
        $this->assertArrayHasKey('t', $query, 'a cache-busting nonce is expected');

        // The landing page must be told which provider it was, without being
        // told anything secret beyond the single-use code.
        $this->assertArrayNotHasKey('access_token', $query);
        $this->assertArrayNotHasKey('client_secret', $query);
    }

    /**
     * An unknown `client` must not be able to steer the redirect off the
     * configured frontend host.
     */
    public function test_the_redirect_ignores_an_unknown_client_parameter(): void
    {
        config(['app.frontend_url' => self::FRONTEND]);

        $this->fakeGoogle();

        $state = $this->stateFrom(
            $this->get('/api/auth/social/google/start?client=https://evil.test')
                ->headers->get('Location')
        );

        $location = (string) $this->get(
            '/api/auth/social/google/callback?code=auth-code&state='.urlencode($state)
                .'&client=https://evil.test'
        )->headers->get('Location');

        $this->assertStringStartsWith(self::FRONTEND.'/auth/social/callback?', $location);
    }

    // ------------------------------------------------------------------
    // callback hardening
    // ------------------------------------------------------------------

    public function test_a_callback_with_no_state_is_refused(): void
    {
        $this->fakeGoogle();

        $this->get('/api/auth/social/google/callback?code=abc')
            ->assertRedirectContains('error=generic');
    }

    public function test_a_state_minted_for_google_cannot_be_redeemed_at_apple(): void
    {
        $state = $this->stateFrom(
            $this->get('/api/auth/social/google/start')->headers->get('Location')
        );

        $this->get('/api/auth/social/apple/callback?code=abc&state='.urlencode($state))
            ->assertRedirectContains('error=generic');
    }

    public function test_a_tampered_state_is_refused(): void
    {
        $this->fakeGoogle();

        $this->get('/api/auth/social/google/callback?code=abc&state='.urlencode($this->corrupt(
            $this->stateFrom($this->get('/api/auth/social/google/start')->headers->get('Location')),
            10
        )))->assertRedirectContains('error=generic');

        $this->assertSame(0, User::count());
    }

    public function test_a_disabled_provider_cannot_be_used_at_the_callback(): void
    {
        $state = $this->stateFrom(
            $this->get('/api/auth/social/google/start')->headers->get('Location')
        );

        // Turned off after the state was minted.
        config(['social_auth.providers.google.enabled' => false]);

        $this->fakeGoogle();

        $this->get('/api/auth/social/google/callback?code=abc&state='.urlencode($state))
            ->assertRedirectContains('error=generic');

        $this->assertSame(0, User::count());
    }

    public function test_a_provider_error_redirects_without_touching_the_database(): void
    {
        $state = $this->stateFrom(
            $this->get('/api/auth/social/google/start')->headers->get('Location')
        );

        Http::fake([
            self::GOOGLE_JWKS => Http::response($this->jwks()),
            self::GOOGLE_TOKEN => Http::response(['error' => 'invalid_grant'], 400),
        ]);

        $this->get('/api/auth/social/google/callback?code=abc&state='.urlencode($state))
            ->assertRedirectContains('error=generic');

        $this->assertSame(0, User::count());
        $this->assertSame(0, SocialAuthCode::count());
    }

    public function test_the_failure_redirect_does_not_reveal_internal_detail(): void
    {
        $state = $this->stateFrom(
            $this->get('/api/auth/social/google/start')->headers->get('Location')
        );

        Http::fake([
            self::GOOGLE_JWKS => Http::response($this->jwks()),
            self::GOOGLE_TOKEN => Http::response([], 500),
        ]);

        $location = (string) $this->get(
            '/api/auth/social/google/callback?code=abc&state='.urlencode($state)
        )->headers->get('Location');

        // A 500 from the provider must not become a 500 page or leak the
        // provider response into the browser.
        $this->assertStringNotContainsString('500', $location);
        $this->assertStringNotContainsString('invalid_grant', $location);
        $this->assertStringNotContainsString(self::CLIENT_ID, $location);
        $this->assertStringContainsString('error=generic', $location);
    }

    // ------------------------------------------------------------------
    // helpers
    // ------------------------------------------------------------------

    private function passwordUser(string $email): User
    {
        $user = User::create([
            'first_name' => 'Ada',
            'last_name' => 'Lovelace',
            'email' => $email,
            'password' => Hash::make('Password123!'),
            'role_id' => $this->roleId,
        ]);

        // Not mass-assignable, which is the point: hasPassword() reads this
        // column, and only the flows that genuinely set a password may.
        $user->forceFill(['password_set_at' => now()])->save();

        $this->assertTrue($user->fresh()->hasPassword());

        return $user->fresh();
    }

    private function fakeGoogle(string $email = 'ada@example.test'): void
    {
        Http::fake([
            self::GOOGLE_JWKS => Http::response($this->jwks()),
            // A closure, not a prebuilt array: the nonce does not exist until
            // the start request has minted it, so the id_token has to be
            // signed lazily at request time.
            self::GOOGLE_TOKEN => fn () => Http::response([
                'access_token' => 'provider-access-token',
                'id_token' => $this->googleIdToken([
                    'sub' => 'google-sub-1',
                    'aud' => self::CLIENT_ID,
                    'iss' => 'https://accounts.google.com',
                    'email' => $email,
                    'email_verified' => true,
                    'nonce' => $this->nonce,
                ]),
                'token_type' => 'Bearer',
            ]),
            self::GOOGLE_USERINFO => Http::response([
                'sub' => 'google-sub-1',
                'email' => $email,
                'email_verified' => true,
                'given_name' => 'Ada',
                'family_name' => 'Lovelace',
            ]),
            '*' => Http::response([], 404),
        ]);
    }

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

    private function jwks(): array
    {
        return json_decode((string) file_get_contents(base_path('tests/Fixtures/jwks.json')), true);
    }

    private function startGoogle(string $query = ''): TestResponse
    {
        return $this->get('/api/auth/social/google/start'.$query);
    }

    private function getCallbackUrl(): TestResponse
    {
        $start = $this->startGoogle();
        $start->assertStatus(302);

        $state = $this->stateFrom($start->headers->get('Location'));

        return $this->get('/api/auth/social/google/callback?code=auth-code&state='.urlencode($state));
    }

    private function completeCallback(): string
    {
        $response = $this->getCallbackUrl();
        $response->assertStatus(302);

        parse_str((string) parse_url((string) $response->headers->get('Location'), PHP_URL_QUERY), $query);

        $this->assertArrayHasKey('code', $query, 'expected a one-time code');

        return (string) $query['code'];
    }

    private function stateFrom(string $location): string
    {
        parse_str((string) parse_url($location, PHP_URL_QUERY), $query);

        $state = (string) $query['state'];

        // Read the issued nonce so the fake provider can echo it, exactly as
        // Google does.
        $payload = json_decode(Crypt::decryptString($state), true);
        $this->nonce = is_array($payload) && is_string($payload['nonce'] ?? null)
            ? $payload['nonce']
            : null;

        return $state;
    }

    private function corrupt(string $state, int $offset): string
    {
        $raw = base64_decode(strtr($state, '-_', '+/'));
        $raw[$offset] = $raw[$offset] === 'a' ? 'b' : 'a';

        return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
    }

    private function jtiFrom(string $token): string
    {
        $parts = explode('.', $token);

        return (string) json_decode(
            base64_decode(strtr($parts[1], '-_', '+/')),
            true
        )['jti'];
    }
}
