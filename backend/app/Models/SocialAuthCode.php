<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A single-use, short-lived claim on a successful provider sign-in.
 *
 * The redeemable secret is `code_hash` (SHA-256 of the code) and is never
 * serialised into an API response. See App\Services\SocialAuth\SocialAuthCodes.
 */
class SocialAuthCode extends Model
{
    protected $fillable = [
        'user_id',
        'provider',
        'code_hash',
        'expires_at',
    ];

    /**
     * `code_hash` is excluded outright: it is a credential. Even a hashed
     * value has no business in a log line or a debug response.
     */
    protected $hidden = [
        'code_hash',
    ];

    protected function casts(): array
    {
        return [
            'used_at' => 'datetime',
            'expires_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
