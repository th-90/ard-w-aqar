<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\PassportClientSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RegistrationTest extends TestCase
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

    /**
     * @return array<string, mixed>
     */
    private function payload(array $overrides = []): array
    {
        return array_merge([
            'first_name' => 'Ada',
            'last_name' => 'Lovelace',
            'phone_number' => '+15550001234',
            'country' => 'GB',
            'email' => 'ada@awa.test',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ], $overrides);
    }

    public function test_registration_succeeds_without_a_middle_name(): void
    {
        // middle_name is validated as nullable, so omitting the key entirely is
        // valid input and must not raise. This previously 500'd because the
        // controller read $data['middle_name'] unguarded.
        $response = $this->postJson('/api/auth/register', $this->payload());

        $response->assertCreated();

        $user = User::where('email', 'ada@awa.test')->firstOrFail();

        $this->assertNull($user->middle_name);
    }

    public function test_registration_stores_a_middle_name_when_one_is_given(): void
    {
        $this->postJson('/api/auth/register', $this->payload([
            'middle_name' => 'Byron',
        ]))->assertCreated();

        $this->assertSame('Byron', User::where('email', 'ada@awa.test')->value('middle_name'));
    }

    public function test_registration_marks_the_account_as_having_its_own_password(): void
    {
        $this->postJson('/api/auth/register', $this->payload())->assertCreated();

        $user = User::where('email', 'ada@awa.test')->firstOrFail();

        $this->assertNotNull($user->password_set_at);
        $this->assertTrue($user->hasPassword());
    }

    public function test_registration_gives_the_base_user_role(): void
    {
        $this->postJson('/api/auth/register', $this->payload())->assertCreated();

        $user = User::where('email', 'ada@awa.test')->firstOrFail();

        $this->assertSame('user', $user->role->slug);
    }

    public function test_registration_does_not_expose_the_password(): void
    {
        $response = $this->postJson('/api/auth/register', $this->payload())->assertCreated();

        $body = $response->json('data');

        $this->assertArrayNotHasKey('password', $body);
        $this->assertArrayNotHasKey('password_set_at', $body);
        $this->assertArrayNotHasKey('remember_token', $body);
    }
}
