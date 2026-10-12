<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A user-level block between two chat participants (ROADMAP 12.8).
 *
 * Directional row (blocker → blocked) with a mutual messaging effect. Keyed
 * user↔user so it covers every listing the blocker owns, not just the one the
 * two were talking about (security-expert Finding 4).
 */
class Block extends Model
{
    /**
     * SECURITY: both ids are server-derived (blocker from $request->user(),
     * blocked from the validated target). Nothing is mass-assignable, mirroring
     * Conversation/Message and Rating's exclusion of its FK columns.
     */
    protected $fillable = [];

    public function blocker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'blocker_id');
    }

    public function blocked(): BelongsTo
    {
        return $this->belongsTo(User::class, 'blocked_id');
    }

    /**
     * Whether a block exists between two users in EITHER direction.
     *
     * The effect is mutual, so a single check covers both "I blocked them" and
     * "they blocked me".
     */
    public static function existsBetween(int $a, int $b): bool
    {
        return static::query()
            ->where(function (Builder $q) use ($a, $b) {
                $q->where('blocker_id', $a)->where('blocked_id', $b);
            })
            ->orWhere(function (Builder $q) use ($a, $b) {
                $q->where('blocker_id', $b)->where('blocked_id', $a);
            })
            ->exists();
    }

    /**
     * Ids the given user has blocked (used to hide threads from their inbox).
     *
     * @return array<int, int>
     */
    public static function blockedIdsFor(int $userId): array
    {
        return static::query()
            ->where('blocker_id', $userId)
            ->pluck('blocked_id')
            ->map(fn ($id) => (int) $id)
            ->all();
    }

    /**
     * Ids of users who have blocked the given user.
     *
     * @return array<int, int>
     */
    public static function blockerIdsFor(int $userId): array
    {
        return static::query()
            ->where('blocked_id', $userId)
            ->pluck('blocker_id')
            ->map(fn ($id) => (int) $id)
            ->all();
    }
}
