<?php

namespace App\Console\Commands;

use App\Support\SocialAuth;
use Illuminate\Console\Command;
use Throwable;

/**
 * Preflight for social sign-in (P4 10.7).
 *
 * The whole point is to answer one question before anyone flips a flag on a
 * real deployment: if this provider were offered right now, would the handshake
 * actually work? A button that appears and then fails is worse than no button,
 * because the person has already committed to it.
 *
 * This command never prints a secret. It reports whether each value is present
 * and, for the values that are identifiers rather than credentials, what they
 * are. Client secrets and private keys are only ever "set" or "missing".
 */
class SocialAuthCheckCommand extends Command
{
    protected $signature = 'social:check {--json : Machine-readable output}';

    protected $description = 'Check whether social sign-in is correctly configured, without revealing secrets';

    public function handle(): int
    {
        $report = $this->buildReport();

        if ($this->option('json')) {
            $this->line((string) json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));

            return $report['ok'] ? self::SUCCESS : self::FAILURE;
        }

        $this->render($report);

        return $report['ok'] ? self::SUCCESS : self::FAILURE;
    }

    /**
     * @return array<string, mixed>
     */
    private function buildReport(): array
    {
        $providers = [];

        foreach (['google', 'apple'] as $slug) {
            $providers[$slug] = $this->inspect($slug);
        }

        $anythingEnabled = SocialAuth::enabled()
            || $this->providerEnabled('google')
            || $this->providerEnabled('apple');

        return [
            'ok' => $this->overallOk($providers, $anythingEnabled),
            'master_switch' => SocialAuth::enabled(),
            'offered_now' => SocialAuth::readyProviders(),
            'app_env' => (string) config('app.env'),
            'app_url' => (string) config('app.url'),
            'frontend_url' => (string) config('app.frontend_url'),
            'config_cached' => $this->configIsCached(),
            'providers' => $providers,
        ];
    }

    /**
     * @param  array<string, array<string, mixed>>  $providers
     */
    private function overallOk(array $providers, bool $anythingEnabled): bool
    {
        // Every enabled provider must be genuinely ready, and the master switch
        // must agree: a provider switched on under a master switch that is off
        // is silently inert, which is confusing rather than dangerous.
        foreach ($providers as $slug => $result) {
            if ($result['enabled'] && ! $result['ready']) {
                return false;
            }

            if ($result['enabled'] && ! $this->masterEnabled()) {
                return false;
            }
        }

        return true;
    }

    private function masterEnabled(): bool
    {
        return SocialAuth::enabled();
    }

    /**
     * @return array<string, mixed>
     */
    private function inspect(string $slug): array
    {
        $enabled = $this->providerEnabled($slug);

        $checks = $this->checks($slug);
        $problems = array_values(array_filter(
            $checks,
            fn (array $c): bool => $c['state'] !== 'ok'
        ));

        // Only a provider somebody actually switched on has to be perfect. An
        // untouched provider is "off", not "broken", and reporting it as broken
        // would train people to ignore this output.
        $ready = ! $enabled || $problems === [];

        return [
            'enabled' => $enabled,
            'ready' => $ready,
            'checks' => $checks,
            'problems' => $problems,
            'redirect_to_register' => (string) (config("social_auth.providers.{$slug}.redirect") ?: ''),
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function checks(string $slug): array
    {
        $checks = [
            $this->present($slug, 'client_id'),
            $this->present($slug, 'redirect'),
        ];

        if ($slug === 'google') {
            $checks[] = $this->present($slug, 'client_secret');
            $checks[] = $this->googleClientIdLooksRight();
        } else {
            $checks[] = $this->present($slug, 'team_id');
            $checks[] = $this->present($slug, 'key_id');
            $checks[] = $this->applePrivateKeyUsable();
        }

        $checks[] = $this->redirectLooksUsable($slug);

        return $checks;
    }

    /**
     * @return array<string, mixed>
     */
    private function present(string $slug, string $key): array
    {
        $value = config("social_auth.providers.{$slug}.{$key}");
        $set = is_string($value) && trim($value) !== '';

        return [
            'check' => $key,
            'state' => $set ? 'ok' : 'missing',
            'detail' => $set ? null : "{$slug}.{$key} is empty",
            // Identifiers are safe to echo and genuinely useful to confirm;
            // credentials are not, so they are never included.
            'value' => $set && $this->isIdentifier($key) ? trim($value) : null,
        ];
    }

    private function isIdentifier(string $key): bool
    {
        return in_array($key, ['client_id', 'team_id', 'key_id', 'redirect'], true);
    }

    /**
     * @return array<string, mixed>
     */
    private function googleClientIdLooksRight(): array
    {
        $id = trim((string) config('social_auth.providers.google.client_id'));

        if ($id === '') {
            return ['check' => 'google_client_id_shape', 'state' => 'missing', 'detail' => 'no client id to check'];
        }

        // A Google OAuth client id is public and always ends like this. The
        // commonest paste error is the numeric project id or the client
        // *secret*, both of which would otherwise only fail at sign-in time.
        if (! str_ends_with($id, '.apps.googleusercontent.com')) {
            return [
                'check' => 'google_client_id_shape',
                'state' => 'suspect',
                'detail' => 'a Google OAuth client id ends in .apps.googleusercontent.com — '
                    .'this looks like a project number, a client secret, or the wrong value',
            ];
        }

        return ['check' => 'google_client_id_shape', 'state' => 'ok', 'detail' => null];
    }

    /**
     * @return array<string, mixed>
     */
    private function applePrivateKeyUsable(): array
    {
        $raw = (string) config('social_auth.providers.apple.private_key');

        if (trim($raw) === '') {
            return ['check' => 'apple_private_key', 'state' => 'missing', 'detail' => 'no private key to check'];
        }

        $key = str_contains($raw, '\n') ? str_replace('\n', "\n", $raw) : $raw;

        if (! str_contains($key, 'BEGIN')) {
            return [
                'check' => 'apple_private_key',
                'state' => 'suspect',
                'detail' => 'this is not a PEM block. If the newlines were lost, store them as literal \\n',
            ];
        }

        try {
            $resource = openssl_pkey_get_private($key);
        } catch (Throwable) {
            $resource = false;
        }

        if ($resource === false) {
            return [
                'check' => 'apple_private_key',
                'state' => 'suspect',
                'detail' => 'openssl cannot read this key. Re-copy the whole .p8 file, or store its '
                    .'contents with newlines written as literal \\n',
            ];
        }

        $details = openssl_pkey_get_details($resource);

        // Apple signs the client secret with ES256, which is P-256. A key of
        // any other type parses fine here and then fails only when the first
        // real sign-in tries to use it.
        $curve = $details['ec']['curve_name'] ?? null;

        if ($details['type'] !== OPENSSL_KEYTYPE_EC || $curve !== 'prime256v1') {
            return [
                'check' => 'apple_private_key',
                'state' => 'suspect',
                'detail' => 'this is not a P-256 (ES256) key, which is the only kind Apple accepts',
            ];
        }

        return ['check' => 'apple_private_key', 'state' => 'ok', 'detail' => null];
    }

    /**
     * @return array<string, mixed>
     */
    private function redirectLooksUsable(string $slug): array
    {
        $redirect = trim((string) config("social_auth.providers.{$slug}.redirect"));

        if ($redirect === '') {
            return ['check' => 'redirect_shape', 'state' => 'missing', 'detail' => 'no redirect to check'];
        }

        $expectedPath = "/api/auth/social/{$slug}/callback";

        if (! str_starts_with($redirect, 'https://') && ! str_starts_with($redirect, 'http://')) {
            return [
                'check' => 'redirect_shape',
                'state' => 'suspect',
                'detail' => 'the redirect must be an absolute URL including the scheme',
            ];
        }

        if (! str_contains($redirect, $expectedPath)) {
            return [
                'check' => 'redirect_shape',
                'state' => 'suspect',
                'detail' => "the redirect should end in {$expectedPath} — a provider only accepts a "
                    .'callback URL that matches its configuration exactly',
            ];
        }

        if (str_starts_with($redirect, 'http://') && config('app.env') === 'production') {
            return [
                'check' => 'redirect_shape',
                'state' => 'suspect',
                'detail' => 'plain http in production: the provider will reject it and the handshake '
                    .'would fail in transit',
            ];
        }

        return ['check' => 'redirect_shape', 'state' => 'ok', 'detail' => null];
    }

    private function providerEnabled(string $slug): bool
    {
        return (bool) config("social_auth.providers.{$slug}.enabled");
    }

    private function configIsCached(): bool
    {
        return is_file($this->laravel->bootstrapPath('cache/config.php'));
    }

    /**
     * @param  array<string, mixed>  $report
     */
    private function render(array $report): void
    {
        $this->newLine();
        $this->line('<options=bold>Social sign-in preflight</>');
        $this->newLine();

        $this->line(sprintf(
            '  APP_URL        %s',
            $this->dim($report['app_url'] ?: '(empty)')
        ));
        $this->line(sprintf(
            '  FRONTEND_URL   %s',
            $this->dim($report['frontend_url'] ?: '(empty)')
        ));
        $this->line(sprintf(
            '  master switch  %s',
            $report['master_switch'] ? 'ON' : 'off'
        ));
        $this->line(sprintf(
            '  offered now    %s',
            $report['offered_now'] === [] ? 'none' : implode(', ', $report['offered_now'])
        ));

        if ($report['config_cached']) {
            $this->newLine();
            $this->warn('  config:cache is active. Edits to .env are ignored until you run');
            $this->warn('  php artisan config:clear — the most common cause of "I set it and');
            $this->warn('  nothing changed".');
        }

        foreach ($report['providers'] as $slug => $provider) {
            $this->newLine();
            $this->line(sprintf(
                '<options=bold>%s</>  %s',
                $slug,
                $provider['enabled'] ? 'enabled' : 'disabled'
            ));

            foreach ($provider['checks'] as $check) {
                $this->renderCheck($check);
            }

            if ($provider['enabled'] && ! $provider['ready']) {
                $this->newLine();
                $this->line('  <fg=yellow>Fix the above before enabling this provider.</>');
            }

            if ($provider['redirect_to_register'] !== '') {
                $this->newLine();
                $this->line('  Register this exact URL with the provider:');
                $this->line('    <fg=cyan>'.$provider['redirect_to_register'].'</>');
            }
        }

        $this->newLine();

        if ($report['ok']) {
            $enabled = array_keys(array_filter(
                $report['providers'],
                fn (array $p): bool => $p['enabled']
            ));

            $this->info($enabled === []
                ? '  Nothing is switched on. Social sign-in stays hidden, which is correct.'
                : '  Every enabled provider is ready to use.');

            return;
        }

        $this->error('  Not ready. Nothing was changed.');

        if ($report['master_switch'] === false) {
            $this->line('  A provider is enabled but the master switch is off, so it stays hidden.');
        }
    }

    /**
     * @param  array<string, mixed>  $check
     */
    private function renderCheck(array $check): void
    {
        $label = str_replace('_', ' ', (string) $check['check']);

        if ($check['state'] === 'ok') {
            $value = isset($check['value']) ? ' <fg=gray>'.$check['value'].'</>' : '';
            $this->line(sprintf('    <fg=green>ok</>      %-22s%s', $label, $value));

            return;
        }

        $this->line(sprintf(
            '    <fg=%s>%s</>  %-22s <fg=gray>%s</>',
            $check['state'] === 'missing' ? 'red' : 'yellow',
            $check['state'],
            $label,
            (string) $check['detail']
        ));
    }

    private function dim(string $value): string
    {
        return "<fg=gray>{$value}</>";
    }
}
