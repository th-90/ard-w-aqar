<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\SocialAccount;
use App\Models\User;
use Firebase\JWT\JWT;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Laravel\Passport\ClientRepository;
use Tests\TestCase;

/**
 * Set-password for social-only accounts (P4 10.5).
 *
 * The account under test is built by driving the real provider sign-in, so
 * these tests start from an account that genuinely has an unguessable password
 * and no password of its own.
 */
class SetPasswordTest extends TestCase
{
    use RefreshDatabase;

    private const REDIRECT = 'https://api.example.test/api/auth/social/google/callback';

    private const CLIENT_ID = 'test-client-id.apps.googleusercontent.com';

    // ------------------------------------------------------------------
    // The happy path
    // ------------------------------------------------------------------

    public function test_a_social_only_account_can_choose_a_password(): void
    {
        $user = $this->socialOnlyUser();

        $this->assertFalse($user->hasPassword());

        $this->actingAs($user, 'api')
            ->postJson('/api/auth/password/set', [
                'password' => 'Str0ng&Passw0rd',
                'password_confirmation' => 'Str0ng&Passw0rd',
            ])
            ->assertOk()
            ->assertJsonPath('requires_reauthentication', true);

        $user->refresh();

        $this->assertTrue($user->hasPassword(), 'the account now owns a password');
        $this->assertNotNull($user->password_set_at);
        $this->assertTrue(Hash::check('Str0ng&Passw0rd', $user->password));
    }

    public function test_the_new_password_is_stored_hashed(): void
    {
        $user = $this->socialOnlyUser();

        $this->actingAs($user, 'api')->postJson('/api/auth/password/set', [
            'password' => 'Str0ng&Passw0rd',
            'password_confirmation' => 'Str0ng&Passw0rd',
        ])->assertOk();

        $stored = $user->fresh()->password;

        $this->assertStringStartsWith('$2y$', $stored, 'must be hashed, never plaintext');
        $this->assertNotSame('Str0ng&Passw0rd', $stored);
    }

    public function test_the_new_password_actually_works_for_a_real_login(): void
    {
        $user = $this->socialOnlyUser();

        $this->actingAs($user, 'api')->postJson('/api/auth/password/set', [
            'password' => 'Str0ng&Passw0rd',
            'password_confirmation' => 'Str0ng&Passw0rd',
        ])->assertOk();

        // Prove it end to end through the real login endpoint, rather than
        // asserting the hash matches.
        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'Str0ng&Passw0rd',
            'device_name' => 'phpunit',
        ])->assertOk()->assertJsonPath('data.has_password', true);
    }

    // ------------------------------------------------------------------
    // It must not become a password-change endpoint
    // ------------------------------------------------------------------

    public function test_an_account_that_already_has_a_password_is_refused(): void
    {
        // UserFactory's default password is literally 'password'.
        $user = User::factory()->create();

        $this->actingAs($user, 'api')
            ->postJson('/api/auth/password/set', [
                'password' => 'An0ther&Passw0rd',
                'password_confirmation' => 'An0ther&Passw0rd',
            ])
            ->assertStatus(422)
            ->assertJsonPath('message', 'This account already has a password. Please use the password reset flow instead.');

        // The original password still works...
        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password',
            'device_name' => 'phpunit',
        ])->assertOk();

        // ...and the rejected one never took effect.
        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'An0ther&Passw0rd',
            'device_name' => 'phpunit',
        ])->assertStatus(401);
    }

    public function test_an_ordinary_account_cannot_have_its_password_replaced_without_the_old_one(): void
    {
        $user = User::factory()->create(['password' => Hash::make('Orig1nal&Pass')]);

        $this->actingAs($user, 'api')->postJson('/api/auth/password/set', [
            'password' => 'St0len&Passw0rd',
            'password_confirmation' => 'St0len&Passw0rd',
        ])->assertStatus(422);

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'Orig1nal&Pass',
            'device_name' => 'phpunit',
        ])->assertOk();
    }

    // ------------------------------------------------------------------
    // Authentication and validation
    // ------------------------------------------------------------------

    public function test_it_requires_authentication(): void
    {
        $this->postJson('/api/auth/password/set', [
            'password' => 'Str0ng&Passw0rd',
            'password_confirmation' => 'Str0ng&Passw0rd',
        ])->assertStatus(401);
    }

    public function test_a_weak_password_is_refused(): void
    {
        $user = $this->socialOnlyUser();

        // Each of these fails the registration rule set: too short, no upper,
        // no lower, no digit, no symbol.
        foreach (['Sh1!a', 'alllowercase1!', 'ALLUPPERCASE1!', 'NoDigits!!', 'NoSymbols123'] as $weak) {
            $this->actingAs($user, 'api')->postJson('/api/auth/password/set', [
                'password' => $weak,
                'password_confirmation' => $weak,
            ])->assertStatus(422);
        }

        $this->assertFalse($user->fresh()->hasPassword(), 'no weak password may be accepted');
    }

    public function test_the_confirmation_must_match(): void
    {
        $user = $this->socialOnlyUser();

        $this->actingAs($user, 'api')->postJson('/api/auth/password/set', [
            'password' => 'Str0ng&Passw0rd',
            'password_confirmation' => 'Different&Passw0rd',
        ])->assertStatus(422)
            ->assertJsonValidationErrors('password');

        $this->assertFalse($user->fresh()->hasPassword());
    }

    public function test_a_missing_password_is_refused(): void
    {
        $user = $this->socialOnlyUser();

        $this->actingAs($user, 'api')
            ->postJson('/api/auth/password/set', [])
            ->assertStatus(422)
            ->assertJsonValidationErrors('password');
    }

    // ------------------------------------------------------------------
    // Session handling
    // ------------------------------------------------------------------

    public function test_every_existing_token_is_revoked(): void
    {
        $user = $this->socialOnlyUser();

        // Two live sessions before the change.
        $first = $user->createToken('device-a')->accessToken;
        $second = $user->createToken('device-b')->accessToken;

        $this->actingAs($user, 'api')->postJson('/api/auth/password/set', [
            'password' => 'Str0ng&Passw0rd',
            'password_confirmation' => 'Str0ng&Passw0rd',
        ])->assertOk();

        // actingAs() stays in force for the rest of the test and would
        // short-circuit the bearer check, so drop it and speak HTTP properly.
        $this->app['auth']->forgetGuards();

        // The new password is the only outstanding credential.
        $this->withHeader('Authorization', 'Bearer '.$first)
            ->getJson('/api/auth/profile')
            ->assertStatus(401);

        $this->withHeader('Authorization', 'Bearer '.$second)
            ->getJson('/api/auth/profile')
            ->assertStatus(401);
    }

    // ------------------------------------------------------------------
    // Exposure
    // ------------------------------------------------------------------

    public function test_has_password_is_visible_to_the_account_holder(): void
    {
        $user = $this->socialOnlyUser();

        $this->actingAs($user, 'api')
            ->getJson('/api/auth/profile')
            ->assertOk()
            ->assertJsonPath('data.has_password', false);
    }

    public function test_the_public_listings_endpoint_does_not_leak_the_password_flag(): void
    {
        $user = $this->socialOnlyUser();

        // Without a listing there is no `host` object to inspect and the
        // assertions below would pass against an empty body.
        $this->giveListing($user);

        // The genuinely public surface: /listings is unauthenticated and
        // embeds each listing's owner as a nested `host`.
        $response = $this->getJson('/api/users/'.$user->id.'/listings')->assertOk();

        $body = $response->content();

        $this->assertNotEmpty($response->json('data'), 'guard: there must be a listing to inspect');
        $this->assertArrayHasKey('host', $response->json('data.0'));

        // None of these may appear anywhere in an anonymous read. Asserted on
        // the serialised body rather than a nested key, because the earlier
        // version of this test read a path that does not exist on this
        // response and so passed without proving anything.
        $this->assertStringNotContainsString('has_password', $body);
        $this->assertStringNotContainsString('linked_providers', $body);
        $this->assertStringNotContainsString('password_set_at', $body);
    }

    public function test_a_linked_provider_is_visible_to_its_owner_and_to_no_one_else(): void
    {
        $user = $this->socialOnlyUser();

        // The public endpoint 404s for an account with nothing to show, which
        // would make every assertion below pass against an empty body.
        $this->giveListing($user);

        // The account was built by driving the real provider sign-in, so it
        // has exactly one connected provider.
        $mine = $this->actingAs($user, 'api')
            ->getJson('/api/auth/profile')
            ->assertOk()
            ->json('data');

        $this->assertSame(['google'], $mine['linked_providers']);

        // A third party, signed in, must not learn which providers this
        // account has connected. This has to be the /profile shape, which is
        // {user, stats} and does carry the gated fields; /listings returns a
        // list, so reading data.user.* from it proves nothing.
        $other = User::factory()->create();

        $theirs = $this->actingAs($other, 'api')
            ->getJson('/api/users/'.$user->id.'/profile')
            ->assertOk()
            ->json();

        $this->assertArrayHasKey('user', $theirs['data'], 'guard: wrong response shape');

        $seen = $theirs['data']['user'];

        // array_key_exists, not ??: the coalesce operator reports a null value
        // as absent, which would make a correctly-redacted field look missing
        // and hide the difference between the two.
        foreach (['linked_providers', 'has_password'] as $field) {
            $this->assertTrue(
                array_key_exists($field, $seen),
                "expected {$field} to be present-but-null, not absent"
            );
            $this->assertNull(
                $seen[$field],
                "another account can read {$field} on someone else's profile"
            );
        }

        // And an anonymous read of the public listings body says nothing
        // either, because `host` is a fixed whitelist.
        $public = $this->getJson('/api/users/'.$user->id.'/listings')->assertOk()->content();

        $this->assertStringNotContainsString('linked_providers', $public);
        $this->assertStringNotContainsString('google', $public, 'the provider itself leaked');
    }

    public function test_another_signed_in_user_does_not_see_the_password_flag(): void
    {
        $owner = $this->socialOnlyUser();

        // /users/{id}/profile 404s for an account with no listings and no
        // completed bookings, which is the correct behaviour, so give the
        // owner something to make the profile viewable at all.
        $this->giveListing($owner);

        $other = User::factory()->create();

        $this->actingAs($other, 'api')
            ->getJson('/api/users/'.$owner->id.'/profile')
            ->assertOk();

        $body = $this->getJson('/api/users/'.$owner->id.'/profile')->json();

        $this->assertContains(
            data_get($body, 'data.user.has_password', '<absent>'),
            [null, '<absent>'],
            'a third party can see whether this account has a password'
        );

        // The owner, by contrast, must see the real value.
        $this->actingAs($owner, 'api')
            ->getJson('/api/auth/profile')
            ->assertOk()
            ->assertJsonPath('data.has_password', false);
    }

    /**
     * The smallest thing that makes an account publicly visible. There is no
     * factory for listings, so insert the minimum the column set requires.
     */
    private function giveListing(User $owner): void
    {
        DB::table('sales')->insert([
            'user_id' => $owner->id,
            'type' => 'apartment',
            'name' => 'A listing',
            'location' => 'Amman',
            'address' => 'Amman',
            'latitude' => 31.9,
            'longitude' => 35.9,
            'price' => 10,
            'area' => 100,
            'bedrooms' => 2,
            'bathrooms' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    // ------------------------------------------------------------------
    // helpers
    // ------------------------------------------------------------------

    /**
     * A genuine social-only account: created by driving the real provider
     * sign-in, so it has an unguessable password and no password of its own.
     */
    private function socialOnlyUser(): User
    {
        config([
            'social_auth.enabled' => true,
            'social_auth.providers.google' => [
                'enabled' => true,
                'client_id' => self::CLIENT_ID,
                'client_secret' => 'google-secret',
                'redirect' => self::REDIRECT,
            ],
        ]);

        $this->fakeGoogle();

        $start = $this->get('/api/auth/social/google/start');
        $state = $this->stateFrom($start->headers->get('Location'));

        $callback = $this->get('/api/auth/social/google/callback?code=auth-code&state='.urlencode($state));
        parse_str((string) parse_url((string) $callback->headers->get('Location'), PHP_URL_QUERY), $query);

        $this->postJson('/api/auth/social/exchange', ['code' => $query['code']])->assertOk();

        $user = User::where('email', 'ada@example.test')->firstOrFail();

        $this->assertFalse($user->hasPassword());
        $this->assertSame(1, SocialAccount::where('user_id', $user->id)->count());

        return $user;
    }

    private function stateFrom(string $location): string
    {
        parse_str((string) parse_url($location, PHP_URL_QUERY), $query);
        $state = (string) $query['state'];

        $payload = json_decode(Crypt::decryptString($state), true);
        $this->nonce = is_string($payload['nonce'] ?? null) ? $payload['nonce'] : null;

        return $state;
    }

    private ?string $nonce = null;

    protected function setUp(): void
    {
        parent::setUp();

        // User::factory() writes role_id, so the base role must exist.
        Role::create(['name' => 'User', 'slug' => 'user']);

        // socialOnlyUser() redeems a real exchange code, which mints a token.
        app(ClientRepository::class)
            ->createPersonalAccessGrantClient('Set Password Test Client');
    }

    private function fakeGoogle(): void
    {
        Http::fake([
            'https://oauth2.googleapis.com/token' => fn () => Http::response([
                'access_token' => 'provider-access-token',
                'token_type' => 'Bearer',
                'id_token' => JWT::encode([
                    'iss' => 'https://accounts.google.com',
                    'aud' => self::CLIENT_ID,
                    'sub' => 'google-sub-1',
                    'email' => 'ada@example.test',
                    'email_verified' => true,
                    'nonce' => $this->nonce,
                    'iat' => time(),
                    'exp' => time() + 3600,
                ], (string) file_get_contents(base_path('tests/Fixtures/jwks_test.pem')), 'RS256', 'test-key-1'),
            ]),
            'https://openidconnect.googleapis.com/v1/userinfo' => Http::response([
                'sub' => 'google-sub-1',
                'email' => 'ada@example.test',
                'email_verified' => true,
                'given_name' => 'Ada',
                'family_name' => 'Lovelace',
            ]),
            'https://www.googleapis.com/oauth2/v3/certs' => Http::response(
                json_decode((string) file_get_contents(base_path('tests/Fixtures/jwks.json')), true)
            ),
            '*' => Http::response([], 404),
        ]);
    }
}
