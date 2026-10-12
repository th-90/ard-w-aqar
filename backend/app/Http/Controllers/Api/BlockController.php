<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Block;
use App\Models\Conversation;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * User-level blocks for in-app chat (ROADMAP 12.8).
 *
 * A block is only available against someone you already share a conversation
 * with — there is no user-search surface, so this cannot be used to block
 * arbitrary strangers. The effect on messaging is mutual (see Block).
 */
class BlockController extends Controller
{
    /**
     * GET /blocks — users the authenticated account has blocked.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $blocks = Block::query()
            ->where('blocker_id', $user->id)
            ->with('blocked:id,first_name,last_name,profile_picture')
            ->latest('id')
            ->get();

        return response()->json([
            'data' => $blocks->map(fn (Block $block) => [
                'user' => $block->blocked ? [
                    'id' => $block->blocked->id,
                    'first_name' => $block->blocked->first_name,
                    'last_name' => $block->blocked->last_name,
                    'profile_picture_url' => $block->blocked->profile_picture
                        ? '/storage/'.$block->blocked->profile_picture
                        : null,
                ] : null,
                'created_at' => $block->created_at,
            ])->values(),
        ]);
    }

    /**
     * POST /blocks — block a user you share a conversation with.
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'user_id' => ['required', 'integer'],
        ]);

        $targetId = (int) $validated['user_id'];

        if ($targetId === (int) $user->id) {
            return response()->json([
                'message' => 'You cannot block yourself.',
            ], 422);
        }

        // Uniform 404 for "no such user" and "no shared conversation" so this
        // is not a user-existence oracle (security-expert Finding 8).
        $target = User::find($targetId);

        if (! $target || ! Conversation::existsBetween((int) $user->id, $targetId)) {
            abort(404, 'User not found.');
        }

        $block = Block::query()
            ->where('blocker_id', $user->id)
            ->where('blocked_id', $targetId)
            ->first();

        $created = false;

        if (! $block) {
            $block = new Block;
            $block->blocker_id = $user->id;
            $block->blocked_id = $targetId;
            $block->save();
            $created = true;
        }

        return response()->json([
            'message' => 'User blocked.',
            'data' => ['user_id' => $targetId],
        ], $created ? 201 : 200);
    }

    /**
     * DELETE /blocks/{user} — unblock. Idempotent.
     */
    public function destroy(Request $request, int $userId): JsonResponse
    {
        $user = $request->user();

        Block::query()
            ->where('blocker_id', $user->id)
            ->where('blocked_id', $userId)
            ->delete();

        return response()->json(['message' => 'User unblocked.']);
    }
}
