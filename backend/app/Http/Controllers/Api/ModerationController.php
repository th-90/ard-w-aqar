<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\ModerationAction;
use App\Models\Report;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Admin moderation queue for chat reports (ROADMAP 12.8).
 *
 * Role gates mirror HostVerificationController: `support` may read the queue,
 * only `admin`/`super_admin` may act. Every action writes an immutable
 * ModerationAction row (security-expert Finding 5).
 *
 * NOTE (user decision 2026-10-12): `support` may read reported message bodies.
 * This is a deliberate deviation from the host-verification PII rule, which
 * denies `support` PII — recorded here so it is not mistaken for an oversight.
 */
class ModerationController extends Controller
{
    private const STAFF = ['admin', 'support', 'super_admin'];

    private const RESOLVERS = ['admin', 'super_admin'];

    /**
     * Role rank for "cannot act on an equal or higher role" (mirrors
     * AuthController::impersonate).
     */
    private const ROLE_RANK = [
        'user' => 1,
        'host' => 1,
        'support' => 2,
        'admin' => 3,
        'super_admin' => 4,
    ];

    /**
     * GET /admin/reports — the moderation queue, open first.
     */
    public function index(Request $request): JsonResponse
    {
        if (! in_array($request->user()->role->slug, self::STAFF, true)) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $status = $request->query('status');

        $query = Report::with(['reporter:id,first_name,last_name', 'reviewer:id,first_name,last_name'])
            ->orderByRaw("CASE status WHEN 'open' THEN 0 ELSE 1 END")
            ->latest('id');

        if ($status && in_array($status, [Report::STATUS_OPEN, Report::STATUS_DISMISSED, Report::STATUS_ACTIONED], true)) {
            $query->where('status', $status);
        }

        $reports = $query->paginate(50);

        return response()->json([
            'data' => $reports->getCollection()
                ->map(fn (Report $report) => $this->formatReport($report))
                ->values(),
            'meta' => [
                'current_page' => $reports->currentPage(),
                'last_page' => $reports->lastPage(),
                'per_page' => $reports->perPage(),
                'total' => $reports->total(),
            ],
        ]);
    }

    /**
     * POST /admin/reports/{id}/resolve — dismiss / hide message / close thread.
     */
    public function resolve(Request $request, int $id): JsonResponse
    {
        if (! in_array($request->user()->role->slug, self::RESOLVERS, true)) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $validated = $request->validate([
            'action' => ['required', 'string', 'in:dismiss,hide_message,close_conversation'],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        $report = Report::find($id);

        if (! $report) {
            abort(404, 'Report not found.');
        }

        if (! $report->isOpen()) {
            return response()->json([
                'message' => 'This report has already been resolved.',
            ], 422);
        }

        // No self-review: a moderator who is a party to the report cannot act.
        if ($this->isParty($report, (int) $request->user()->id)) {
            return response()->json([
                'message' => 'You cannot review a report you are a party to.',
            ], 403);
        }

        $action = $validated['action'];

        if ($action === ModerationAction::ACTION_HIDE_MESSAGE && $report->reportable_type !== Message::class) {
            return response()->json([
                'message' => 'Only a message report can hide a message.',
            ], 422);
        }

        if ($action === ModerationAction::ACTION_CLOSE_CONVERSATION && $this->conversationIdFor($report) === null) {
            return response()->json([
                'message' => 'This report has no conversation to close.',
            ], 422);
        }

        DB::transaction(function () use ($report, $action, $validated, $request) {
            if ($action === ModerationAction::ACTION_HIDE_MESSAGE) {
                $message = Message::find($report->reportable_id);

                if ($message) {
                    $message->hidden_at = now();
                    $message->hidden_by = $request->user()->id;
                    $message->save();
                }
            } elseif ($action === ModerationAction::ACTION_CLOSE_CONVERSATION) {
                $conversation = Conversation::find($this->conversationIdFor($report));

                if ($conversation) {
                    $conversation->closed_at = now();
                    $conversation->closed_by = $request->user()->id;
                    $conversation->save();
                }
            }

            $report->status = $action === ModerationAction::ACTION_DISMISS
                ? Report::STATUS_DISMISSED
                : Report::STATUS_ACTIONED;
            $report->reviewed_by = $request->user()->id;
            $report->reviewed_at = now();
            $report->resolution_note = $validated['note'] ?? null;
            $report->save();

            ModerationAction::record(
                (int) $request->user()->id,
                $action,
                (int) $report->id,
                $report->reportable_type,
                (int) $report->reportable_id,
                $validated['note'] ?? null,
            );
        });

        return response()->json([
            'message' => 'Report resolved.',
            'data' => $this->formatReport($report->fresh(['reporter', 'reviewer'])),
        ]);
    }

    /**
     * POST /admin/users/{userId}/suspend
     */
    public function suspend(Request $request, int $userId): JsonResponse
    {
        if (! in_array($request->user()->role->slug, self::RESOLVERS, true)) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:1000'],
        ]);

        $target = User::with('role')->find($userId);

        if (! $target) {
            abort(404, 'User not found.');
        }

        if ((int) $target->id === (int) $request->user()->id) {
            return response()->json([
                'message' => 'You cannot suspend your own account.',
            ], 422);
        }

        if ($this->rankOf($target) >= $this->rankOf($request->user())) {
            return response()->json([
                'message' => 'You cannot suspend a user with an equal or higher role.',
            ], 403);
        }

        DB::transaction(function () use ($target, $validated, $request) {
            $target->suspended_at = now();
            $target->suspension_reason = $validated['reason'];
            $target->save();

            // Revoke every active token so the suspension takes effect at once.
            $target->tokens()->delete();

            ModerationAction::record(
                (int) $request->user()->id,
                ModerationAction::ACTION_SUSPEND_USER,
                null,
                User::class,
                (int) $target->id,
                $validated['reason'],
            );
        });

        return response()->json(['message' => 'User suspended.']);
    }

    /**
     * DELETE /admin/users/{userId}/suspend — lift a suspension.
     */
    public function unsuspend(Request $request, int $userId): JsonResponse
    {
        if (! in_array($request->user()->role->slug, self::RESOLVERS, true)) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $target = User::with('role')->find($userId);

        if (! $target) {
            abort(404, 'User not found.');
        }

        if ($this->rankOf($target) >= $this->rankOf($request->user())) {
            return response()->json([
                'message' => 'You cannot unsuspend a user with an equal or higher role.',
            ], 403);
        }

        DB::transaction(function () use ($target, $request) {
            $target->suspended_at = null;
            $target->suspension_reason = null;
            $target->save();

            ModerationAction::record(
                (int) $request->user()->id,
                ModerationAction::ACTION_UNSUSPEND_USER,
                null,
                User::class,
                (int) $target->id,
            );
        });

        return response()->json(['message' => 'User unsuspended.']);
    }

    // =========================================
    // Internals
    // =========================================

    private function rankOf(User $user): int
    {
        return self::ROLE_RANK[$user->role->slug ?? ''] ?? 0;
    }

    /**
     * Whether the given moderator is a party to the report (reporter or the
     * reported user), in which case they must not review it.
     */
    private function isParty(Report $report, int $moderatorId): bool
    {
        if ((int) $report->reporter_id === $moderatorId) {
            return true;
        }

        if ($report->reportable_type === User::class) {
            return (int) $report->reportable_id === $moderatorId;
        }

        if ($report->reportable_type === Message::class) {
            $message = Message::find($report->reportable_id);

            return $message !== null && (int) $message->sender_id === $moderatorId;
        }

        if ($report->reportable_type === Conversation::class) {
            $conversation = Conversation::find($report->reportable_id);

            return $conversation !== null
                && ((int) $conversation->host_id === $moderatorId
                    || (int) $conversation->initiator_id === $moderatorId);
        }

        return false;
    }

    /**
     * The conversation a report concerns, if any.
     */
    private function conversationIdFor(Report $report): ?int
    {
        if ($report->reportable_type === Conversation::class) {
            return (int) $report->reportable_id;
        }

        if ($report->reportable_type === Message::class) {
            $message = Message::find($report->reportable_id);

            return $message ? (int) $message->conversation_id : null;
        }

        return null;
    }

    /**
     * Format a report for the moderation queue.
     *
     * SECURITY: the reported content is rendered as text by the client; this
     * endpoint never returns HTML. Bodies are included for all staff roles per
     * the user decision recorded in the class docblock.
     */
    private function formatReport(Report $report): array
    {
        return [
            'id' => $report->id,
            'reason' => $report->reason,
            'details' => $report->details,
            'status' => $report->status,
            'reporter' => $report->reporter ? [
                'id' => $report->reporter->id,
                'first_name' => $report->reporter->first_name,
                'last_name' => $report->reporter->last_name,
            ] : null,
            'reviewer' => $report->reviewer ? [
                'id' => $report->reviewer->id,
                'first_name' => $report->reviewer->first_name,
                'last_name' => $report->reviewer->last_name,
            ] : null,
            'reviewed_at' => $report->reviewed_at,
            'resolution_note' => $report->resolution_note,
            'target' => $this->formatTarget($report),
            'created_at' => $report->created_at,
        ];
    }

    private function formatTarget(Report $report): ?array
    {
        if ($report->reportable_type === Message::class) {
            $message = Message::find($report->reportable_id);

            return [
                'type' => 'message',
                'id' => (int) $report->reportable_id,
                'conversation_id' => $message ? (int) $message->conversation_id : null,
                'sender_id' => $message ? (int) $message->sender_id : null,
                // Fall back to the snapshot if the message was hard-deleted.
                'body' => $message?->body ?? $report->snapshot_body,
                'hidden_at' => $message?->hidden_at,
                'created_at' => $message?->created_at,
            ];
        }

        if ($report->reportable_type === Conversation::class) {
            $conversation = Conversation::find($report->reportable_id);

            return [
                'type' => 'conversation',
                'id' => (int) $report->reportable_id,
                'host_id' => $conversation ? (int) $conversation->host_id : null,
                'initiator_id' => $conversation ? (int) $conversation->initiator_id : null,
                'closed_at' => $conversation?->closed_at,
                'messages' => $conversation ? $this->conversationTail($conversation) : [],
            ];
        }

        $reported = User::find($report->reportable_id);

        return [
            'type' => 'user',
            'id' => (int) $report->reportable_id,
            'first_name' => $reported?->first_name,
            'last_name' => $reported?->last_name,
            'suspended_at' => $reported?->suspended_at,
        ];
    }

    /**
     * A bounded tail of a reported conversation, for moderator context. This is
     * the reported content, not a general conversation browser.
     *
     * @return array<int, array<string, mixed>>
     */
    private function conversationTail(Conversation $conversation): array
    {
        return Message::query()
            ->where('conversation_id', $conversation->id)
            ->orderByDesc('id')
            ->limit(20)
            ->get()
            ->sortBy('id')
            ->values()
            ->map(fn (Message $message) => [
                'id' => (int) $message->id,
                'sender_id' => (int) $message->sender_id,
                'body' => $message->body,
                'hidden_at' => $message->hidden_at,
                'created_at' => $message->created_at,
            ])
            ->all();
    }
}
