<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class PropertyAmenity extends Model
{
    use HasFactory;

    protected $fillable = [
        'amenityable_type',
        'amenityable_id',
        'slug',
        'is_available',
        'description',
    ];

    protected function casts(): array
    {
        return [
            'is_available' => 'boolean',
        ];
    }

    /**
     * Get the owning amenityable model (RentPersonal or RentBusiness).
     */
    public function amenityable(): MorphTo
    {
        return $this->morphTo();
    }
}