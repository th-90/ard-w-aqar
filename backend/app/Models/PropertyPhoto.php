<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class PropertyPhoto extends Model
{
    use HasFactory;

    protected $fillable = [
        'photoable_type',
        'photoable_id',
        'path',
        'original_name',
        'is_primary',
        'order',
    ];

    protected function casts(): array
    {
        return [
            'is_primary' => 'boolean',
            'order' => 'integer',
        ];
    }

    /**
     * Get the owning photoable model (Sale, RentPersonal, or RentBusiness).
     */
    public function photoable(): MorphTo
    {
        return $this->morphTo();
    }

    /**
     * Get the full public URL for the photo.
     */
    /**
     * Host-relative URL (e.g. "/storage/photos/..."). The dev Vite servers
     * proxy /storage, so these resolve correctly from any host/port the app
     * is served on without hardcoding a machine's hostname.
     */
    public function getUrlAttribute(): string
    {
        return '/storage/' . $this->path;
    }
}