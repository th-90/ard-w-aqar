<?php

namespace Tests\Feature;

use App\Models\HostVerification;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Host verification flow:
 *
 * 1. Submit requires auth + validation; a pending request blocks resubmission.
 * 2. Resubmission is allowed after a rejection.
 * 3. The user->host toggle is hard-gated server-side: no record / pending /
 *    rejected all return 403; approved (or grandfathered) passes.
 * 4. Admin list is role-gated; approve/reject are admin/super_admin only.
 * 5. Grandfathered hosts (backfilled approved records) can toggle freely.
 */
class HostVerificationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolePermissionSeeder::class);
    }

    private function user(string $roleSlug): User
    {
        return User::factory()->create([
            'role_id' => Role::where('slug', $roleSlug)->value('id'),
        ]);
    }

    private function submitPayload(array $overrides = []): array
    {
        return array_merge([
            'national_id' => '1234567890',
            'address' => '12 Rainbow St, Amman',
            'statement' => 'I want to list my apartment.',
        ], $overrides);
    }

    private function actingAsUser(User $user)
    {
        return $this->actingAs($user, 'api');
    }

    // =========================================
    // Submission
    // =========================================

    public function test_submission_requires_authentication(): void
    {
        $this->postJson('/api/host-verification', $this->submitPayload())
            ->assertStatus(401);
    }

    public function test_submission_validates_fields(): void
    {
        $user = $this->user('user');

        $this->actingAsUser($user)
            ->postJson('/api/host-verification', [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['national_id', 'address', 'statement']);
    }

    public function test_user_can_submit_and_status_is_pending(): void
    {
        $user = $this->user('user');

        $this->actingAsUser($user)
            ->postJson('/api/host-verification', $this->submitPayload())
            ->assertStatus(201)
            ->assertJsonPath('data.status', 'pending');

        $this->assertDatabaseHas('host_verifications', [
            'user_id' => $user->id,
            'status' => 'pending',
        ]);
    }

    public function test_pending_request_blocks_resubmission(): void
    {
        $user = $this->user('user');
        HostVerification::create([
            'user_id' => $user->id,
            'national_id' => '123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'pending',
        ]);

        $this->actingAsUser($user)
            ->postJson('/api/host-verification', $this->submitPayload())
            ->assertStatus(409);
    }

    public function test_approved_request_blocks_resubmission(): void
    {
        $user = $this->user('user');
        HostVerification::create([
            'user_id' => $user->id,
            'national_id' => '123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'approved',
        ]);

        $this->actingAsUser($user)
            ->postJson('/api/host-verification', $this->submitPayload())
            ->assertStatus(409);
    }

    public function test_rejected_request_can_be_resubmitted(): void
    {
        $user = $this->user('user');
        HostVerification::create([
            'user_id' => $user->id,
            'national_id' => '123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'rejected',
            'rejection_reason' => 'ID unreadable',
        ]);

        $this->actingAsUser($user)
            ->postJson('/api/host-verification', $this->submitPayload())
            ->assertStatus(201)
            ->assertJsonPath('data.status', 'pending');

        $this->assertSame(2, HostVerification::where('user_id', $user->id)->count());
    }

    public function test_user_can_read_own_status(): void
    {
        $user = $this->user('user');
        HostVerification::create([
            'user_id' => $user->id,
            'national_id' => '123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'rejected',
            'rejection_reason' => 'nope',
        ]);

        $this->actingAsUser($user)
            ->getJson('/api/host-verification')
            ->assertOk()
            ->assertJsonPath('data.status', 'rejected')
            ->assertJsonPath('data.rejection_reason', 'nope');
    }

    public function test_user_without_record_gets_null_status(): void
    {
        $user = $this->user('user');

        $this->actingAsUser($user)
            ->getJson('/api/host-verification')
            ->assertOk()
            // assertJsonStructure proves the `data` key is present; without it
            // assertJsonPath('data', null) would also pass on a missing key.
            ->assertJsonStructure(['data'])
            ->assertJsonPath('data', null);
    }

    // =========================================
    // Toggle gate
    // =========================================

    public function test_toggle_to_host_blocked_without_verification(): void
    {
        $user = $this->user('user');

        $this->actingAsUser($user)
            ->postJson('/api/auth/role/toggle')
            ->assertStatus(403)
            ->assertJsonPath('message', 'You must complete host verification before switching to a host account.');

        $this->assertSame('user', $user->fresh()->role->slug);
    }

    public function test_toggle_to_host_blocked_while_pending(): void
    {
        $user = $this->user('user');
        HostVerification::create([
            'user_id' => $user->id,
            'national_id' => '123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'pending',
        ]);

        $this->actingAsUser($user)
            ->postJson('/api/auth/role/toggle')
            ->assertStatus(403)
            ->assertJsonPath('message', 'Your host verification is pending approval. You will be able to switch once an admin approves it.');
    }

    public function test_toggle_to_host_blocked_after_rejection(): void
    {
        $user = $this->user('user');
        HostVerification::create([
            'user_id' => $user->id,
            'national_id' => '123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'rejected',
            'rejection_reason' => 'ID unreadable',
        ]);

        $this->actingAsUser($user)
            ->postJson('/api/auth/role/toggle')
            ->assertStatus(403)
            ->assertJsonPath('message', 'Your host verification was rejected: ID unreadable Please resubmit the form to try again.');
    }

    public function test_toggle_to_host_works_after_approval(): void
    {
        $user = $this->user('user');
        HostVerification::create([
            'user_id' => $user->id,
            'national_id' => '123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'approved',
        ]);

        $this->actingAsUser($user)
            ->postJson('/api/auth/role/toggle')
            ->assertOk()
            ->assertJsonPath('data.role', 'host');

        $this->assertSame('host', $user->fresh()->role->slug);
    }

    public function test_grandfathered_host_can_toggle_back_and_forth(): void
    {
        // Simulates the migration backfill: an existing host with an approved record.
        $host = $this->user('host');
        HostVerification::create([
            'user_id' => $host->id,
            'national_id' => 'grandfathered',
            'address' => 'grandfathered',
            'statement' => 'Existing host before verification was introduced',
            'status' => 'approved',
        ]);

        // host -> user
        $this->actingAsUser($host)
            ->postJson('/api/auth/role/toggle')
            ->assertOk()
            ->assertJsonPath('data.role', 'user');

        // user -> host again (approved record still there)
        $this->actingAsUser($host)
            ->postJson('/api/auth/role/toggle')
            ->assertOk()
            ->assertJsonPath('data.role', 'host');
    }

    // =========================================
    // Admin review
    // =========================================

    public function test_admin_list_requires_admin_role(): void
    {
        $user = $this->user('user');

        $this->actingAsUser($user)
            ->getJson('/api/admin/host-verifications')
            ->assertStatus(403);
    }

    public function test_support_can_list_but_not_approve(): void
    {
        $support = $this->user('support');
        $applicant = $this->user('user');
        $verification = HostVerification::create([
            'user_id' => $applicant->id,
            'national_id' => '123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'pending',
        ]);

        $this->actingAsUser($support)
            ->getJson('/api/admin/host-verifications')
            ->assertOk();

        $this->actingAsUser($support)
            ->postJson("/api/admin/host-verifications/{$verification->id}/approve")
            ->assertStatus(403);

        $this->assertSame('pending', $verification->fresh()->status);
    }

    public function test_admin_can_approve(): void
    {
        $admin = $this->user('admin');
        $applicant = $this->user('user');
        $verification = HostVerification::create([
            'user_id' => $applicant->id,
            'national_id' => '123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'pending',
        ]);

        $this->actingAsUser($admin)
            ->postJson("/api/admin/host-verifications/{$verification->id}/approve")
            ->assertOk()
            ->assertJsonPath('data.status', 'approved');

        $verification->refresh();
        $this->assertSame('approved', $verification->status);
        $this->assertSame($admin->id, $verification->reviewed_by);
        $this->assertNotNull($verification->reviewed_at);
    }

    public function test_admin_can_reject_with_reason(): void
    {
        $admin = $this->user('admin');
        $applicant = $this->user('user');
        $verification = HostVerification::create([
            'user_id' => $applicant->id,
            'national_id' => '123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'pending',
        ]);

        $this->actingAsUser($admin)
            ->postJson("/api/admin/host-verifications/{$verification->id}/reject", ['reason' => 'ID unreadable'])
            ->assertOk()
            ->assertJsonPath('data.status', 'rejected')
            ->assertJsonPath('data.rejection_reason', 'ID unreadable');
    }

    public function test_reject_requires_a_reason(): void
    {
        $admin = $this->user('admin');
        $applicant = $this->user('user');
        $verification = HostVerification::create([
            'user_id' => $applicant->id,
            'national_id' => '123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'pending',
        ]);

        $this->actingAsUser($admin)
            ->postJson("/api/admin/host-verifications/{$verification->id}/reject", [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['reason']);
    }

    public function test_non_pending_request_cannot_be_approved(): void
    {
        $admin = $this->user('admin');
        $applicant = $this->user('user');
        $verification = HostVerification::create([
            'user_id' => $applicant->id,
            'national_id' => '123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'rejected',
        ]);

        $this->actingAsUser($admin)
            ->postJson("/api/admin/host-verifications/{$verification->id}/approve")
            ->assertStatus(422);
    }

    // =========================================
    // PII gating (national_id)
    // =========================================

    public function test_owner_sees_own_national_id(): void
    {
        $user = $this->user('user');
        HostVerification::create([
            'user_id' => $user->id,
            'national_id' => 'OWNER-ID-123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'pending',
        ]);

        $this->actingAsUser($user)
            ->getJson('/api/host-verification')
            ->assertOk()
            ->assertJsonPath('data.national_id', 'OWNER-ID-123');
    }

    public function test_admin_list_includes_national_id(): void
    {
        $admin = $this->user('admin');
        $applicant = $this->user('user');
        HostVerification::create([
            'user_id' => $applicant->id,
            'national_id' => 'ADMIN-VISIBLE-123',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'pending',
        ]);

        $this->actingAsUser($admin)
            ->getJson('/api/admin/host-verifications')
            ->assertOk()
            ->assertJsonPath('data.0.national_id', 'ADMIN-VISIBLE-123');
    }

    public function test_support_list_omits_national_id(): void
    {
        $support = $this->user('support');
        $applicant = $this->user('user');
        HostVerification::create([
            'user_id' => $applicant->id,
            'national_id' => 'SUPPORT-MUST-NOT-SEE',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'pending',
        ]);

        $this->actingAsUser($support)
            ->getJson('/api/admin/host-verifications')
            ->assertOk()
            ->assertJsonMissingPath('data.0.national_id');
    }

    // =========================================
    // Hardening (rate limit, pagination, validation, legacy)
    // =========================================

    public function test_national_id_must_be_ten_digits(): void
    {
        $user = $this->user('user');

        $this->actingAsUser($user)
            ->postJson('/api/host-verification', $this->submitPayload(['national_id' => '123']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['national_id']);

        $this->actingAsUser($user)
            ->postJson('/api/host-verification', $this->submitPayload(['national_id' => 'abcdefghij']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['national_id']);
    }

    public function test_submission_is_rate_limited(): void
    {
        $user = $this->user('user');

        // Requests 1-5 are allowed (1st creates, rest hit the pending 409);
        // the 6th trips the 5/min limiter before the controller runs.
        for ($i = 0; $i < 5; $i++) {
            $this->actingAsUser($user)
                ->postJson('/api/host-verification', $this->submitPayload());
        }

        $this->actingAsUser($user)
            ->postJson('/api/host-verification', $this->submitPayload())
            ->assertStatus(429);
    }

    public function test_admin_list_is_paginated_and_filters_by_status(): void
    {
        $admin = $this->user('admin');
        $applicant = $this->user('user');

        for ($i = 0; $i < 55; $i++) {
            HostVerification::create([
                'user_id' => $applicant->id,
                'national_id' => '1234567890',
                'address' => 'addr',
                'statement' => 'stmt',
                'status' => 'pending',
            ]);
        }
        HostVerification::create([
            'user_id' => $applicant->id,
            'national_id' => '1234567890',
            'address' => 'addr',
            'statement' => 'stmt',
            'status' => 'approved',
        ]);

        // Default view: all statuses (pending first), capped at 50 per page.
        $this->actingAsUser($admin)
            ->getJson('/api/admin/host-verifications')
            ->assertOk()
            ->assertJsonPath('meta.total', 56)
            ->assertJsonCount(50, 'data');

        // Explicit status filter.
        $this->actingAsUser($admin)
            ->getJson('/api/admin/host-verifications?status=approved')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonCount(1, 'data');
    }

    public function test_legacy_grandfathered_host_can_toggle_to_host(): void
    {
        $user = $this->user('user');
        HostVerification::create([
            'user_id' => $user->id,
            'national_id' => null,
            'address' => null,
            'statement' => 'Legacy host (grandfathered before verification was introduced)',
            'status' => 'legacy',
        ]);

        $this->actingAsUser($user)
            ->postJson('/api/auth/role/toggle')
            ->assertOk()
            ->assertJsonPath('data.role', 'host');

        $this->assertSame('host', $user->fresh()->role->slug);
    }
}