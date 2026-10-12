<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * One row per contact-info reveal on a public profile.
 *
 * Written by UserProfileController::contactInfoFor() whenever a viewer other
 * than the owner is shown an opted-in email/phone. Stores no raw PII — only
 * which fields were revealed — so it is safe to retain as an audit trail and
 * to count for the distinct-target velocity cap.
 *
 * See audits/2026-10-12-security-expert-profile-contact-exposure.md.
 */
class ContactReveal extends Model
{
    /**
     * Append-only: rows are never updated, so there is no updated_at.
     */
    public $timestamps = false;

    protected $fillable = [
        'viewer_id',
        'target_id',
        'ip',
        'revealed_email',
        'revealed_phone',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'revealed_email' => 'boolean',
            'revealed_phone' => 'boolean',
            'created_at' => 'datetime',
        ];
    }
}
