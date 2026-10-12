<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Per-field contact visibility on the public profile.
 *
 * This reopening of roadmap finding S8 is fail-closed: a third party sees a
 * field only when the owner opted in (users.show_email_publicly /
 * show_phone_publicly, both default false); the owner and privileged roles
 * always see both. Logic: UserProfileController::contactInfoFor().
 */
class ProfileContactVisibilityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Role::create(['name' => 'User', 'slug' => 'user']);
        Role::create(['name' => 'Support', 'slug' => 'support']);
        Role::create(['name' => 'Admin', 'slug' => 'admin']);
    }

    /**
     * A user with a public profile. One listing is the gate that makes the
     * profile non-404 (see UserProfileController::show).
     */
    private function listedUser(array $flags = []): User
    {
        $user = User::factory()->create($flags);

        DB::table('sales')->insert([
            'user_id' => $user->id,
            'type' => 'apartment',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $user;
    }

    public function test_contact_info_is_hidden_from_a_third_party_by_default(): void
    {
        $owner = $this->listedUser();
        $viewer = User::factory()->create();

        $this->actingAs($viewer, 'api')
            ->getJson("/api/users/{$owner->id}/profile")
            ->assertOk()
            ->assertJsonPath('data.contact_info', null);
    }

    public function test_third_party_sees_email_when_the_owner_opted_in(): void
    {
        $owner = $this->listedUser(['show_email_publicly' => true]);
        $viewer = User::factory()->create();

        $this->actingAs($viewer, 'api')
            ->getJson("/api/users/{$owner->id}/profile")
            ->assertOk()
            ->assertJsonPath('data.contact_info.email', $owner->email)
            ->assertJsonPath('data.contact_info.phone_number', null);
    }

    public function test_the_two_fields_are_independent(): void
    {
        // Phone opted in, email left off — phone must show, email must not.
        $owner = $this->listedUser(['show_phone_publicly' => true]);
        $viewer = User::factory()->create();

        $this->actingAs($viewer, 'api')
            ->getJson("/api/users/{$owner->id}/profile")
            ->assertOk()
            ->assertJsonPath('data.contact_info.email', null)
            ->assertJsonPath('data.contact_info.phone_number', $owner->phone_number);
    }

    public function test_third_party_sees_both_when_the_owner_opted_in_to_both(): void
    {
        $owner = $this->listedUser([
            'show_email_publicly' => true,
            'show_phone_publicly' => true,
        ]);
        $viewer = User::factory()->create();

        $this->actingAs($viewer, 'api')
            ->getJson("/api/users/{$owner->id}/profile")
            ->assertOk()
            ->assertJsonPath('data.contact_info.email', $owner->email)
            ->assertJsonPath('data.contact_info.phone_number', $owner->phone_number);
    }

    public function test_the_owner_always_sees_their_own_contact_details(): void
    {
        $owner = $this->listedUser(); // no opt-in

        $this->actingAs($owner, 'api')
            ->getJson("/api/users/{$owner->id}/profile")
            ->assertOk()
            ->assertJsonPath('data.contact_info.email', $owner->email)
            ->assertJsonPath('data.contact_info.phone_number', $owner->phone_number);
    }

    public function test_an_admin_sees_both_regardless_of_opt_in(): void
    {
        $owner = $this->listedUser();
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin, 'api')
            ->getJson("/api/users/{$owner->id}/profile")
            ->assertOk()
            ->assertJsonPath('data.contact_info.email', $owner->email)
            ->assertJsonPath('data.contact_info.phone_number', $owner->phone_number);
    }

    public function test_an_unauthenticated_request_is_rejected(): void
    {
        $owner = $this->listedUser([
            'show_email_publicly' => true,
            'show_phone_publicly' => true,
        ]);

        $this->getJson("/api/users/{$owner->id}/profile")->assertUnauthorized();
    }

    public function test_the_settings_endpoint_persists_the_flags(): void
    {
        $user = User::factory()->create();

        $this->assertFalse((bool) $user->fresh()->show_email_publicly);

        $this->actingAs($user, 'api')
            ->putJson('/api/auth/profile', [
                'show_email_publicly' => true,
                'show_phone_publicly' => true,
            ])
            ->assertOk();

        $user->refresh();

        $this->assertTrue((bool) $user->show_email_publicly);
        $this->assertTrue((bool) $user->show_phone_publicly);
    }

    public function test_the_settings_endpoint_rejects_a_non_boolean_flag(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user, 'api')
            ->putJson('/api/auth/profile', ['show_email_publicly' => 'yes-please'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('show_email_publicly');
    }
}
