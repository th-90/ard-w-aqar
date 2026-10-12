<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Booking extends Model
{
    use HasFactory;

    protected $fillable = [
        'rent_personal_id',
        'renter_id',
        'host_id',
        'check_in',
        'check_out',
        'nights',
        'nightly_rate',
        'subtotal',
        'commission',
        'host_payout',
        'total_paid',
        'status',
        'payment_intent_id',
        'payment_method',
        'payment_reference',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'check_in' => 'date',
            'check_out' => 'date',
            'nights' => 'integer',
            'nightly_rate' => 'decimal:2',
            'subtotal' => 'decimal:2',
            'commission' => 'decimal:2',
            'host_payout' => 'decimal:2',
            'total_paid' => 'decimal:2',
        ];
    }

    /**
     * Get the rental listing that was booked.
     */
    public function rentPersonal(): BelongsTo
    {
        return $this->belongsTo(RentPersonal::class);
    }

    /**
     * Get the user who made the booking.
     */
    public function renter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'renter_id');
    }

    /**
     * Get the user who owns the listing.
     */
    public function host(): BelongsTo
    {
        return $this->belongsTo(User::class, 'host_id');
    }

    /**
     * Get the rating submitted for this booking (if any).
     */
    public function rating(): HasOne
    {
        return $this->hasOne(Rating::class);
    }

    /**
     * Chat threads anchored to this booking.
     */
    public function conversations(): HasMany
    {
        return $this->hasMany(Conversation::class);
    }
}