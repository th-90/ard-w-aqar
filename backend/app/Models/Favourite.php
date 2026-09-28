<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class Favourite extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'favouritable_type',
        'favouritable_id',
    ];

    /**
     * Get the user who favourited the item.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Get the favourited item (Sale, RentPersonal, or RentBusiness).
     */
    public function favouritable(): MorphTo
    {
        return $this->morphTo();
    }
}