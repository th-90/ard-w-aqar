<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\Report;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Abuse reports for in-app chat (ROADMAP 12.8).
 *
 * A report targets a conversation, a message, or a user. The reporter must be
 * a participant in the relevant conversation; a non-participant gets a uniform
 * 404 so the endpoint is not an existence oracle (security-expert Finding 8).
 */
class ReportController extends Controller
{
    /**
     * Client-facing target string → model class. The client never supplies a
     * class name (mirrors ConversationController::TYPE_MAP).
     */
    private const TYPE_MAP = [
        'conversation' => Conversation::class,
        'message' => Message::class,
        'user' => User::class,
    ];

    /**
     * POST /reports
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'reportable_type' => ['required', 'string', 'in:conversation,message,user'],
            'reportable_id' => ['required', 'integer'],
            'reason' => ['required', 'string', 'in:'.implode(',', Report::REASONS)],
            'details' => ['nullable', 'string', 'max:1000', 'required_if:reason,other'],
        ]);

        $type = $validated['reportable_type'];
        $id = (int) $validated['reportable_id'];
        $modelClass = self::TYPE_MAP[$type];

        $snapshotBody = null;

        if ($type === 'conversation') {
            if (! $this->conversationFor($user->id, $id)) {
                abort(404, 'Conversation not found.');
            }
        } elseif ($type === 'message') {
            $message = Message::find($id);

            if (! $message || ! $this->conversationFor($user->id, (int) $message->conversation_id)) {
                abort(404, 'Message not found.');
            }

            // Snapshot the body so the evidence survives the message being
            // hidden or hard-deleted (security-expert Finding 3).
            $snapshotBody = $message->body;
        } else {
            // A user report requires a shared conversation (no user-search
            // surface, and no reporting arbitrary strangers).
            if ($id === (int) $user->id
                || ! User::whereKey($id)->exists()
                || ! Conversation::existsBetween((int) $user->id, $id)) {
                abort(404, 'User not found.');
            }
        }

        // One open report per (reporter, target). A repeat is a no-op that
        // returns the existing report — no new queue item, and no probe that
        // reveals whether a report already exists (security-expert Finding 2).
        $existing = Report::query()
            ->where('reporter_id', $user->id)
            ->where('reportable_type', $modelClass)
            ->where('reportable_id', $id)
            ->where('status', Report::STATUS_OPEN)
            ->first();

        if ($existing) {
            return response()->json([
                'message' => 'Report received.',
                'data' => ['id' => $existing->id, 'status' => $existing->status],
            ]);
        }

        $report = new Report;
        $report->reporter_id = $user->id;
        $report->reportable_type = $modelClass;
        $report->reportable_id = $id;
        $report->reason = $validated['reason'];
        $report->details = $validated['details'] ?? null;
        $report->snapshot_body = $snapshotBody;
        $report->status = Report::STATUS_OPEN;
        $report->save();

        return response()->json([
            'message' => 'Report received.',
            'data' => ['id' => $report->id, 'status' => $report->status],
        ], 201);
    }

    /**
     * The conversation with the given id, only if the user participates.
     */
    private function conversationFor(int $userId, int $conversationId): ?Conversation
    {
        return Conversation::query()
            ->whereKey($conversationId)
            ->where(function ($q) use ($userId) {
                $q->where('host_id', $userId)->orWhere('initiator_id', $userId);
            })
            ->first();
    }
}
