<?php

namespace Tests\Feature;

use App\Models\ImpersonationAudit;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PassportClientSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Laravel\Passport\Passport;
use Laravel\Passport\Token;
use Tests\TestCase;

class ImpersonationAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([
            PassportClientSeeder::class,
            RolePermissionSeeder::class,
        ]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();

        parent::tearDown();
    }

    public function test_impersonation_requires_the_declared_permission(): void
    {
        $target = $this->userWithRole('user');

        foreach (['user', 'support', 'admin'] as $roleSlug) {
            $impersonator = $this->userWithRole($roleSlug);

            app('auth')->forgetGuards();
            Passport::actingAs($impersonator);

            $this->postJson("/api/admin/impersonate/{$target->id}")
                ->assertForbidden()
                ->assertJson(['message' => 'Unauthorized']);
        }

        $this->assertDatabaseCount('impersonation_audits', 0);
        $this->assertDatabaseCount('oauth_access_tokens', 0);
    }

    public function test_authorized_impersonation_creates_a_queryable_audit_without_sensitive_log_data(): void
    {
        Carbon::setTestNow('2026-09-25 12:00:00');
        Log::spy();

        $impersonator = $this->userWithRole('super_admin');
        $target = $this->userWithRole('admin');
        $expiresAt = now()->addHours(4);

        $this->assertTrue($impersonator->hasPermission('users.impersonate_admin'));
        $this->assertFalse($target->hasPermission('users.impersonate_admin'));

        Passport::actingAs($impersonator);

        $response = $this->postJson("/api/admin/impersonate/{$target->id}")
            ->assertOk()
            ->assertJson([
                'message' => 'Impersonating user',
                'expires_at' => $expiresAt->toIso8601String(),
                'user' => [
                    'id' => $target->id,
                    'role' => 'admin',
                ],
            ]);

        $audit = ImpersonationAudit::query()->sole();
        $token = Token::query()->findOrFail($audit->access_token_id);

        $this->assertSame($impersonator->id, $audit->impersonator_id);
        $this->assertSame($target->id, $audit->target_user_id);
        $this->assertTrue($audit->expires_at->equalTo($expiresAt));
        $this->assertArrayNotHasKey('impersonator_email', $audit->getAttributes());
        $this->assertArrayNotHasKey('target_email', $audit->getAttributes());
        $this->assertArrayNotHasKey('access_token', $audit->getAttributes());
        $this->assertSame('impersonation_token', $token->name);
        $this->assertFalse($token->revoked);
        $this->assertTrue($token->expires_at->equalTo($expiresAt));
        $this->assertNotSame('', $response->json('token'));

        Log::shouldHaveReceived('info')
            ->once()
            ->with('User impersonated', \Mockery::on(
                fn (array $context): bool => $context === [
                    'audit_id' => $audit->id,
                    'impersonator_id' => $impersonator->id,
                    'target_user_id' => $target->id,
                ]
            ));
    }

    public function test_self_and_equal_role_targets_are_rejected(): void
    {
        $impersonator = $this->userWithRole('super_admin');
        $otherSuperAdmin = $this->userWithRole('super_admin');

        Passport::actingAs($impersonator);

        $this->postJson("/api/admin/impersonate/{$impersonator->id}")
            ->assertForbidden()
            ->assertJson(['message' => 'You cannot impersonate yourself.']);

        $this->postJson("/api/admin/impersonate/{$otherSuperAdmin->id}")
            ->assertForbidden()
            ->assertJson([
                'message' => 'You cannot impersonate a user with an equal or higher role.',
            ]);

        $this->assertDatabaseCount('impersonation_audits', 0);
        $this->assertDatabaseCount('oauth_access_tokens', 0);
    }

    public function test_impersonation_token_has_a_four_hour_jwt_and_database_expiration(): void
    {
        $impersonator = $this->userWithRole('super_admin');
        $target = $this->userWithRole('user');

        Passport::actingAs($impersonator);

        $token = $this->postJson("/api/admin/impersonate/{$target->id}")
            ->assertOk()
            ->json('token');

        $storedToken = Token::query()->findOrFail($this->soleAuditTokenId());
        $jwtExpiration = $this->jwtExpiration($token);

        $this->assertEqualsWithDelta(
            now()->addHours(4)->timestamp,
            $jwtExpiration->timestamp,
            2
        );
        $this->assertEqualsWithDelta(
            $jwtExpiration->timestamp,
            $storedToken->expires_at->timestamp,
            2
        );

        app('auth')->forgetGuards();
        $this->withToken($token)
            ->getJson('/api/auth/profile')
            ->assertOk()
            ->assertJsonPath('data.id', $target->id);

        $this->assertFalse($storedToken->fresh()->revoked);
    }

    public function test_impersonation_token_can_be_revoked(): void
    {
        $impersonator = $this->userWithRole('super_admin');
        $target = $this->userWithRole('user');

        Passport::actingAs($impersonator);

        $token = $this->postJson("/api/admin/impersonate/{$target->id}")
            ->assertOk()
            ->json('token');

        app('auth')->forgetGuards();
        $this->withToken($token)
            ->postJson('/api/auth/logout')
            ->assertOk();

        $this->assertTrue(Token::query()->findOrFail($this->soleAuditTokenId())->revoked);

        app('auth')->forgetGuards();
        $this->withToken($token)
            ->getJson('/api/auth/profile')
            ->assertUnauthorized();
    }

    public function test_normal_login_remains_unaffected(): void
    {
        $role = Role::query()->where('slug', 'user')->firstOrFail();
        $user = User::factory()->create([
            'role_id' => $role->id,
            'password' => Hash::make('password'),
        ]);

        $response = $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password',
            'device_name' => 'browser',
        ])->assertOk()
            ->assertJsonPath('token_type', 'Bearer')
            ->assertJsonPath('data.id', $user->id);

        $token = Token::query()->where('name', 'browser')->sole();

        $this->assertFalse($token->revoked);
        $this->assertDatabaseCount('impersonation_audits', 0);

        app('auth')->forgetGuards();
        $this->withToken($response->json('access_token'))
            ->getJson('/api/auth/profile')
            ->assertOk()
            ->assertJsonPath('data.id', $user->id);
    }

    private function userWithRole(string $roleSlug): User
    {
        $role = Role::query()->where('slug', $roleSlug)->firstOrFail();

        return User::factory()
            ->create(['role_id' => $role->id])
            ->load('role.permissions');
    }

    private function jwtExpiration(string $token): Carbon
    {
        $payload = explode('.', $token)[1];
        $payload .= str_repeat('=', (4 - strlen($payload) % 4) % 4);
        $decoded = base64_decode(strtr($payload, '-_', '+/'), true);
        $claims = json_decode($decoded, true, flags: JSON_THROW_ON_ERROR);

        return Carbon::createFromTimestamp($claims['exp']);
    }

    private function soleAuditTokenId(): string
    {
        return ImpersonationAudit::query()->sole()->access_token_id;
    }
}
