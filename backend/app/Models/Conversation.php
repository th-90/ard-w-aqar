<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class Conversation extends Model
{
    use HasFactory;

    /**
     * SECURITY: every meaningful column is derived server-side — host_id and
     * initiator_id from the authenticated user + the listing, listable_* and
     * booking_id from the validated listing/booking reference. None is
     * mass-assignable, mirroring Rating's exclusion of its FK columns
     * (backend/app/Models/Rating.php:14-28). Create by explicit assignment.
     */
    protected $fillable = [];

    protected function casts(): array
    {
        return [
            'last_message_at' => 'datetime',
            'closed_at' => 'datetime',
        ];
    }

    // =========================================
    // Relationships
    // =========================================

    /**
     * The listing this thread is anchored to (Sale / RentPersonal / RentBusiness).
     *
     * May resolve to null after a delisting — callers must tolerate that.
     */
    public function listable(): MorphTo
    {
        return $this->morphTo();
    }

    /**
     * The listing owner.
     */
    public function host(): BelongsTo
    {
        return $this->belongsTo(User::class, 'host_id');
    }

    /**
     * The non-owner participant who opened the thread.
     */
    public function initiator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'initiator_id');
    }

    /**
     * The booking that authorised a short-term thread (null for open-contact).
     */
    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    public function latestMessage(): HasOne
    {
        return $this->hasOne(Message::class)->latestOfMany();
    }

    /**
     * The latest message a participant may see — a moderator-hidden message is
     * skipped so the inbox preview falls back to the previous visible one.
     */
    public function latestVisibleMessage(): HasOne
    {
        return $this->hasOne(Message::class)->whereNull('hidden_at')->latestOfMany();
    }

    /**
     * The moderator who closed the thread, if any.
     */
    public function closer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closed_by');
    }

    // =========================================
    // Helpers
    // =========================================

    /**
     * Whether the authenticated user is a participant in this thread.
     */
    public function hasParticipant(int $userId): bool
    {
        return (int) $this->host_id === $userId || (int) $this->initiator_id === $userId;
    }

    /**
     * The other participant's id, from the given user's point of view.
     */
    public function counterpartIdFor(int $userId): int
    {
        return (int) $this->host_id === $userId
            ? (int) $this->initiator_id
            : (int) $this->host_id;
    }

    /**
     * A thread is read-only when a moderator has closed it, or when its
     * anchoring booking was cancelled. A cancelled booking must not leave a
     * live channel (security-expert Finding 3b; user decision 2026-10-12:
     * "read-only — hard stop").
     *
     * A block between the participants is ALSO read-only, but that check is
     * applied by the controller (ConversationController::isReadOnlyFor) so the
     * inbox can resolve it once for the whole page instead of per row.
     */
    public function isReadOnly(): bool
    {
        if ($this->closed_at !== null) {
            return true;
        }

        if ($this->booking_id === null) {
            return false;
        }

        $booking = $this->relationLoaded('booking') ? $this->booking : $this->booking()->first();

        return $booking !== null && $booking->status === 'cancelled';
    }

    /**
     * Whether the two given users share at least one conversation. Used to
     * gate blocking and user reports (there is no user-search surface).
     */
    public static function existsBetween(int $a, int $b): bool
    {
        return static::query()
            ->where(function (Builder $q) use ($a, $b) {
                $q->where('host_id', $a)->where('initiator_id', $b);
            })
            ->orWhere(function (Builder $q) use ($a, $b) {
                $q->where('host_id', $b)->where('initiator_id', $a);
            })
            ->exists();
    }
}
