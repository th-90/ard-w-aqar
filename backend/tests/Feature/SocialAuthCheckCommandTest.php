<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Tests\TestCase;

/**
 * Preflight for social sign-in (P4 10.7).
 *
 * The command's only job is to tell an operator whether switching a provider
 * on would actually work, so the tests care about two things above all: that it
 * refuses to call a broken provider ready, and that it never prints a
 * credential while doing it.
 */
class SocialAuthCheckCommandTest extends TestCase
{
    use RefreshDatabase;

    private const REDIRECT = 'https://api.example.test/api/auth/social/google/callback';

    private const APPLE_REDIRECT = 'https://api.example.test/api/auth/social/apple/callback';

    // -----------------------------------------------------------------------
    // Nothing enabled
    // -----------------------------------------------------------------------

    public function test_it_reports_success_while_everything_is_switched_off(): void
    {
        // The state a fresh checkout is in. No provider is on, so there is
        // nothing to be wrong about, and a non-zero exit here would make this
        // command useless in CI on every ordinary deploy.
        $this->artisan('social:check')->assertSuccessful();

        $report = $this->report();

        $this->assertFalse($report['master_switch']);
        $this->assertSame([], $report['offered_now']);
        $this->assertTrue($report['ok']);
    }

    public function test_a_disabled_provider_is_not_reported_as_broken(): void
    {
        // An untouched provider reports "disabled", never "not ready". Calling
        // that broken would train people to ignore the whole output.
        $report = $this->report();

        $this->assertFalse($report['providers']['google']['enabled']);
        $this->assertTrue($report['providers']['google']['ready']);
    }

    // -----------------------------------------------------------------------
    // Failures
    // -----------------------------------------------------------------------

    public function test_it_fails_when_a_provider_is_enabled_without_credentials(): void
    {
        $this->enableMasterSwitch();
        config(['social_auth.providers.google.enabled' => true]);

        $this->artisan('social:check')->assertFailed();

        $report = $this->report();

        $this->assertFalse($report['ok']);
        $this->assertTrue($this->hasProblem($report, 'google', 'client_id'));
        $this->assertTrue($this->hasProblem($report, 'google', 'client_secret'));
    }

    public function test_it_rejects_a_google_client_id_that_is_actually_something_else(): void
    {
        // The commonest paste error is the numeric project number, or the
        // client secret, into the client id box. Both would otherwise only
        // surface as a failed sign-in in front of a real user.
        $this->configureGoogle(client_id: '123456789012-proj');

        $report = $this->report();

        $this->assertTrue($this->hasProblem($report, 'google', 'google_client_id_shape'));
    }

    public function test_it_rejects_a_redirect_that_is_not_the_registered_callback(): void
    {
        // A provider matches the callback URL exactly, path and all, so a
        // plausible-but-wrong path is worth failing on now.
        $this->configureGoogle(redirect: 'https://api.example.test/oauth/google/callback');

        $this->assertTrue($this->hasProblem($this->report(), 'google', 'redirect_shape'));
    }

    public function test_it_rejects_plain_http_in_production(): void
    {
        $this->configureGoogle(redirect: 'http://api.example.test/api/auth/social/google/callback');
        config(['app.env' => 'production']);

        $problem = $this->findProblem($this->report(), 'google', 'redirect_shape');

        $this->assertStringContainsString('plain http in production', (string) $problem['detail']);
    }

    public function test_it_allows_plain_http_for_local_development(): void
    {
        // Otherwise the command would be unusable on a laptop, which is where
        // somebody actually does this for the first time.
        $this->configureGoogle(redirect: 'http://127.0.0.1:8000/api/auth/social/google/callback');
        config(['app.env' => 'local']);

        $this->assertFalse($this->hasProblem($this->report(), 'google', 'redirect_shape'));
    }

    public function test_it_rejects_an_apple_key_of_the_wrong_type(): void
    {
        // A perfectly valid RSA key. It parses, so nothing else would notice,
        // and Apple would reject the very first client secret we sign.
        $this->configureApple(private_key: $this->fixture('jwks_test.pem'));

        $problem = $this->findProblem($this->report(), 'apple', 'apple_private_key');

        $this->assertStringContainsString('P-256', (string) $problem['detail']);
    }

    public function test_it_rejects_an_apple_key_of_the_right_type_but_the_wrong_curve(): void
    {
        // P-384 is also an EC key, so an "is it EC?" check alone waves it
        // through. Only the curve name catches it, and the failure would
        // otherwise be a signing error at the moment a real user tries to log
        // in. An RSA fixture cannot prove this, which is why it needs its own.
        $this->configureApple(private_key: $this->fixture('ec_p384_key.pem'));

        $problem = $this->findProblem($this->report(), 'apple', 'apple_private_key');

        $this->assertStringContainsString('P-256', (string) $problem['detail']);
    }

    public function test_it_rejects_a_truncated_apple_key(): void
    {
        $key = $this->fixture('apple_private_key.pem');

        $this->configureApple(private_key: substr($key, 0, 120));

        $problem = $this->findProblem($this->report(), 'apple', 'apple_private_key');

        $this->assertStringContainsString('openssl cannot read', (string) $problem['detail']);
    }

    public function test_it_rejects_an_apple_key_that_lost_its_newlines(): void
    {
        // The usual way a .p8 is ruined: pasted into .env with the newlines
        // flattened, so the header survives but the body is no longer base64.
        $key = str_replace("\n", '', $this->fixture('apple_private_key.pem'));

        $this->configureApple(private_key: $key);

        $problem = $this->findProblem($this->report(), 'apple', 'apple_private_key');

        $this->assertStringContainsString('openssl cannot read', (string) $problem['detail']);
    }

    public function test_it_rejects_an_apple_key_that_is_base64_rather_than_a_pem(): void
    {
        // Base64 is a tempting thing to put in a .env, and it is a different
        // failure from a damaged PEM: there is no header to find at all, so
        // the advice has to be different too.
        $key = base64_encode($this->fixture('apple_private_key.pem'));

        $this->configureApple(private_key: $key);

        $problem = $this->findProblem($this->report(), 'apple', 'apple_private_key');

        $this->assertStringContainsString('not a PEM block', (string) $problem['detail']);
    }

    public function test_it_rejects_an_apple_key_left_as_a_file_path(): void
    {
        // The .env.example used to advertise a file path here. The code has
        // never supported that, so the check has to catch somebody who
        // believed it and pasted /path/to/AuthKey.p8 into the variable.
        $this->configureApple(private_key: '/etc/keys/AuthKey_ABC123.p8');

        $problem = $this->findProblem($this->report(), 'apple', 'apple_private_key');

        $this->assertSame('suspect', $problem['state']);
    }

    public function test_it_fails_when_a_provider_is_enabled_under_a_closed_master_switch(): void
    {
        // Inert, and therefore confusing: the provider is fully configured but
        // the button will never appear. Worth a non-zero exit.
        $this->configureGoogle();
        config(['social_auth.providers.google.enabled' => true, 'social_auth.enabled' => false]);

        $this->artisan('social:check')->assertFailed();
        $this->assertFalse($this->report()['ok']);
    }

    // -----------------------------------------------------------------------
    // Apple key handling
    // -----------------------------------------------------------------------

    public function test_it_accepts_a_apple_key_pasted_with_escaped_newlines(): void
    {
        $key = str_replace("\n", '\n', $this->fixture('apple_private_key.pem'));

        $this->configureApple(private_key: $key);

        $this->assertTrue($this->report()['providers']['apple']['ready']);
    }

    public function test_it_accepts_a_apple_key_pasted_with_real_newlines(): void
    {
        $this->configureApple(private_key: $this->fixture('apple_private_key.pem'));

        $this->assertTrue($this->report()['providers']['apple']['ready']);
    }

    public function test_it_reports_a_fully_configured_apple_provider_as_ready(): void
    {
        $this->enableMasterSwitch();
        $this->configureApple(private_key: $this->fixture('apple_private_key.pem'));

        $report = $this->report();

        $this->assertTrue($report['ok']);
        $this->assertTrue($report['providers']['apple']['ready']);
        $this->assertSame(['apple'], $report['offered_now']);
    }

    // -----------------------------------------------------------------------
    // Secrets
    // -----------------------------------------------------------------------

    public function test_it_never_prints_the_google_client_secret(): void
    {
        $secret = 'GOCSPX-the-real-secret-value';

        $this->configureGoogle(client_secret: $secret);

        $this->assertStringNotContainsString($secret, $this->commandOutput());
    }

    public function test_it_never_prints_the_apple_private_key(): void
    {
        $key = $this->fixture('apple_private_key.pem');
        $this->configureApple(private_key: $key);

        $output = $this->commandOutput();

        $this->assertStringNotContainsString('BEGIN EC PRIVATE KEY', $output);
        // The body of the key is the part that actually matters.
        $body = trim((string) preg_replace('/-----[^-]+-----/', '', $key));
        $this->assertStringNotContainsString(trim(substr($body, 0, 40)), $output);
    }

    public function test_it_never_prints_a_secret_even_when_reporting_failure(): void
    {
        // The failure path prints detail text, which is where a secret would
        // most plausibly leak if it were ever interpolated into a message.
        $secret = 'GOCSPX-another-real-secret';
        $this->configureGoogle(client_id: 'not-a-real-client-id', client_secret: $secret);

        $this->artisan('social:check')->assertFailed();

        $this->assertStringNotContainsString($secret, $this->commandOutput());
    }

    public function test_it_echoes_identifiers_so_the_wrong_one_can_be_spotted(): void
    {
        // Client and team ids are public — they travel in the authorize URL —
        // so showing them is safe and is the whole way to notice you pasted
        // the staging id into production.
        $this->configureGoogle(client_id: 'staging-client.apps.googleusercontent.com');

        $this->assertStringContainsString(
            'staging-client.apps.googleusercontent.com',
            $this->commandOutput()
        );
    }

    // -----------------------------------------------------------------------
    // Environment traps
    // -----------------------------------------------------------------------

    public function test_it_warns_when_the_configuration_is_cached(): void
    {
        // The single most common reason for "I set it and nothing changed".
        $path = $this->app->bootstrapPath('cache/config.php');
        @mkdir(dirname($path), 0777, true);
        file_put_contents($path, '<?php return [];');

        try {
            $this->assertTrue($this->report()['config_cached']);
            $this->assertStringContainsString('config:clear', $this->commandOutput());
        } finally {
            @unlink($path);
        }
    }

    public function test_it_prints_the_exact_redirect_to_register_with_the_provider(): void
    {
        // The step people get wrong: registering a slightly different URL than
        // the one configured, which the provider then rejects at runtime.
        $this->configureGoogle();

        $this->assertStringContainsString(self::REDIRECT, $this->commandOutput());
    }

    public function test_it_never_writes_anything_to_the_database(): void
    {
        // A preflight must be safe to run against production at any time.
        $this->configureGoogle();
        $this->configureApple(private_key: $this->fixture('apple_private_key.pem'));

        $this->artisan('social:check')->assertSuccessful();

        $this->assertSame(0, User::count());
    }

    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    private function enableMasterSwitch(): void
    {
        config(['social_auth.enabled' => true]);
    }

    private function configureGoogle(?string $client_id = null, ?string $client_secret = null, ?string $redirect = null): void
    {
        $this->enableMasterSwitch();

        config([
            'social_auth.providers.google.enabled' => true,
            'social_auth.providers.google.client_id' => $client_id ?? 'test-client.apps.googleusercontent.com',
            'social_auth.providers.google.client_secret' => $client_secret ?? 'GOCSPX-test-secret',
            'social_auth.providers.google.redirect' => $redirect ?? self::REDIRECT,
        ]);
    }

    private function configureApple(?string $private_key = null): void
    {
        $this->enableMasterSwitch();

        config([
            'social_auth.providers.apple.enabled' => true,
            'social_auth.providers.apple.client_id' => 'com.example.web',
            'social_auth.providers.apple.redirect' => self::APPLE_REDIRECT,
            'social_auth.providers.apple.team_id' => 'TESTTEAM1234',
            'social_auth.providers.apple.key_id' => 'TESTKEY1234',
            'social_auth.providers.apple.private_key' => $private_key ?? $this->fixture('apple_private_key.pem'),
        ]);
    }

    private function fixture(string $name): string
    {
        return (string) file_get_contents(base_path("tests/Fixtures/{$name}"));
    }

    /**
     * @return array<string, mixed>
     */
    private function report(): array
    {
        Artisan::call('social:check', ['--json' => true]);

        return (array) json_decode(Artisan::output(), true);
    }

    private function commandOutput(): string
    {
        Artisan::call('social:check');

        return Artisan::output();
    }

    /**
     * @param  array<string, mixed>  $report
     */
    private function hasProblem(array $report, string $provider, string $check): bool
    {
        return $this->findProblem($report, $provider, $check) !== null;
    }

    /**
     * @param  array<string, mixed>  $report
     * @return array<string, mixed>|null
     */
    private function findProblem(array $report, string $provider, string $check): ?array
    {
        foreach ($report['providers'][$provider]['problems'] as $problem) {
            if ($problem['check'] === $check) {
                return $problem;
            }
        }

        return null;
    }
}
