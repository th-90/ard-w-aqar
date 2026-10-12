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
        'show_email_publicly',
        'show_phone_publicly',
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
        'suspended_at',
        'suspension_reason',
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
            'show_email_publicly' => 'boolean',
            'show_phone_publicly' => 'boolean',
            'suspended_at' => 'datetime',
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
     * Ratings received by this user (as a host).
     */
    public function ratingsReceived()
    {
        return $this->hasMany(Rating::class, 'host_id');
    }

    /**
     * Chat threads received on this user's listings (as a host).
     */
    public function conversationsAsHost(): HasMany
    {
        return $this->hasMany(Conversation::class, 'host_id');
    }

    /**
     * Chat threads this user opened (as the non-owner participant).
     */
    public function conversationsAsInitiator(): HasMany
    {
        return $this->hasMany(Conversation::class, 'initiator_id');
    }

    /**
     * Whether this account is suspended (ROADMAP 12.8). A suspended account
     * cannot sign in and its existing tokens are revoked.
     */
    public function isSuspended(): bool
    {
        return $this->suspended_at !== null;
    }

    /**
     * Users this account has blocked.
     */
    public function blocksMade(): HasMany
    {
        return $this->hasMany(Block::class, 'blocker_id');
    }

    /**
     * Users who have blocked this account.
     */
    public function blocksReceived(): HasMany
    {
        return $this->hasMany(Block::class, 'blocked_id');
    }
}
