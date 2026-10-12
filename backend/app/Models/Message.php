<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Message extends Model
{
    use HasFactory;

    /**
     * Append-only in v1 (no edit/delete), so no updated_at. Same intent as
     * ImpersonationAudit (backend/app/Models/ImpersonationAudit.php:10).
     */
    public const UPDATED_AT = null;

    /**
     * SECURITY: conversation_id comes from the route model, sender_id from
     * $request->user(). Only the body is mass-assignable. read_at is written
     * by the read endpoint via an explicit query-builder update.
     */
    protected $fillable = ['body'];

    protected function casts(): array
    {
        return [
            'read_at' => 'datetime',
            'created_at' => 'datetime',
            'hidden_at' => 'datetime',
        ];
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }

    /**
     * The moderator who hid the message, if any.
     */
    public function hiddenBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'hidden_by');
    }

    /**
     * Messages a participant may see. A moderator-hidden message is excluded
     * from the feed, previews and unread counts but retained in the DB for
     * evidence (security-expert Finding 8).
     */
    public function scopeVisible(Builder $query): Builder
    {
        return $query->whereNull('hidden_at');
    }
}
