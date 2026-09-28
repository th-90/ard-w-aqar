<?php

namespace Tests\Feature;

use App\Models\EmailVerificationToken;
use App\Models\Role;
use App\Models\User;
use App\Notifications\VerifyEmailNotification;
use Database\Seeders\PassportClientSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use Laravel\Passport\Passport;
use Laravel\Passport\Token;
use Tests\TestCase;

class AccountSecurityTest extends TestCase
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

    public function test_duplicate_phone_returns_a_generic_message_without_revealing_the_owner(): void
    {
        $owner = $this->userWithVerifiedEmail(['phone_number' => '+962791234567']);
        $attacker = $this->userWithVerifiedEmail(['phone_number' => '+962799999999']);

        Passport::actingAs($attacker);

        $response = $this->putJson('/api/auth/profile', ['phone_number' => $owner->phone_number]);

        $response->assertStatus(422)
            ->assertJsonPath('errors.phone_number.0', 'Unable to update your profile with the provided details.');

        $body = $response->getContent();

        $this->assertStringNotContainsString('already in use', $body);
        $this->assertStringNotContainsString($owner->phone_number, $body);
        $this->assertStringNotContainsString('taken', $body);
        $this->assertStringNotContainsString('unique', $body);
    }

    public function test_duplicate_phone_audit_log_records_a_fingerprint_and_never_the_raw_number(): void
    {
        $owner = $this->userWithVerifiedEmail(['phone_number' => '+962791234567']);
        $attacker = $this->userWithVerifiedEmail(['phone_number' => '+962799999999']);

        $captured = [];
        Log::listen(function ($message) use (&$captured): void {
            $captured[] = $message;
        });

        Passport::actingAs($attacker);

        $this->putJson('/api/auth/profile', ['phone_number' => $owner->phone_number])
            ->assertStatus(422);

        $warning = null;

        foreach ($captured as $message) {
            if ($message->level === 'warning' && str_contains($message->message, 'phone number')) {
                $warning = $message;
                break;
            }
        }

        $this->assertNotNull($warning, 'Expected a warning to be logged for the rejected phone number.');
        $this->assertSame('Profile update rejected a phone number.', $warning->message);
        $this->assertSame(hash('sha256', $owner->phone_number), $warning->context['phone_fingerprint']);
        $this->assertSame($attacker->id, $warning->context['user_id']);
        $this->assertArrayNotHasKey('phone_number', $warning->context);
    }

    public function test_profile_update_is_rate_limited(): void
    {
        $user = $this->userWithVerifiedEmail();

        Passport::actingAs($user);

        for ($i = 0; $i < 10; $i++) {
            $this->putJson('/api/auth/profile', ['country' => 'Jordan'])->assertOk();
        }

        $this->putJson('/api/auth/profile', ['country' => 'Jordan'])
            ->assertStatus(429);
    }

    public function test_verification_link_stores_only_a_hash_and_consumes_the_token_once(): void
    {
        Notification::fake();

        $user = $this->userWithVerifiedEmail();
        $user->forceFill(['email_verified_at' => null])->save();

        $url = $this->requestVerificationLink($user);

        $record = EmailVerificationToken::query()->where('user_id', $user->id)->sole();
        $plainToken = $this->plainTokenFromUrl($url);

        $this->assertSame(64, strlen($record->token_hash));
        $this->assertTrue(ctype_xdigit($record->token_hash));
        $this->assertNotSame($plainToken, $record->token_hash, 'Plaintext token must never be stored.');
        $this->assertSame(hash('sha256', $plainToken), $record->token_hash);

        $this->getJson($url)
            ->assertOk()
            ->assertJsonPath('message', 'Email address verified successfully.');

        $this->assertNotNull($user->fresh()->email_verified_at);
        $this->assertDatabaseCount('email_verification_tokens', 0);

        // The same link must not work twice, even with a valid signature.
        $this->getJson($url)
            ->assertStatus(422)
            ->assertJsonPath('message', 'This verification link is invalid or has expired.');
    }

    public function test_verification_link_rejects_expired_tokens_and_forged_signatures(): void
    {
        Notification::fake();

        $user = $this->userWithVerifiedEmail();
        $user->forceFill(['email_verified_at' => null])->save();

        $url = $this->requestVerificationLink($user);
        $plainToken = $this->plainTokenFromUrl($url);

        // An expired signature is rejected by the signed middleware.
        Carbon::setTestNow(now()->addMinutes((int) config('auth.verification.expire') + 5));

        $this->getJson($url)->assertStatus(403);

        $this->assertNull($user->fresh()->email_verified_at);

        // A stale token record is rejected even when the signature is valid.
        Carbon::setTestNow();

        EmailVerificationToken::query()->sole()->forceFill([
            'expires_at' => now()->subMinute(),
        ])->save();

        $this->getJson($url)->assertStatus(422)
            ->assertJsonPath('message', 'This verification link is invalid or has expired.');

        $this->assertNull($user->fresh()->email_verified_at);

        // A tampered signature is rejected outright.
        $this->getJson('/api/auth/email/verify/'.$plainToken.'?signature=forged&expires=9999999999')
            ->assertStatus(403);
    }

    public function test_password_forgot_returns_an_identical_response_for_unknown_emails(): void
    {
        Notification::fake();

        $known = $this->userWithVerifiedEmail();
        $unknown = 'nobody-'.uniqid().'@example.test';

        $knownResponse = $this->postJson('/api/auth/password/forgot', ['email' => $known->email]);
        $unknownResponse = $this->postJson('/api/auth/password/forgot', ['email' => $unknown]);

        $knownResponse->assertStatus(202);
        $unknownResponse->assertStatus(202);

        $this->assertSame(
            $knownResponse->json(),
            $unknownResponse->json(),
            'Password reset responses must be indistinguishable to prevent account enumeration.'
        );

        Notification::assertSentToTimes($known, ResetPassword::class, 1);
        $this->assertSame(
            1,
            count(Notification::sentNotifications()),
            'No reset notification may be sent for an unknown email address.'
        );
    }

    public function test_password_reset_changes_the_password_and_revokes_every_active_token(): void
    {
        Notification::fake();

        $user = $this->userWithVerifiedEmail();
        $oldHash = $user->password;

        $this->login($user, 'first-device');
        $this->login($user, 'second-device');
        $this->login($user, 'third-device');

        $issued = Token::query()->where('user_id', $user->id)->get();
        $this->assertCount(3, $issued);

        Token::query()
            ->where('name', 'third-device')
            ->update(['revoked' => true]);

        $this->assertSame(2, Token::query()->where('user_id', $user->id)->where('revoked', false)->count());

        $token = app('auth.password.broker')->createToken($user);

        $this->postJson('/api/auth/password/reset', [
            'token' => $token,
            'email' => $user->email,
            'password' => 'NewPassw0rd!',
            'password_confirmation' => 'NewPassw0rd!',
        ])->assertOk()->assertJsonPath('message', 'Password reset successfully.');

        $this->assertNotSame($oldHash, $user->fresh()->password);
        $this->assertTrue(Hash::check('NewPassw0rd!', $user->fresh()->password));

        foreach ($issued as $tokenRow) {
            $this->assertTrue(
                $tokenRow->fresh()->revoked,
                'Every issued Passport token must be revoked after a password reset.'
            );
        }

        $this->assertSame(0, Token::query()->where('user_id', $user->id)->where('revoked', false)->count());
    }

    public function test_password_reset_rejects_weak_passwords_and_invalid_tokens(): void
    {
        Notification::fake();

        $user = $this->userWithVerifiedEmail();
        $token = app('auth.password.broker')->createToken($user);
        $oldHash = $user->password;

        $this->postJson('/api/auth/password/reset', [
            'token' => $token,
            'email' => $user->email,
            'password' => 'weakpassword',
            'password_confirmation' => 'weakpassword',
        ])->assertStatus(422)->assertJsonValidationErrors('password');

        $this->assertSame($oldHash, $user->fresh()->password);

        $this->postJson('/api/auth/password/reset', [
            'token' => 'not-a-real-token',
            'email' => $user->email,
            'password' => 'NewPassw0rd!',
            'password_confirmation' => 'NewPassw0rd!',
        ])->assertStatus(422)->assertJsonValidationErrors('email');

        $this->assertSame($oldHash, $user->fresh()->password);
    }

    public function test_profile_endpoint_exposes_email_verification_state(): void
    {
        $verified = $this->userWithVerifiedEmail();
        $unverified = $this->userWithVerifiedEmail();
        $unverified->forceFill(['email_verified_at' => null])->save();

        Passport::actingAs($verified);

        $this->getJson('/api/auth/profile')
            ->assertOk()
            ->assertJsonPath('data.email_verified', true);

        Passport::actingAs($unverified);

        $this->getJson('/api/auth/profile')
            ->assertOk()
            ->assertJsonPath('data.email_verified', false);
    }

    public function test_verification_link_endpoint_requires_authentication(): void
    {
        $this->postJson('/api/auth/email/verification-link')->assertUnauthorized();
    }

    public function test_email_verification_link_redirects_browsers_to_the_web_client(): void
    {
        Notification::fake();

        $user = $this->userWithVerifiedEmail();
        $user->forceFill(['email_verified_at' => null])->save();

        $url = $this->requestVerificationLink($user);

        $this->get($url)
            ->assertRedirectContains(config('app.frontend_url').'/verify-email?status=verified');

        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_invalid_email_verification_link_redirects_browsers_with_an_invalid_status(): void
    {
        $url = URL::temporarySignedRoute(
            'auth.email.verify',
            now()->addMinutes(60),
            ['token' => 'this-token-does-not-exist']
        );

        $this->get($url)
            ->assertRedirectContains('/verify-email?status=invalid');

        $this->getJson($url)
            ->assertStatus(422)
            ->assertJsonPath('message', 'This verification link is invalid or has expired.')
            ->assertJsonPath('data.email_verified', false);
    }

    public function test_password_reset_link_redirects_to_the_web_client_with_the_token(): void
    {
        Notification::fake();

        $user = $this->userWithVerifiedEmail();

        $this->postJson('/api/auth/password/forgot', ['email' => $user->email])->assertStatus(202);

        $url = $this->resetUrlFromNotification($user);

        $this->get($url)
            ->assertRedirectContains(config('app.frontend_url').'/reset-password')
            ->assertRedirectContains('status=ready')
            ->assertRedirectContains('token=')
            ->assertRedirectContains(urlencode($user->email));
    }

    public function test_password_reset_link_rejects_a_tampered_signature(): void
    {
        Notification::fake();

        $user = $this->userWithVerifiedEmail();

        $this->postJson('/api/auth/password/forgot', ['email' => $user->email])->assertStatus(202);

        $url = $this->resetUrlFromNotification($user);
        $tampered = str_replace('signature=', 'signature=x', $url);

        $this->get($tampered)->assertStatus(403);
    }

    private function userWithVerifiedEmail(array $attributes = []): User
    {
        return User::factory()->create($attributes + [
            'role_id' => Role::query()->where('slug', 'user')->value('id'),
            'email_verified_at' => now(),
        ]);
    }

    private function login(User $user, string $deviceName): string
    {
        $response = $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password',
            'device_name' => $deviceName,
        ])->assertOk();

        app('auth')->forgetGuards();

        return (string) $response->json('access_token');
    }

    private function requestVerificationLink(User $user): string
    {
        Passport::actingAs($user);

        $this->postJson('/api/auth/email/verification-link')
            ->assertStatus(202)
            ->assertJsonPath('message', 'If this account requires email verification, a verification link has been sent.');

        $captured = null;

        Notification::assertSentTo(
            $user,
            VerifyEmailNotification::class,
            function ($notification) use (&$captured): bool {
                $captured = $notification;

                return true;
            }
        );

        $this->assertNotNull($captured, 'Expected a verification notification to be sent.');

        return $captured->toMail($user)->actionUrl;
    }

    private function resetUrlFromNotification(User $user): string
    {
        $captured = null;

        Notification::assertSentTo(
            $user,
            ResetPassword::class,
            function ($notification) use (&$captured): bool {
                $captured = $notification;

                return true;
            }
        );

        $this->assertNotNull($captured, 'Expected a password reset notification to be sent.');

        return $captured->toMail($user)->actionUrl;
    }

    private function plainTokenFromUrl(string $url): string
    {
        $path = (string) parse_url($url, PHP_URL_PATH);
        $segments = array_values(array_filter(explode('/', $path)));

        return (string) end($segments);
    }
}
