<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\MarkConversationReadRequest;
use App\Http\Requests\StoreConversationRequest;
use App\Http\Requests\StoreMessageRequest;
use App\Models\Block;
use App\Models\Booking;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Sale;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * In-app chat (renter ↔ host).
 *
 * A thread is always anchored to a listing. The non-owner is always the
 * initiator; the listing owner is always the host. See
 * audits/2026-10-12-api-designer-in-app-chat-contract.md and
 * audits/2026-10-12-security-expert-in-app-chat-threat-model.md.
 *
 * SECURITY invariants enforced here (not in the schema):
 * - host_id / initiator_id / listable_* / booking_id are server-derived.
 * - A short-term personal thread requires a confirmed/completed booking.
 * - A cancelled booking makes the thread read-only.
 * - Every conversation route resolves through one scoped query that returns
 *   a uniform 404 for both "missing" and "not a participant".
 */
class ConversationController extends Controller
{
    /**
     * Client-facing listing type string → model class. The client never
     * supplies a class name (security-expert Finding 4).
     */
    private const TYPE_MAP = [
        'sale' => Sale::class,
        'rent_personal' => RentPersonal::class,
        'rent_business' => RentBusiness::class,
    ];

    /**
     * Model class → client-facing listing type string.
     */
    private const TYPE_STRINGS = [
        Sale::class => 'sale',
        RentPersonal::class => 'rent_personal',
        RentBusiness::class => 'rent_business',
    ];

    /**
     * GET /conversations — threads the user opened (as initiator).
     */
    public function index(Request $request): JsonResponse
    {
        return $this->inbox($request, 'initiator_id');
    }

    /**
     * GET /host-conversations — threads received (as host).
     */
    public function hostIndex(Request $request): JsonResponse
    {
        return $this->inbox($request, 'host_id');
    }

    /**
     * GET /conversations/unread-count — badge poll.
     */
    public function unreadCount(Request $request): JsonResponse
    {
        $user = $request->user();

        $count = Message::query()
            ->where('sender_id', '!=', $user->id)
            ->whereNull('read_at')
            ->visible()
            ->whereHas('conversation', function ($q) use ($user) {
                $q->where('host_id', $user->id)->orWhere('initiator_id', $user->id);
            })
            ->count();

        return response()->json(['data' => ['unread_count' => $count]]);
    }

    /**
     * POST /conversations — start / find a thread (idempotent by natural key).
     */
    public function store(StoreConversationRequest $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validated();

        $type = $validated['listable_type'];
        $modelClass = self::TYPE_MAP[$type];

        $listing = $modelClass::query()->find($validated['listable_id']);

        if (! $listing) {
            return response()->json(['message' => 'Listing not found.'], 404);
        }

        if ((int) $listing->user_id === (int) $user->id) {
            return response()->json([
                'message' => 'You cannot start a conversation about your own listing.',
                'reason' => 'own_listing',
            ], 403);
        }

        $hostId = (int) $listing->user_id;
        $bookingId = null;

        // Block overrides every other gate, including the booking gate
        // (security-expert Finding 4). The reason is deliberately generic so
        // the blocked party is not told they were blocked.
        if (Block::existsBetween((int) $user->id, $hostId)) {
            return response()->json([
                'message' => 'You cannot start a conversation about this listing.',
                'reason' => 'contact_unavailable',
            ], 403);
        }

        $isShortTermPersonal = $type === 'rent_personal'
            && $listing->rental_duration === 'short_term';

        if ($isShortTermPersonal) {
            $booking = Booking::query()
                ->where('rent_personal_id', $listing->id)
                ->where('renter_id', $user->id)
                ->where('host_id', $hostId)
                ->whereIn('status', ['confirmed', 'completed'])
                ->latest('id')
                ->first();

            if (! $booking) {
                return response()->json([
                    'message' => 'You need a confirmed booking on this listing to start a conversation.',
                    'reason' => 'booking_required',
                ], 403);
            }

            $bookingId = $booking->id;
        } elseif (! config('chat.open_contact_enabled')) {
            // Open-contact listings (long-term personal, business, sale) are
            // deferred to ROADMAP 12.8 (report/block + moderation). See
            // config/chat.php and security-expert Findings 1 and 12.
            return response()->json([
                'message' => 'Messaging for this listing type is not available yet.',
                'reason' => 'open_contact_not_available',
            ], 403);
        }

        $existing = Conversation::query()
            ->where('listable_type', $modelClass)
            ->where('listable_id', $listing->id)
            ->where('initiator_id', $user->id)
            ->first();

        if ($existing) {
            return $this->conversationResponse($existing, $user, created: false);
        }

        // Distinct-target velocity cap: a slow, wide spray across many hosts
        // stays under the per-minute throttle but is exactly the harassment
        // pattern this catches (security-expert Finding 9). Re-opening an
        // existing thread is free — only a NEW host counts.
        //
        // ponytail: no row lock, so two concurrent first-starts can both pass
        // and exceed the cap by one. The per-minute and per-IP throttles bound
        // the race; add a lock on the user row if this ever needs to be exact.
        $cap = (int) config('chat.start_distinct_host_cap', 20);
        $windowMinutes = (int) config('chat.start_distinct_host_window_minutes', 60);

        if ($cap > 0) {
            $recentHosts = Conversation::query()
                ->where('initiator_id', $user->id)
                ->where('created_at', '>=', now()->subMinutes($windowMinutes))
                ->distinct()
                ->pluck('host_id');

            if (! $recentHosts->contains($hostId) && $recentHosts->count() >= $cap) {
                return response()->json([
                    'message' => 'You have started too many conversations recently. Please try again later.',
                    'reason' => 'start_cap_reached',
                ], 429);
            }
        }

        try {
            $conversation = new Conversation;
            $conversation->listable_type = $modelClass;
            $conversation->listable_id = $listing->id;
            $conversation->host_id = $hostId;
            $conversation->initiator_id = $user->id;
            $conversation->booking_id = $bookingId;
            $conversation->last_message_at = now();
            $conversation->save();
        } catch (QueryException $e) {
            // Lost a race to a concurrent start: the unique constraint
            // rejected the loser, so re-read and return the existing row.
            $conversation = Conversation::query()
                ->where('listable_type', $modelClass)
                ->where('listable_id', $listing->id)
                ->where('initiator_id', $user->id)
                ->first();

            if (! $conversation) {
                throw $e;
            }

            return $this->conversationResponse($conversation, $user, created: false);
        }

        return $this->conversationResponse($conversation, $user, created: true);
    }

    /**
     * GET /conversations/{conversation} — thread header.
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $conversation = $this->resolve($request, $id);
        $user = $request->user();

        $conversation->load(['host', 'initiator', 'listable.primaryPhoto', 'latestVisibleMessage', 'booking']);
        $conversation->loadCount(['messages as unread_count' => function ($q) use ($user) {
            $q->where('sender_id', '!=', $user->id)->whereNull('read_at')->whereNull('hidden_at');
        }]);

        return response()->json([
            'data' => $this->formatConversation($conversation, $user, $this->blockedIdsFor($user)),
        ]);
    }

    /**
     * GET /conversations/{conversation}/messages — cursor poll.
     */
    public function messages(Request $request, int $id): JsonResponse
    {
        $conversation = $this->resolve($request, $id);
        $user = $request->user();

        $limit = (int) $request->input('limit', 25);
        $limit = max(1, min($limit, 50));

        $after = $request->input('after');
        $after = $after === null ? null : max(0, (int) $after);

        $base = Message::query()->where('conversation_id', $conversation->id)->visible();

        if ($after !== null) {
            $rows = (clone $base)->where('id', '>', $after)->orderBy('id')->limit($limit)->get();
            $hasMore = $rows->count() === $limit;
            $hasOlder = false;
        } else {
            $rows = (clone $base)->orderByDesc('id')->limit($limit)->get()->sortBy('id')->values();
            $hasMore = false;
            $hasOlder = (clone $base)->count() > $rows->count();
        }

        $oldestId = $rows->isNotEmpty() ? (int) $rows->first()->id : null;
        $newestId = $rows->isNotEmpty()
            ? (int) $rows->last()->id
            : ($after !== null ? $after : null);

        return response()->json([
            'data' => $rows->map(fn ($m) => $this->formatMessage($m, $user))->values(),
            'meta' => [
                'conversation_id' => $conversation->id,
                'oldest_id' => $oldestId,
                'newest_id' => $newestId,
                'has_more' => $hasMore,
                'has_older' => $hasOlder,
                'limit' => $limit,
            ],
        ]);
    }

    /**
     * POST /conversations/{conversation}/messages — send.
     */
    public function send(StoreMessageRequest $request, int $id): JsonResponse
    {
        $conversation = $this->resolve($request, $id);
        $user = $request->user();

        // ponytail: read-only is checked before the transaction, so a block or
        // cancellation that commits between this check and the insert can let one
        // message through. Accepted: the window is a single message and the block
        // takes effect for every subsequent send. Re-checking inside the
        // transaction only narrows the window (the block can still commit after
        // it) and would need a custom exception to keep the `reason` field the
        // tests assert. A real fix needs a lock, which is disproportionate here.
        if ($this->isReadOnlyFor($conversation, $user)) {
            return response()->json([
                'message' => 'This conversation is read-only.',
                'reason' => 'conversation_read_only',
            ], 403);
        }

        $message = DB::transaction(function () use ($conversation, $user, $request) {
            $message = new Message;
            $message->conversation_id = $conversation->id;
            $message->sender_id = $user->id;
            $message->body = $request->validated()['body'];
            $message->save();

            $conversation->last_message_at = now();
            $conversation->save();

            return $message;
        });

        return response()->json([
            'message' => 'Message sent.',
            'data' => $this->formatMessage($message, $user),
        ], 201);
    }

    /**
     * POST /conversations/{conversation}/read — mark read.
     */
    public function markRead(MarkConversationReadRequest $request, int $id): JsonResponse
    {
        $conversation = $this->resolve($request, $id);
        $user = $request->user();

        $lastId = $request->validated()['last_read_message_id'] ?? null;

        $query = Message::query()
            ->where('conversation_id', $conversation->id)
            ->where('sender_id', '!=', $user->id)
            ->whereNull('read_at')
            ->visible();

        if ($lastId !== null) {
            $belongs = Message::query()
                ->where('conversation_id', $conversation->id)
                ->whereKey($lastId)
                ->exists();

            if (! $belongs) {
                return response()->json([
                    'message' => 'The given data was invalid.',
                    'errors' => [
                        'last_read_message_id' => ['The selected message does not belong to this conversation.'],
                    ],
                ], 422);
            }

            $query->where('id', '<=', $lastId);
        }

        $query->update(['read_at' => now()]);

        $unread = Message::query()
            ->where('conversation_id', $conversation->id)
            ->where('sender_id', '!=', $user->id)
            ->whereNull('read_at')
            ->visible()
            ->count();

        return response()->json([
            'message' => 'Marked as read.',
            'data' => ['unread_count' => $unread],
        ]);
    }

    // =========================================
    // Internals
    // =========================================

    /**
     * The single membership guard. Every conversation route goes through
     * here, so a new route cannot forget the check. Returns a uniform 404
     * for both "missing" and "not a participant" so the sequential id space
     * is not an existence oracle (security-expert Finding 5).
     */
    private function resolve(Request $request, int $id): Conversation
    {
        $user = $request->user();

        $conversation = Conversation::query()
            ->whereKey($id)
            ->where(function ($q) use ($user) {
                $q->where('host_id', $user->id)->orWhere('initiator_id', $user->id);
            })
            ->first();

        if (! $conversation) {
            abort(404, 'Conversation not found.');
        }

        return $conversation;
    }

    /**
     * Whether the thread is read-only for this user: closed by a moderator,
     * cancelled booking, or a block between the participants.
     *
     * Pass $blockedIds (from blockedIdsFor) when formatting a list so the
     * block check does not query per row.
     *
     * @param  array<int, int>|null  $blockedIds
     */
    private function isReadOnlyFor(Conversation $conversation, User $user, ?array $blockedIds = null): bool
    {
        if ($conversation->isReadOnly()) {
            return true;
        }

        $counterpartId = $conversation->counterpartIdFor((int) $user->id);

        if ($blockedIds !== null) {
            return in_array($counterpartId, $blockedIds, true);
        }

        return Block::existsBetween((int) $user->id, $counterpartId);
    }

    /**
     * Every user id in a block with this user, in either direction. Computed
     * once per request so the inbox does not query per row.
     *
     * @return array<int, int>
     */
    private function blockedIdsFor(User $user): array
    {
        return array_values(array_unique(array_merge(
            Block::blockedIdsFor((int) $user->id),
            Block::blockerIdsFor((int) $user->id),
        )));
    }

    /**
     * Shared inbox query for index() and hostIndex().
     */
    private function inbox(Request $request, string $column): JsonResponse
    {
        $user = $request->user();

        $perPage = (int) $request->input('per_page', 20);
        $perPage = max(1, min($perPage, 50));

        // A thread whose counterpart the user has blocked is hidden from their
        // inbox. The blocked party still sees it (read-only) — the block is
        // one-directional in visibility, mutual in effect.
        $blockedByMe = Block::blockedIdsFor((int) $user->id);
        $counterpartColumn = $column === 'initiator_id' ? 'host_id' : 'initiator_id';

        $conversations = Conversation::query()
            ->where($column, $user->id)
            ->whereNotIn($counterpartColumn, $blockedByMe)
            ->with(['host', 'initiator', 'listable.primaryPhoto', 'latestVisibleMessage', 'booking'])
            ->withCount(['messages as unread_count' => function ($q) use ($user) {
                $q->where('sender_id', '!=', $user->id)->whereNull('read_at')->whereNull('hidden_at');
            }])
            ->orderByDesc('last_message_at')
            ->orderByDesc('id')
            ->paginate($perPage);

        $blockedIds = $this->blockedIdsFor($user);

        return response()->json([
            'data' => $conversations->getCollection()
                ->map(fn ($c) => $this->formatConversation($c, $user, $blockedIds))
                ->values(),
            'meta' => [
                'current_page' => $conversations->currentPage(),
                'last_page' => $conversations->lastPage(),
                'per_page' => $conversations->perPage(),
                'total' => $conversations->total(),
            ],
        ]);
    }

    /**
     * Build the mutation response for a start/find.
     */
    private function conversationResponse(Conversation $conversation, User $user, bool $created): JsonResponse
    {
        $conversation->load(['host', 'initiator', 'listable.primaryPhoto', 'latestVisibleMessage', 'booking']);
        $conversation->loadCount(['messages as unread_count' => function ($q) use ($user) {
            $q->where('sender_id', '!=', $user->id)->whereNull('read_at')->whereNull('hidden_at');
        }]);

        return response()->json([
            'message' => $created ? 'Conversation started.' : 'Conversation already exists.',
            'data' => $this->formatConversation($conversation, $user, $this->blockedIdsFor($user)),
        ], $created ? 201 : 200);
    }

    /**
     * Format a Conversation for API response.
     *
     * SECURITY: the counterpart uses an explicit whitelist (id, first_name,
     * last_name, profile_picture_url, country) — never UserResource, which
     * can carry email/phone. host_id/initiator_id are not exposed.
     */
    private function formatConversation(Conversation $conversation, User $user, ?array $blockedIds = null): array
    {
        $counterpart = (int) $conversation->host_id === (int) $user->id
            ? $conversation->initiator
            : $conversation->host;

        $listing = $conversation->listable;
        $typeString = self::TYPE_STRINGS[$conversation->listable_type] ?? null;

        $lastMessage = $conversation->relationLoaded('latestVisibleMessage')
            ? $conversation->latestVisibleMessage
            : $conversation->latestVisibleMessage()->first();

        return [
            'id' => $conversation->id,
            'listable_type' => $typeString,
            'listable_id' => $conversation->listable_id,
            'listing' => $listing ? [
                'id' => $listing->id,
                'listable_type' => $typeString,
                'name' => $listing->name,
                'location' => $listing->location,
                'primary_photo_url' => $listing->primaryPhoto?->url,
            ] : null,
            'counterpart' => $counterpart ? [
                'id' => $counterpart->id,
                'first_name' => $counterpart->first_name,
                'last_name' => $counterpart->last_name,
                'profile_picture_url' => $counterpart->profile_picture
                    ? '/storage/'.$counterpart->profile_picture
                    : null,
                'country' => $counterpart->country,
            ] : null,
            'last_message' => $lastMessage ? [
                'id' => $lastMessage->id,
                'sender_id' => $lastMessage->sender_id,
                'body' => $lastMessage->body,
                'created_at' => $lastMessage->created_at,
            ] : null,
            'unread_count' => (int) ($conversation->unread_count ?? 0),
            'is_read_only' => $this->isReadOnlyFor($conversation, $user, $blockedIds),
            'last_message_at' => $conversation->last_message_at,
            'created_at' => $conversation->created_at,
        ];
    }

    /**
     * Format a Message for API response.
     */
    private function formatMessage(Message $message, User $user): array
    {
        return [
            'id' => $message->id,
            'conversation_id' => $message->conversation_id,
            'sender_id' => $message->sender_id,
            'body' => $message->body,
            'is_mine' => (int) $message->sender_id === (int) $user->id,
            'read_at' => $message->read_at,
            'created_at' => $message->created_at,
        ];
    }
}
