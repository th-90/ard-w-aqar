<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Artisan;
use Laravel\Passport\ClientRepository;

/**
 * Guarantees a Passport personal-access client exists so the API login
 * works right after `migrate:fresh --seed`.
 *
 * WHY (this is the REAL bug you hit):
 *   `migrate:fresh` wipes Passport's oauth_clients table. The standard
 *   seeders never recreate it, so Passport cannot issue a personal access
 *   token and the frontend surfaces a generic system error.
 *
 * HOW (deliberately boring and un-guessable):
 *   We reuse the EXACT command you already ran by hand and PROVED works —
 *   `php artisan passport:client --personal --name="..."`. Delegating to it
 *   via Artisan::call() means we never hand-roll Passport's internals.
 *
 *   Idempotent: if a personal client for the 'users' provider already exists,
 *   personalAccessClient() (the same verifier Passport ships) is happy and we
 *   skip. On a fresh DB it throws RuntimeException → we create it via the CLI.
 */
class PassportClientSeeder extends Seeder
{
    public function run(ClientRepository $clients): void
    {
        try {
            $clients->personalAccessClient('users'); // throws if missing
            $this->command?->info('Personal access client already exists — skipping.');
            return;
        } catch (\RuntimeException) {
            // Missing after migrate:fresh — recreate with the proven CLI command.
        }

        $clientName = config('app.name', 'Ard w Aqar');

        Artisan::call('passport:client', [
            '--personal'    => true,
            '--name'        => $clientName,
            '--provider'    => 'users',
            '--no-interaction' => true,
        ]);

        $this->command?->info("Personal access client '{$clientName}' created.");
    }
}
