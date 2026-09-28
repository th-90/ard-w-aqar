<?php

namespace App\Models;

use App\Support\SocialAuth;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SocialAccount extends Model
{
    protected $fillable = [
        'user_id',
        'provider',
        'provider_user_id',
        'avatar',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Keep the provider slug inside the configured allow-list so an
     * unexpected value can never reach the database through mass assignment.
     */
    public function setProviderAttribute(?string $value): void
    {
        $provider = $value === null ? null : mb_strtolower(trim($value));

        if ($provider !== null && ! in_array($provider, SocialAuth::providers(), true)) {
            throw new \InvalidArgumentException('Unsupported social auth provider.');
        }

        $this->attributes['provider'] = $provider;
    }

    /**
     * The provider's subject id is the account key, so it is stored exactly as
     * the provider reports it apart from surrounding whitespace. Without this
     * " sub-3 " and "sub-3" would both insert, splitting one person across
     * two rows and defeating the uniqueness guarantee.
     */
    public function setProviderUserIdAttribute(?string $value): void
    {
        $id = $value === null ? null : trim($value);

        if ($id === null || $id === '') {
            throw new \InvalidArgumentException('Provider user id is required.');
        }

        $this->attributes['provider_user_id'] = $id;
    }

    /**
     * The avatar is an off-site URL supplied by the provider, so it is
     * restricted to http(s) and stored without ever being trusted as markup.
     */
    public function setAvatarAttribute(?string $value): void
    {
        if ($value === null || $value === '') {
            $this->attributes['avatar'] = null;

            return;
        }

        $url = trim($value);
        $scheme = mb_strtolower((string) parse_url($url, PHP_URL_SCHEME));

        if (! in_array($scheme, ['http', 'https'], true)) {
            throw new \InvalidArgumentException('Avatar must be an http or https URL.');
        }

        $this->attributes['avatar'] = $url;
    }
}
