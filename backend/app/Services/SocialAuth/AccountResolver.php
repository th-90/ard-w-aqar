<?php

namespace App\Services\SocialAuth;

use App\Exceptions\SocialAuthException;
use App\Models\Role;
use App\Models\SocialAccount;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * Decides what a verified provider identity means for a local account.
 *
 * Three outcomes, in this order:
 *
 *  1. LINK   — the identity is already attached to an account, or the flow was
 *              started by an authenticated user asking to attach it. Sign in
 *              or attach.
 *  2. REFUSE — no identity attached, but the email already has an account.
 *              We never merge on email. The person has to prove they own the
 *              password first, then link from inside the app.
 *  3. CREATE — no identity, no email collision. Provision a new account.
 *
 * Why email is not an account key: matching on email would let anyone who
 * registers the same address at a provider take over the local account. The
 * provider's own subject id is the only trustworthy link, and the
 * (provider, provider_user_id) unique index guarantees one identity cannot
 * belong to two accounts.
 */
final class AccountResolver
{
    /** Seconds an unclaimed exchange code stays redeemable. */
    public const CODE_TTL_SECONDS = 120;

    public function __construct(private readonly SocialAuthCodes $codes) {}

    /**
     * Resolve a verified identity into a local account, creating or refusing
     * as the rules above require.
     *
     * @throws SocialAuthException
     */
    public function resolveForSignIn(SocialIdentity $identity): User
    {
        $identity->assertUsable();

        $existing = $this->identityLink($identity->provider, $identity->providerUserId);

        if ($existing instanceof SocialAccount) {
            // Returning user: this provider identity is already ours.
            return $existing->user;
        }

        // No identity attached. A matching email is NOT permission to attach —
        // it is the exact case that must be refused.
        if ($this->emailIsTaken($identity->email)) {
            throw SocialAuthException::accountAlreadyExists();
        }

        return $this->provision($identity);
    }

    /**
     * Attach a verified provider identity to an already-authenticated user.
     *
     * @throws SocialAuthException
     */
    public function link(User $user, SocialIdentity $identity): void
    {
        $identity->assertUsable();

        $existing = $this->identityLink($identity->provider, $identity->providerUserId);

        if ($existing instanceof SocialAccount) {
            if ($existing->user_id === $user->id) {
                // Already linked; idempotent, and not an error worth failing on.
                return;
            }

            // Someone else's provider identity. Refuse rather than steal, and
            // do not hint at who owns it.
            throw SocialAuthException::providerAlreadyLinked();
        }

        DB::transaction(function () use ($user, $identity) {
            SocialAccount::create([
                'user_id' => $user->id,
                'provider' => $identity->provider,
                'provider_user_id' => $identity->providerUserId,
                'avatar' => $identity->sanitisedAvatar(),
            ]);
        });
    }

    /**
     * Detach a provider from the current user, refusing to remove the last
     * remaining way in.
     *
     * @throws SocialAuthException
     */
    public function unlink(User $user, string $provider): void
    {
        $link = SocialAccount::where('user_id', $user->id)
            ->where('provider', $provider)
            ->first();

        if (! $link instanceof SocialAccount) {
            throw SocialAuthException::generic('Provider is not linked to this account.');
        }

        // A social-only account with no providers left has no way to sign in
        // and no password. Losing that is worse than refusing the unlink.
        if (! $user->hasPassword() && $user->socialAccounts()->count() <= 1) {
            throw SocialAuthException::lastSignInMethod();
        }

        $link->delete();
    }

    /**
     * Park a verified identity behind a single-use code the client can redeem
     * for a bearer token, so no token ever travels in a URL.
     *
     * @throws SocialAuthException
     */
    public function issueExchangeCode(User $user, SocialIdentity $identity): string
    {
        $identity->assertUsable();

        $plain = Str::random(64);

        // Only the hash is stored, so a leaked dump of this table cannot be
        // redeemed by anyone.
        $this->codes->store($user, $identity->provider, $plain);

        return $plain;
    }

    /**
     * Redeem a code for its user. Single use: the row is claimed with a
     * conditional UPDATE so two concurrent redemptions cannot both win.
     *
     * @throws SocialAuthException
     */
    public function redeemExchangeCode(string $plain): User
    {
        $row = $this->codes->claim($plain);

        // Unknown, already used, expired, or the account has since gone: all
        // deliberately the same answer to the client.
        if ($row === null) {
            throw SocialAuthException::codeUnusable();
        }

        $user = $row->user;

        // The user may have been deleted between the callback and the
        // redemption, which cascades this row away, so a missing user is a
        // normal outcome and not a 500.
        if (! $user instanceof User) {
            throw SocialAuthException::codeUnusable();
        }

        return $user;
    }

    /**
     * Create a fresh account from a verified provider identity.
     */
    private function provision(SocialIdentity $identity): User
    {
        return DB::transaction(function () use ($identity) {
            $given = $identity->sanitisedGivenName();
            $family = $identity->sanitisedFamilyName();

            // Both name columns are NOT NULL, but a provider may supply
            // neither. Fall back to the local part of the email rather than
            // inventing a name, and never leave the row un-nameable.
            $fallback = Str::before((string) $identity->email, '@');

            $user = new User;
            $user->fill([
                'first_name' => $given ?: $fallback,
                'middle_name' => null,
                'last_name' => $family ?: $fallback,
                // A provider gives us no phone number and no country, so these
                // stay null until the user completes their profile. Setting
                // fake placeholders would pollute the unique phone index.
                'phone_number' => null,
                'country' => null,
                // Lowercased on the way in: a provider may report
                // `Ada@Example.test` for an address registered as
                // `ada@example.test`, and those must be the same account.
                'email' => Str::lower(trim((string) $identity->email)),
                // Unguessable, and never mailed or logged. The user is pushed
                // through the set-password flow instead.
                //
                // NOTE: assign through the model so the `hashed` cast runs.
                // A query-builder update() would store it in plaintext.
                'password' => Hash::make(Str::password(64)),
                'password_set_at' => null,
                'role_id' => Role::where('slug', 'user')->value('id'),
            ]);

            // Set directly rather than through fill(): email_verified_at is
            // deliberately NOT mass-assignable, and letting a provider set it
            // via an array would be exactly the wrong door to leave open.
            //
            // The provider has already verified this address, so the account
            // does not need our own verification email.
            $user->email_verified_at = now();

            $user->save();

            SocialAccount::create([
                'user_id' => $user->id,
                'provider' => $identity->provider,
                'provider_user_id' => $identity->providerUserId,
                'avatar' => $identity->sanitisedAvatar(),
            ]);

            return $user;
        });
    }

    /**
     * Is this address already in use, ignoring case?
     *
     * The `unique` rule and the unique index both defer to the column's
     * collation, which differs between MySQL and SQLite. Deciding an
     * auto-link refusal on that is a security decision taken by the database's
     * accident, so the comparison is made explicitly here. The exact match is
     * tried first to stay on the index; the LOWER() comparison is the
     * backstop for a row stored in a different case.
     */
    private function emailIsTaken(string $email): bool
    {
        $normalised = Str::lower(trim($email));

        if ($normalised === '') {
            return false;
        }

        return User::where('email', $normalised)->exists()
            || User::whereRaw('LOWER(email) = ?', [$normalised])->exists();
    }

    private function identityLink(string $provider, string $providerUserId): ?SocialAccount
    {
        return SocialAccount::where('provider', $provider)
            ->where('provider_user_id', $providerUserId)
            ->first();
    }
}
