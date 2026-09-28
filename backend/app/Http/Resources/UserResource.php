<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    protected bool $hideContact = true;

    public function withoutSensitive(): static
    {
        $this->hideContact = true;

        return $this;
    }

    public function withContact(): static
    {
        $this->hideContact = false;

        return $this;
    }

    public static function collectionWithContact($resource): AnonymousResourceCollection
    {
        $collection = static::collection($resource);
        $collection->collection->each(
            fn (self $userResource) => $userResource->withContact()
        );

        return $collection;
    }

    /**
     * Exhibit publicly visible identifiers of the user in the host/renter
     * "view profile" context — but NEVER the raw PII below.
     */
    public function publicIdentifiers(Request $request): array
    {
        $user = $this->resource;

        return [
            'id' => $user->id,
            'first_name' => $user->first_name,
            'middle_name' => $user->middle_name,
            'last_name' => $user->last_name,
            'role' => $user->role->slug ?? 'user',
            'profile_picture_url' => $user->profile_picture
                ? '/storage/'.$user->profile_picture
                : null,
            'has_listings' => (
                ($user->sales_count ?? 0) > 0
                || ($user->rent_personals_count ?? 0) > 0
                || ($user->rent_businesses_count ?? 0) > 0
            ),
        ];
    }

    /**
     * Transform the resource into an array.
     *
     * SECURITY: This resource explicitly whitelists which user fields
     * are exposed in API responses. Any field not listed here will never
     * be leaked.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'first_name' => $this->first_name,
            'middle_name' => $this->middle_name,
            'last_name' => $this->last_name,
            'email' => $this->hideContact ? null : $this->email,
            'phone_number' => $this->hideContact ? null : $this->phone_number,
            'country' => $this->country,
            'profile_picture_url' => $this->profile_picture
                ? '/storage/'.$this->profile_picture
                : null,
            'role' => $this->role->slug ?? 'user',
            'role_id' => $this->role_id,
            // Whether this user has any listings (used by frontend to show/hide
            // the "Go to Profile" dropdown item — no listings = no public profile).
            // Requires `withCount(['sales', 'rentPersonals', 'rentBusinesses'])`
            // on the query. Defaults to false if counts aren't loaded.
            'has_listings' => (
                ($this->sales_count ?? 0) > 0
                || ($this->rent_personals_count ?? 0) > 0
                || ($this->rent_businesses_count ?? 0) > 0
            ),
            'email_verified' => $this->email_verified_at !== null,
            // Drives the "choose a password" prompt for social-only accounts.
            // Gated behind withContact(): on a public profile this would say
            // how the account authenticates, which is nobody else's business.
            'has_password' => $this->hideContact ? null : $this->hasPassword(),
            // Which providers this person has connected, so the profile can
            // offer "Connect" and "Disconnect". Same gate as has_password for
            // the same reason: on someone else's profile it is not your
            // business how they sign in, and "disconnect Google" is exactly
            // the sort of thing worth not advertising.
            'linked_providers' => $this->hideContact ? null : $this->linkedProviders(),
            'created_at' => $this->created_at,
        ];
    }

    /**
     * Provider slugs attached to this account. Only ever reached through
     * withContact(), so the relation is not loaded on public reads.
     *
     * @return array<int, string>
     */
    private function linkedProviders(): array
    {
        return $this->socialAccounts
            ->pluck('provider')
            ->unique()
            ->values()
            ->all();
    }
}
