<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\ModerationAction;
use App\Models\RentPersonal;
use App\Models\Report;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Passport\ClientRepository;
use Tests\TestCase;

/**
 * Chat report / block / moderation (ROADMAP 12.8).
 *
 * Covers the security-critical paths: block requires a shared conversation,
 * block is mutual in effect and hides the thread from the blocker's inbox,
 * reports snapshot the body and are idempotent, the moderation queue is
 * role-gated with no self-review, and suspension is enforced at login and on
 * every authenticated request.
 *
 * See audits/2026-10-12-security-expert-chat-report-block-moderation-threat-model.md.
 */
class ChatModerationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolePermissionSeeder::class);

        // Suspension revokes tokens, so the tests that mint one need a client.
        app(ClientRepository::class)
            ->createPersonalAccessGrantClient('Chat Moderation Test Client');
    }

    // =========================================
    // Helpers
    // =========================================

    private function user(string $roleSlug = 'user'): User
    {
        return User::factory()->create([
            'role_id' => Role::where('slug', $roleSlug)->value('id'),
        ]);
    }

    private function shortTermListing(User $host): RentPersonal
    {
        return RentPersonal::create([
            'user_id' => $host->id,
            'rental_duration' => 'short_term',
            'type' => 'apartment',
            'name' => 'Sea-view apartment',
            'location' => 'Jounieh',
            'price' => 100,
        ]);
    }

    private function booking(User $renter, User $host, RentPersonal $listing): Booking
    {
        return Booking::create([
            'rent_personal_id' => $listing->id,
            'renter_id' => $renter->id,
            'host_id' => $host->id,
            'check_in' => now()->addDay()->toDateString(),
            'check_out' => now()->addDays(3)->toDateString(),
            'nights' => 2,
            'nightly_rate' => 100,
            'subtotal' => 200,
            'commission' => 20,
            'host_payout' => 180,
            'total_paid' => 200,
            'status' => 'confirmed',
        ]);
    }

    private function conversation(User $host, User $renter, RentPersonal $listing, ?Booking $booking = null): Conversation
    {
        $conversation = new Conversation;
        $conversation->listable_type = RentPersonal::class;
        $conversation->listable_id = $listing->id;
        $conversation->host_id = $host->id;
        $conversation->initiator_id = $renter->id;
        $conversation->booking_id = $booking?->id;
        $conversation->last_message_at = now();
        $conversation->save();

        return $conversation;
    }

    private function message(Conversation $conversation, User $sender, string $body): Message
    {
        $message = new Message;
        $message->conversation_id = $conversation->id;
        $message->sender_id = $sender->id;
        $message->body = $body;
        $message->save();

        return $message;
    }

    // =========================================
    // Block
    // =========================================

    public function test_block_requires_a_shared_conversation(): void
    {
        $host = $this->user('host');
        $stranger = $this->user();

        $this->actingAs($stranger, 'api')
            ->postJson('/api/blocks', ['user_id' => $host->id])
            ->assertStatus(404);

        $this->assertDatabaseCount('blocks', 0);
    }

    public function test_cannot_block_yourself(): void
    {
        $user = $this->user();

        $this->actingAs($user, 'api')
            ->postJson('/api/blocks', ['user_id' => $user->id])
            ->assertStatus(422);

        $this->assertDatabaseCount('blocks', 0);
    }

    public function test_block_is_idempotent(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $listing = $this->shortTermListing($host);
        $this->conversation($host, $renter, $listing);

        $this->actingAs($renter, 'api')
            ->postJson('/api/blocks', ['user_id' => $host->id])
            ->assertStatus(201);

        $this->actingAs($renter, 'api')
            ->postJson('/api/blocks', ['user_id' => $host->id])
            ->assertStatus(200);

        $this->assertDatabaseCount('blocks', 1);
    }

    public function test_block_makes_the_thread_read_only_for_both_parties(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $this->actingAs($renter, 'api')
            ->postJson('/api/blocks', ['user_id' => $host->id])
            ->assertStatus(201);

        // The blocker cannot send.
        $this->actingAs($renter, 'api')
            ->postJson("/api/conversations/{$conversation->id}/messages", ['body' => 'hi'])
            ->assertStatus(403)
            ->assertJsonPath('reason', 'conversation_read_only');

        // The blocked party cannot send either — the effect is mutual.
        $this->actingAs($host, 'api')
            ->postJson("/api/conversations/{$conversation->id}/messages", ['body' => 'hi'])
            ->assertStatus(403)
            ->assertJsonPath('reason', 'conversation_read_only');

        $this->assertDatabaseCount('messages', 0);
    }

    public function test_block_hides_the_thread_from_the_blockers_inbox_only(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $listing = $this->shortTermListing($host);
        $this->conversation($host, $renter, $listing);

        $this->actingAs($renter, 'api')
            ->postJson('/api/blocks', ['user_id' => $host->id])
            ->assertStatus(201);

        // The blocker's inbox no longer shows the thread.
        $this->actingAs($renter, 'api')
            ->getJson('/api/conversations')
            ->assertOk()
            ->assertJsonPath('meta.total', 0);

        // The blocked party still sees it (read-only).
        $this->actingAs($host, 'api')
            ->getJson('/api/host-conversations')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.is_read_only', true);
    }

    public function test_unblock_restores_messaging(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $this->actingAs($renter, 'api')
            ->postJson('/api/blocks', ['user_id' => $host->id])
            ->assertStatus(201);

        $this->actingAs($renter, 'api')
            ->deleteJson("/api/blocks/{$host->id}")
            ->assertOk();

        $this->actingAs($renter, 'api')
            ->postJson("/api/conversations/{$conversation->id}/messages", ['body' => 'back'])
            ->assertStatus(201);

        $this->assertDatabaseCount('blocks', 0);
    }

    public function test_cannot_start_a_new_thread_with_a_blocked_user(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $listing = $this->shortTermListing($host);
        $this->conversation($host, $renter, $listing);

        $this->actingAs($renter, 'api')
            ->postJson('/api/blocks', ['user_id' => $host->id])
            ->assertStatus(201);

        // A second listing by the same host is also refused — the block is
        // user-level, not per-listing.
        $second = $this->shortTermListing($host);
        $this->booking($renter, $host, $second);

        $this->actingAs($renter, 'api')
            ->postJson('/api/conversations', [
                'listable_type' => 'rent_personal',
                'listable_id' => $second->id,
            ])
            ->assertStatus(403)
            ->assertJsonPath('reason', 'contact_unavailable');
    }

    // =========================================
    // Report
    // =========================================

    public function test_message_report_snapshots_the_body(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);
        $message = $this->message($conversation, $host, 'buy my other listing off-platform');

        $this->actingAs($renter, 'api')
            ->postJson('/api/reports', [
                'reportable_type' => 'message',
                'reportable_id' => $message->id,
                'reason' => 'fraud_or_scam',
            ])
            ->assertStatus(201);

        $this->assertDatabaseHas('reports', [
            'reporter_id' => $renter->id,
            'reportable_type' => Message::class,
            'reportable_id' => $message->id,
            'snapshot_body' => 'buy my other listing off-platform',
            'status' => Report::STATUS_OPEN,
        ]);
    }

    public function test_duplicate_open_report_returns_the_existing_one(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);
        $message = $this->message($conversation, $host, 'spam');

        $first = $this->actingAs($renter, 'api')
            ->postJson('/api/reports', [
                'reportable_type' => 'message',
                'reportable_id' => $message->id,
                'reason' => 'spam',
            ])
            ->assertStatus(201);

        $second = $this->actingAs($renter, 'api')
            ->postJson('/api/reports', [
                'reportable_type' => 'message',
                'reportable_id' => $message->id,
                'reason' => 'spam',
            ])
            ->assertStatus(200);

        $this->assertSame($first->json('data.id'), $second->json('data.id'));
        $this->assertDatabaseCount('reports', 1);
    }

    public function test_non_participant_cannot_report_a_conversation(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $stranger = $this->user();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $this->actingAs($stranger, 'api')
            ->postJson('/api/reports', [
                'reportable_type' => 'conversation',
                'reportable_id' => $conversation->id,
                'reason' => 'harassment',
            ])
            ->assertStatus(404);

        $this->assertDatabaseCount('reports', 0);
    }

    public function test_report_requires_a_valid_reason(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $this->actingAs($renter, 'api')
            ->postJson('/api/reports', [
                'reportable_type' => 'conversation',
                'reportable_id' => $conversation->id,
                'reason' => 'not_a_reason',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('reason');
    }

    public function test_other_reason_requires_details(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $this->actingAs($renter, 'api')
            ->postJson('/api/reports', [
                'reportable_type' => 'conversation',
                'reportable_id' => $conversation->id,
                'reason' => 'other',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('details');
    }

    // =========================================
    // Moderation queue
    // =========================================

    private function openReport(User $reporter, Conversation $conversation, Message $message): Report
    {
        $report = new Report;
        $report->reporter_id = $reporter->id;
        $report->reportable_type = Message::class;
        $report->reportable_id = $message->id;
        $report->reason = Report::REASON_SPAM;
        $report->snapshot_body = $message->body;
        $report->status = Report::STATUS_OPEN;
        $report->save();

        return $report;
    }

    public function test_support_can_read_the_queue_but_a_regular_user_cannot(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $support = $this->user('support');
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);
        $message = $this->message($conversation, $host, 'spam');
        $this->openReport($renter, $conversation, $message);

        $this->actingAs($support, 'api')
            ->getJson('/api/admin/reports')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);

        $this->actingAs($renter, 'api')
            ->getJson('/api/admin/reports')
            ->assertStatus(403);
    }

    public function test_queue_returns_the_reported_body_verbatim_as_text(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $support = $this->user('support');
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);
        $payload = '<script>alert(1)</script>';
        $message = $this->message($conversation, $host, $payload);
        $this->openReport($renter, $conversation, $message);

        // The queue returns the body as a JSON string; it is never rendered as
        // HTML server-side, and the client escapes it. Pin that contract.
        $this->actingAs($support, 'api')
            ->getJson('/api/admin/reports')
            ->assertOk()
            ->assertJsonPath('data.0.target.body', $payload);
    }

    public function test_admin_can_dismiss_a_report_and_it_is_audited(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $admin = $this->user('admin');
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);
        $message = $this->message($conversation, $host, 'spam');
        $report = $this->openReport($renter, $conversation, $message);

        $this->actingAs($admin, 'api')
            ->postJson("/api/admin/reports/{$report->id}/resolve", ['action' => 'dismiss'])
            ->assertOk();

        $this->assertDatabaseHas('reports', [
            'id' => $report->id,
            'status' => Report::STATUS_DISMISSED,
            'reviewed_by' => $admin->id,
        ]);

        $this->assertDatabaseHas('moderation_actions', [
            'actor_id' => $admin->id,
            'action' => ModerationAction::ACTION_DISMISS,
            'report_id' => $report->id,
        ]);
    }

    public function test_hide_message_removes_it_from_the_feed(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $admin = $this->user('admin');
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);
        $message = $this->message($conversation, $host, 'abusive');
        $report = $this->openReport($renter, $conversation, $message);

        $this->actingAs($admin, 'api')
            ->postJson("/api/admin/reports/{$report->id}/resolve", ['action' => 'hide_message'])
            ->assertOk();

        $this->assertNotNull($message->fresh()->hidden_at);

        // The hidden message is gone from the participant feed.
        $this->actingAs($renter, 'api')
            ->getJson("/api/conversations/{$conversation->id}/messages")
            ->assertOk()
            ->assertJsonCount(0, 'data');

        // But retained in the DB for evidence.
        $this->assertDatabaseHas('messages', ['id' => $message->id, 'body' => 'abusive']);
    }

    public function test_close_conversation_makes_it_read_only(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $admin = $this->user('admin');
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);
        $message = $this->message($conversation, $host, 'abusive');
        $report = $this->openReport($renter, $conversation, $message);

        $this->actingAs($admin, 'api')
            ->postJson("/api/admin/reports/{$report->id}/resolve", ['action' => 'close_conversation'])
            ->assertOk();

        $this->assertNotNull($conversation->fresh()->closed_at);

        $this->actingAs($renter, 'api')
            ->postJson("/api/conversations/{$conversation->id}/messages", ['body' => 'hi'])
            ->assertStatus(403)
            ->assertJsonPath('reason', 'conversation_read_only');
    }

    public function test_support_cannot_resolve_a_report(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $support = $this->user('support');
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);
        $message = $this->message($conversation, $host, 'spam');
        $report = $this->openReport($renter, $conversation, $message);

        $this->actingAs($support, 'api')
            ->postJson("/api/admin/reports/{$report->id}/resolve", ['action' => 'dismiss'])
            ->assertStatus(403);

        $this->assertDatabaseHas('reports', ['id' => $report->id, 'status' => Report::STATUS_OPEN]);
    }

    public function test_a_moderator_cannot_review_a_report_they_are_a_party_to(): void
    {
        $host = $this->user('host');
        $renter = $this->user();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);
        $message = $this->message($conversation, $host, 'spam');

        // The reporter is themselves an admin.
        $adminReporter = $this->user('admin');
        $report = $this->openReport($adminReporter, $conversation, $message);

        $this->actingAs($adminReporter, 'api')
            ->postJson("/api/admin/reports/{$report->id}/resolve", ['action' => 'dismiss'])
            ->assertStatus(403);

        $this->assertDatabaseHas('reports', ['id' => $report->id, 'status' => Report::STATUS_OPEN]);
    }

    // =========================================
    // Suspension
    // =========================================

    public function test_suspended_user_cannot_log_in(): void
    {
        $user = $this->user();
        $user->suspended_at = now();
        $user->suspension_reason = 'abuse';
        $user->save();

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password',
            'device_name' => 'test',
        ])
            ->assertStatus(403)
            ->assertJsonPath('reason', 'account_suspended');
    }

    public function test_suspend_revokes_existing_tokens(): void
    {
        $user = $this->user();
        $admin = $this->user('admin');
        $user->createToken('test');

        $this->assertSame(1, $user->tokens()->count());

        $this->actingAs($admin, 'api')
            ->postJson("/api/admin/users/{$user->id}/suspend", ['reason' => 'abuse'])
            ->assertOk();

        $this->assertSame(0, $user->tokens()->count());
        $this->assertNotNull($user->fresh()->suspended_at);
    }

    public function test_suspended_user_is_refused_on_authenticated_routes(): void
    {
        $user = $this->user();
        $user->suspended_at = now();
        $user->save();

        $this->actingAs($user, 'api')
            ->getJson('/api/auth/profile')
            ->assertStatus(403)
            ->assertJsonPath('reason', 'account_suspended');
    }

    public function test_admin_cannot_suspend_an_equal_or_higher_role(): void
    {
        $admin = $this->user('admin');
        $otherAdmin = $this->user('admin');

        $this->actingAs($admin, 'api')
            ->postJson("/api/admin/users/{$otherAdmin->id}/suspend", ['reason' => 'abuse'])
            ->assertStatus(403);

        $this->assertNull($otherAdmin->fresh()->suspended_at);
    }

    public function test_unsuspend_restores_access(): void
    {
        $user = $this->user();
        $admin = $this->user('admin');
        $user->suspended_at = now();
        $user->suspension_reason = 'abuse';
        $user->save();

        $this->actingAs($admin, 'api')
            ->deleteJson("/api/admin/users/{$user->id}/suspend")
            ->assertOk();

        $this->assertNull($user->fresh()->suspended_at);

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'password',
            'device_name' => 'test',
        ])->assertOk();
    }
}
