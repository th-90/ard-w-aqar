<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class Rating extends Model
{
    use HasFactory;

    /**
     * Mass-assignable fields.
     *
     * SECURITY: `rater_id`, `host_id`, `rateable_type`, `rateable_id`, and
     * `booking_id` are intentionally NOT fillable. They are derived on the
     * server from the authenticated user + the referenced booking. This
     * prevents a malicious payload from rating arbitrary hosts/listings.
     */
    protected $fillable = [
        'listing_rating',
        'host_rating',
        'review',
        'host_response',
        'host_responded_at',
    ];

    protected function casts(): array
    {
        return [
            'listing_rating' => 'integer',
            'host_rating' => 'integer',
            'host_responded_at' => 'datetime',
        ];
    }

    // =========================================
    // Relationships
    // =========================================

    /**
     * The booking this rating belongs to.
     */
    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    /**
     * The user who wrote the rating (the renter).
     */
    public function rater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'rater_id');
    }

    /**
     * The host being rated.
     */
    public function host(): BelongsTo
    {
        return $this->belongsTo(User::class, 'host_id');
    }

    /**
     * The listing being rated (RentPersonal today; more types possible later).
     */
    public function rateable(): MorphTo
    {
        return $this->morphTo();
    }
}