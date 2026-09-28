<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\SocialAccount;
use App\Models\User;
use App\Support\SocialAuth;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class SocialAuthConfigTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['social_auth.enabled' => false]);
    }

    protected function tearDown(): void
    {
        config([
            'social_auth.enabled' => env('SOCIAL_AUTH_ENABLED', false),
            'social_auth.providers' => config('social_auth.providers'),
        ]);

        parent::tearDown();
    }

    // ------------------------------------------------------------------
    // 10.1 data model
    // ------------------------------------------------------------------

    public function test_social_accounts_table_has_the_expected_shape(): void
    {
        $this->assertTrue(Schema::hasTable('social_accounts'));
        $this->assertTrue(Schema::hasColumns('social_accounts', [
            'id',
            'user_id',
            'provider',
            'provider_user_id',
            'avatar',
            'created_at',
            'updated_at',
        ]));
    }

    public function test_social_accounts_never_stores_provider_tokens(): void
    {
        // The design decision is that no access/refresh/id token is persisted,
        // so the table must not even grow columns to hold one.
        $columns = Schema::getColumnListing('social_accounts');

        foreach (['access_token', 'refresh_token', 'id_token', 'token', 'secret'] as $forbidden) {
            $this->assertNotContains($forbidden, $columns);
        }
    }

    public function test_provider_and_provider_user_id_are_unique_together(): void
    {
        $user = $this->user();
        SocialAccount::create([
            'user_id' => $user->id,
            'provider' => 'google',
            'provider_user_id' => 'sub-123',
        ]);

        $this->expectException(QueryException::class);

        SocialAccount::create([
            'user_id' => $this->user()->id,
            'provider' => 'google',
            'provider_user_id' => 'sub-123',
        ]);
    }

    public function test_the_same_provider_subject_may_exist_on_different_providers(): void
    {
        $user = $this->user();

        SocialAccount::create([
            'user_id' => $user->id,
            'provider' => 'google',
            'provider_user_id' => 'shared-sub',
        ]);

        SocialAccount::create([
            'user_id' => $user->id,
            'provider' => 'apple',
            'provider_user_id' => 'shared-sub',
        ]);

        $this->assertSame(2, $user->socialAccounts()->count());
    }

    public function test_deleting_a_user_removes_their_linked_providers(): void
    {
        $user = $this->user();
        SocialAccount::create([
            'user_id' => $user->id,
            'provider' => 'google',
            'provider_user_id' => 'sub-cascade',
        ]);

        $user->delete();

        $this->assertDatabaseMissing('social_accounts', [
            'user_id' => $user->id,
        ]);
    }

    public function test_provider_user_id_is_trimmed_so_one_person_cannot_split_across_rows(): void
    {
        $user = $this->user();

        $account = SocialAccount::create([
            'user_id' => $user->id,
            'provider' => 'google',
            'provider_user_id' => '  sub-trim  ',
        ]);

        $this->assertSame('sub-trim', $account->provider_user_id);
    }

    public function test_provider_user_id_is_required(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        SocialAccount::create([
            'user_id' => $this->user()->id,
            'provider' => 'google',
            'provider_user_id' => '   ',
        ]);
    }

    public function test_unsupported_provider_is_rejected_by_the_model(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        SocialAccount::create([
            'user_id' => $this->user()->id,
            'provider' => 'my-evil-provider',
            'provider_user_id' => 'sub-x',
        ]);
    }

    public function test_avatar_must_be_an_http_url(): void
    {
        $user = $this->user();

        $this->expectException(\InvalidArgumentException::class);

        SocialAccount::create([
            'user_id' => $user->id,
            'provider' => 'google',
            'provider_user_id' => 'sub-avatar',
            // A scheme-relative or javascript: value must never be storable,
            // because clients render this URL.
            'avatar' => 'javascript:alert(1)',
        ]);
    }

    public function test_avatar_accepts_https_and_defaults_to_null(): void
    {
        $user = $this->user();

        $account = SocialAccount::create([
            'user_id' => $user->id,
            'provider' => 'google',
            'provider_user_id' => 'sub-ok',
            'avatar' => 'https://lh3.googleusercontent.com/a/abc',
        ]);

        $this->assertSame('https://lh3.googleusercontent.com/a/abc', $account->avatar);

        $bare = SocialAccount::create([
            'user_id' => $user->id,
            'provider' => 'apple',
            'provider_user_id' => 'sub-bare',
        ]);

        $this->assertNull($bare->avatar);
    }

    public function test_user_reports_whether_it_has_a_password_of_its_own(): void
    {
        $passwordUser = $this->user();
        $this->assertTrue($passwordUser->hasPassword());

        // A social-only account still stores an unguessable placeholder
        // password, so the column is non-null; password_set_at is what marks
        // the difference.
        $socialOnly = User::factory()->socialOnly()->create([
            'role_id' => Role::where('slug', 'user')->value('id'),
        ]);

        $this->assertNotNull($socialOnly->password);
        $this->assertFalse($socialOnly->hasPassword());
    }

    public function test_password_set_at_is_not_mass_assignable(): void
    {
        $user = User::create([
            'first_name' => 'Mass',
            'last_name' => 'Assign',
            'phone_number' => '+15550001111',
            'country' => 'US',
            'email' => 'mass@awa.test',
            'password' => 'Password123!',
        ]);

        $this->assertNull($user->password_set_at);
    }

    public function test_existing_accounts_are_backfilled_with_password_set_at(): void
    {
        // Simulates the migration backfill: an account created before the
        // column existed must not look like a social-only account.
        $user = $this->user();
        DB::table('users')->where('id', $user->id)->update([
            'password_set_at' => DB::raw('COALESCE(created_at, CURRENT_TIMESTAMP)'),
        ]);

        $this->assertTrue($user->fresh()->hasPassword());
    }

    // ------------------------------------------------------------------
    // 10.2 provider config + feature flag
    // ------------------------------------------------------------------

    public function test_social_auth_is_disabled_by_default(): void
    {
        $this->assertFalse(config('social_auth.enabled'));
    }

    public function test_no_social_credentials_are_configured_out_of_the_box(): void
    {
        foreach (config('social_auth.providers') as $slug => $provider) {
            $this->assertFalse((bool) $provider['enabled'], "{$slug} should default to disabled");
            $this->assertTrue(
                empty($provider['client_id']) && empty($provider['client_secret']),
                "{$slug} must not ship with credentials"
            );
        }
    }

    public function test_the_committed_env_example_ships_no_real_social_credentials(): void
    {
        // The check above reads runtime config, which phpunit.xml pins, so on
        // its own it cannot catch a secret committed to the repo — it would
        // only be confirming phpunit.xml. This reads the file that actually
        // ships, which is the thing that gets committed by accident.
        $contents = (string) file_get_contents(base_path('.env.example'));

        foreach (['SOCIAL_AUTH_GOOGLE_CLIENT_ID', 'SOCIAL_AUTH_GOOGLE_CLIENT_SECRET', 'SOCIAL_AUTH_APPLE_CLIENT_ID', 'SOCIAL_AUTH_APPLE_TEAM_ID', 'SOCIAL_AUTH_APPLE_KEY_ID', 'SOCIAL_AUTH_APPLE_PRIVATE_KEY'] as $key) {
            $this->assertSame(
                1,
                preg_match("/^{$key}=(.*)$/m", $contents, $m),
                ".env.example should define {$key}"
            );
            $this->assertSame(
                '',
                trim($m[1], "\"'"),
                ".env.example must not ship a value for {$key} — it is the file people copy"
            );
        }
    }

    public function test_config_declares_exactly_google_and_apple(): void
    {
        $this->assertSame(['google', 'apple'], SocialAuth::providers());
    }

    public function test_no_provider_is_ready_while_the_master_switch_is_off(): void
    {
        $this->configureProvider('google');

        $this->assertFalse(SocialAuth::enabled());
        $this->assertFalse(SocialAuth::isReady('google'));
        $this->assertSame([], SocialAuth::readyProviders());
    }

    public function test_no_provider_is_ready_while_its_own_switch_is_off(): void
    {
        config(['social_auth.enabled' => true]);
        config(['social_auth.providers.google.enabled' => false]);
        config([
            'social_auth.providers.google.client_id' => 'id',
            'social_auth.providers.google.client_secret' => 'secret',
            'social_auth.providers.google.redirect' => 'https://example.test/cb',
        ]);

        $this->assertFalse(SocialAuth::isReady('google'));
    }

    public function test_a_fully_configured_provider_becomes_ready(): void
    {
        config(['social_auth.enabled' => true]);
        $this->configureProvider('google');

        $this->assertTrue(SocialAuth::isReady('google'));
        $this->assertSame(['google'], SocialAuth::readyProviders());
    }

    public function test_a_provider_missing_any_credential_is_not_ready(): void
    {
        config(['social_auth.enabled' => true]);
        $this->configureProvider('google');

        config(['social_auth.providers.google.client_secret' => '   ']);

        $this->assertFalse(SocialAuth::isReady('google'));
    }

    public function test_apple_requires_its_signing_key_material(): void
    {
        config(['social_auth.enabled' => true]);
        $this->configureProvider('apple');

        $this->assertFalse(SocialAuth::isReady('apple'));

        config([
            'social_auth.providers.apple.team_id' => 'TEAM123',
            'social_auth.providers.apple.key_id' => 'KEY123',
            'social_auth.providers.apple.private_key' => '-----BEGIN PRIVATE KEY-----',
        ]);

        $this->assertTrue(SocialAuth::isReady('apple'));
    }

    public function test_unknown_providers_are_never_ready(): void
    {
        config(['social_auth.enabled' => true]);

        $this->assertFalse(SocialAuth::supports('facebook'));
        $this->assertFalse(SocialAuth::isReady('facebook'));
        $this->assertFalse(SocialAuth::isReady(''));
    }

    private function configureProvider(string $slug): void
    {
        config([
            "social_auth.providers.{$slug}.enabled" => true,
            "social_auth.providers.{$slug}.client_id" => 'test-client-id',
            "social_auth.providers.{$slug}.client_secret" => 'test-client-secret',
            "social_auth.providers.{$slug}.redirect" => 'https://example.test/callback',
        ]);
    }

    private function user(): User
    {
        return User::factory()->create([
            'role_id' => Role::where('slug', 'user')->value('id'),
        ]);
    }
}
