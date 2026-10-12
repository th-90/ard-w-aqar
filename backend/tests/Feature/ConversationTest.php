<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Role;
use App\Models\Sale;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * In-app chat (renter ↔ host).
 *
 * Covers the security-critical paths: the booking gate, the single
 * membership guard (uniform 404), server-derived identity, the cancelled-
 * booking read-only stop, plain-text storage, and the rate limiters.
 *
 * See audits/2026-10-12-security-expert-in-app-chat-threat-model.md.
 */
class ConversationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Role::create(['name' => 'User', 'slug' => 'user']);
        Role::create(['name' => 'Support', 'slug' => 'support']);
        Role::create(['name' => 'Admin', 'slug' => 'admin']);
    }

    // =========================================
    // Helpers
    // =========================================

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

    private function longTermListing(User $host): RentPersonal
    {
        return RentPersonal::create([
            'user_id' => $host->id,
            'rental_duration' => 'long_term',
            'type' => 'apartment',
            'name' => 'Long-term flat',
            'location' => 'Beirut',
            'price' => 800,
        ]);
    }

    private function booking(User $renter, User $host, RentPersonal $listing, string $status = 'confirmed'): Booking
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
            'status' => $status,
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
    // Start — booking gate
    // =========================================

    public function test_short_term_start_requires_a_confirmed_booking(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $listing = $this->shortTermListing($host);

        $this->actingAs($renter, 'api')
            ->postJson('/api/conversations', [
                'listable_type' => 'rent_personal',
                'listable_id' => $listing->id,
            ])
            ->assertStatus(403)
            ->assertJsonPath('reason', 'booking_required');

        $this->assertDatabaseCount('conversations', 0);
    }

    public function test_short_term_start_succeeds_with_a_confirmed_booking(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $booking = $this->booking($renter, $host, $listing);

        $this->actingAs($renter, 'api')
            ->postJson('/api/conversations', [
                'listable_type' => 'rent_personal',
                'listable_id' => $listing->id,
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.listable_type', 'rent_personal')
            ->assertJsonPath('data.counterpart.id', $host->id);

        $this->assertDatabaseHas('conversations', [
            'listable_type' => RentPersonal::class,
            'listable_id' => $listing->id,
            'host_id' => $host->id,
            'initiator_id' => $renter->id,
            'booking_id' => $booking->id,
        ]);
    }

    public function test_start_is_idempotent_by_natural_key(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $this->booking($renter, $host, $listing);

        $first = $this->actingAs($renter, 'api')
            ->postJson('/api/conversations', [
                'listable_type' => 'rent_personal',
                'listable_id' => $listing->id,
            ])
            ->assertStatus(201);

        $second = $this->actingAs($renter, 'api')
            ->postJson('/api/conversations', [
                'listable_type' => 'rent_personal',
                'listable_id' => $listing->id,
            ])
            ->assertStatus(200);

        $this->assertSame($first->json('data.id'), $second->json('data.id'));
        $this->assertDatabaseCount('conversations', 1);
    }

    public function test_cannot_start_a_thread_on_your_own_listing(): void
    {
        $host = User::factory()->create();
        $listing = $this->shortTermListing($host);

        $this->actingAs($host, 'api')
            ->postJson('/api/conversations', [
                'listable_type' => 'rent_personal',
                'listable_id' => $listing->id,
            ])
            ->assertStatus(403)
            ->assertJsonPath('reason', 'own_listing');
    }

    public function test_open_contact_listings_are_refused_while_disabled(): void
    {
        config(['chat.open_contact_enabled' => false]);

        $host = User::factory()->create();
        $renter = User::factory()->create();

        $sale = Sale::create([
            'user_id' => $host->id,
            'type' => 'apartment',
            'name' => 'For sale',
            'location' => 'Beirut',
            'price' => 200000,
        ]);

        $this->actingAs($renter, 'api')
            ->postJson('/api/conversations', [
                'listable_type' => 'sale',
                'listable_id' => $sale->id,
            ])
            ->assertStatus(403)
            ->assertJsonPath('reason', 'open_contact_not_available');

        // Long-term personal is also open-contact, so it is refused too.
        $longTerm = $this->longTermListing($host);

        $this->actingAs($renter, 'api')
            ->postJson('/api/conversations', [
                'listable_type' => 'rent_personal',
                'listable_id' => $longTerm->id,
            ])
            ->assertStatus(403)
            ->assertJsonPath('reason', 'open_contact_not_available');
    }

    public function test_open_contact_listings_work_when_enabled(): void
    {
        config(['chat.open_contact_enabled' => true]);

        $host = User::factory()->create();
        $renter = User::factory()->create();

        $business = RentBusiness::create([
            'user_id' => $host->id,
            'rental_duration' => 'long_term',
            'type' => 'office',
            'name' => 'Office',
            'location' => 'Beirut',
            'price' => 2000,
        ]);

        $this->actingAs($renter, 'api')
            ->postJson('/api/conversations', [
                'listable_type' => 'rent_business',
                'listable_id' => $business->id,
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.counterpart.id', $host->id);
    }

    public function test_start_rejects_an_unknown_listing_type(): void
    {
        $renter = User::factory()->create();

        $this->actingAs($renter, 'api')
            ->postJson('/api/conversations', [
                'listable_type' => 'App\\Models\\User',
                'listable_id' => 1,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('listable_type');
    }

    // =========================================
    // Membership guard — uniform 404
    // =========================================

    public function test_a_non_participant_gets_404_on_show(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $stranger = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $this->actingAs($stranger, 'api')
            ->getJson("/api/conversations/{$conversation->id}")
            ->assertStatus(404);
    }

    public function test_a_non_participant_gets_404_on_messages(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $stranger = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $this->actingAs($stranger, 'api')
            ->getJson("/api/conversations/{$conversation->id}/messages")
            ->assertStatus(404);
    }

    public function test_a_non_participant_cannot_send(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $stranger = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $this->actingAs($stranger, 'api')
            ->postJson("/api/conversations/{$conversation->id}/messages", ['body' => 'hi'])
            ->assertStatus(404);

        $this->assertDatabaseCount('messages', 0);
    }

    public function test_a_missing_conversation_also_returns_404(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user, 'api')
            ->getJson('/api/conversations/999999')
            ->assertStatus(404);
    }

    // =========================================
    // Send — identity, validation, plain text
    // =========================================

    public function test_sender_id_is_derived_from_auth_not_the_payload(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $this->actingAs($renter, 'api')
            ->postJson("/api/conversations/{$conversation->id}/messages", [
                'body' => 'Hello',
                'sender_id' => $host->id, // must be ignored
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.sender_id', $renter->id)
            ->assertJsonPath('data.is_mine', true);

        $this->assertDatabaseHas('messages', [
            'conversation_id' => $conversation->id,
            'sender_id' => $renter->id,
        ]);
    }

    public function test_message_body_is_required_and_capped(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $this->actingAs($renter, 'api')
            ->postJson("/api/conversations/{$conversation->id}/messages", ['body' => '   '])
            ->assertStatus(422)
            ->assertJsonValidationErrors('body');

        $this->actingAs($renter, 'api')
            ->postJson("/api/conversations/{$conversation->id}/messages", ['body' => str_repeat('a', 2001)])
            ->assertStatus(422)
            ->assertJsonValidationErrors('body');

        $this->assertDatabaseCount('messages', 0);
    }

    public function test_script_body_is_stored_and_returned_as_plain_text(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $payload = '<script>alert(1)</script>';

        $this->actingAs($renter, 'api')
            ->postJson("/api/conversations/{$conversation->id}/messages", ['body' => $payload])
            ->assertStatus(201)
            ->assertJsonPath('data.body', $payload);

        $this->assertDatabaseHas('messages', ['body' => $payload]);
    }

    // =========================================
    // Cancelled booking → read-only
    // =========================================

    public function test_a_cancelled_booking_makes_the_thread_read_only(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $booking = $this->booking($renter, $host, $listing);
        $conversation = $this->conversation($host, $renter, $listing, $booking);

        $booking->update(['status' => 'cancelled']);

        $this->actingAs($renter, 'api')
            ->postJson("/api/conversations/{$conversation->id}/messages", ['body' => 'still there?'])
            ->assertStatus(403)
            ->assertJsonPath('reason', 'conversation_read_only');

        $this->assertDatabaseCount('messages', 0);
    }

    public function test_show_reports_is_read_only_for_a_cancelled_booking(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $booking = $this->booking($renter, $host, $listing);
        $conversation = $this->conversation($host, $renter, $listing, $booking);

        $booking->update(['status' => 'cancelled']);

        $this->actingAs($renter, 'api')
            ->getJson("/api/conversations/{$conversation->id}")
            ->assertOk()
            ->assertJsonPath('data.is_read_only', true);
    }

    // =========================================
    // Read / unread
    // =========================================

    public function test_mark_read_clears_unread_for_the_recipient_only(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $this->message($conversation, $host, 'Are you interested?');
        $this->message($conversation, $host, 'Hello?');

        // Renter has 2 unread.
        $this->actingAs($renter, 'api')
            ->getJson('/api/conversations/unread-count')
            ->assertOk()
            ->assertJsonPath('data.unread_count', 2);

        $this->actingAs($renter, 'api')
            ->postJson("/api/conversations/{$conversation->id}/read")
            ->assertOk()
            ->assertJsonPath('data.unread_count', 0);

        // Host's own messages are not "unread" for the host.
        $this->actingAs($host, 'api')
            ->getJson('/api/conversations/unread-count')
            ->assertOk()
            ->assertJsonPath('data.unread_count', 0);
    }

    public function test_mark_read_rejects_a_message_from_another_conversation(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $otherListing = $this->shortTermListing($host);
        $otherConversation = $this->conversation($host, $renter, $otherListing);
        $foreign = $this->message($otherConversation, $host, 'other thread');

        $this->actingAs($renter, 'api')
            ->postJson("/api/conversations/{$conversation->id}/read", [
                'last_read_message_id' => $foreign->id,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('last_read_message_id');
    }

    // =========================================
    // Inbox scoping
    // =========================================

    public function test_inbox_scopes_to_the_initiator_and_host_inbox_to_the_host(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $this->actingAs($renter, 'api')
            ->getJson('/api/conversations')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $conversation->id);

        // The renter's host-inbox is empty.
        $this->actingAs($renter, 'api')
            ->getJson('/api/host-conversations')
            ->assertOk()
            ->assertJsonPath('meta.total', 0);

        $this->actingAs($host, 'api')
            ->getJson('/api/host-conversations')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $conversation->id);
    }

    // =========================================
    // Cursor poll
    // =========================================

    public function test_message_poll_uses_an_id_cursor(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $conversation = $this->conversation($host, $renter, $listing);

        $first = $this->message($conversation, $host, 'one');
        $second = $this->message($conversation, $renter, 'two');

        // Initial load returns the tail.
        $this->actingAs($renter, 'api')
            ->getJson("/api/conversations/{$conversation->id}/messages")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.newest_id', $second->id);

        // after=first returns only the newer row.
        $this->actingAs($renter, 'api')
            ->getJson("/api/conversations/{$conversation->id}/messages?after={$first->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $second->id);
    }

    // =========================================
    // Rate limiting
    // =========================================

    public function test_chat_start_is_rate_limited(): void
    {
        $host = User::factory()->create();
        $renter = User::factory()->create();
        $listing = $this->shortTermListing($host);
        $this->booking($renter, $host, $listing);

        // chat-start is 10/min; the 11th call is refused.
        for ($i = 0; $i < 10; $i++) {
            $this->actingAs($renter, 'api')
                ->postJson('/api/conversations', [
                    'listable_type' => 'rent_personal',
                    'listable_id' => $listing->id,
                ])
                ->assertSuccessful(); // 201 first, 200 on the idempotent replays
        }

        $this->actingAs($renter, 'api')
            ->postJson('/api/conversations', [
                'listable_type' => 'rent_personal',
                'listable_id' => $listing->id,
            ])
            ->assertStatus(429);
    }
}
