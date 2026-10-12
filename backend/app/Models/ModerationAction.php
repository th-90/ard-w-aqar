<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Append-only moderation audit row (ROADMAP 12.8).
 *
 * SECURITY: never stores message bodies — only actor, action, target ids and
 * an optional note (security-expert Finding 5).
 */
class ModerationAction extends Model
{
    public const UPDATED_AT = null;

    public const ACTION_DISMISS = 'dismiss';

    public const ACTION_HIDE_MESSAGE = 'hide_message';

    public const ACTION_CLOSE_CONVERSATION = 'close_conversation';

    public const ACTION_SUSPEND_USER = 'suspend_user';

    public const ACTION_UNSUSPEND_USER = 'unsuspend_user';

    protected $fillable = [];

    protected function casts(): array
    {
        return [
            'created_at' => 'datetime',
        ];
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(Report::class);
    }

    /**
     * Record an action. Explicit assignment keeps every column server-owned.
     */
    public static function record(
        ?int $actorId,
        string $action,
        ?int $reportId = null,
        ?string $targetType = null,
        ?int $targetId = null,
        ?string $note = null,
    ): self {
        $row = new self;
        $row->actor_id = $actorId;
        $row->action = $action;
        $row->report_id = $reportId;
        $row->target_type = $targetType;
        $row->target_id = $targetId;
        $row->note = $note;
        $row->created_at = now();
        $row->save();

        return $row;
    }
}
