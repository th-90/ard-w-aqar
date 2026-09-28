<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Passport\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * The attributes that are mass assignable.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'first_name',
        'middle_name',
        'last_name',
        'phone_number',
        'country',
        'profile_picture',
        'email',
        'password',
        'role_id',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var array<int, string>
     */
    protected $hidden = [
        'password',
        'remember_token',
        'password_set_at',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'password_set_at' => 'datetime',
        ];
    }

    /**
     * Get the role that owns the user.
     */
    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class, 'role_id');
    }

    /**
     * Get the provider identities linked to this account.
     */
    public function socialAccounts(): HasMany
    {
        return $this->hasMany(SocialAccount::class);
    }

    /**
     * Whether this account has a password of its own, as opposed to being
     * provisioned purely from a provider sign-in (which still stores an
     * unguessable placeholder). Used to decide whether the "set password"
     * flow should be offered.
     */
    public function hasPassword(): bool
    {
        return $this->password_set_at !== null;
    }

    /**
     * Check if the user has a specific permission.
     */
    public function hasPermission(string $permission): bool
    {
        if ($this->role && $this->role->permissions) {
            return $this->role->permissions->contains('slug', $permission);
        }

        return false;
    }

    /**
     * Get all favourites (polymorphic across Sale, RentPersonal, RentBusiness).
     */
    public function favourites()
    {
        return $this->hasMany(Favourite::class);
    }

    /**
     * Bookings made BY this user (as a renter).
     */
    public function bookingsAsRenter()
    {
        return $this->hasMany(Booking::class, 'renter_id');
    }

    /**
     * Bookings received on this user's listings (as a host).
     */
    public function bookingsAsHost()
    {
        return $this->hasMany(Booking::class, 'host_id');
    }

    /**
     * Sales listed by this user.
     */
    public function sales()
    {
        return $this->hasMany(Sale::class);
    }

    /**
     * Personal rentals listed by this user.
     */
    public function rentPersonals()
    {
        return $this->hasMany(RentPersonal::class);
    }

    /**
     * Business rentals listed by this user.
     */
    public function rentBusinesses()
    {
        return $this->hasMany(RentBusiness::class);
    }

    /**
     * Ratings written by this user (as a rater).
     */
    public function ratingsWritten()
    {
        return $this->hasMany(Rating::class, 'rater_id');
    }

    /**
     * Ratings received by this user (as a host).
     */
    public function ratingsReceived()
    {
        return $this->hasMany(Rating::class, 'host_id');
    }
}
