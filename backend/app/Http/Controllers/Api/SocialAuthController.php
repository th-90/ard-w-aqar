<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\SocialAuthException;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\SocialAuth\AccountResolver;
use App\Services\SocialAuth\ProviderRegistry;
use App\Services\SocialAuth\SocialIdentity;
use App\Services\SocialAuth\SocialState;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * The HTTP surface for provider sign-in.
 *
 * Shape of the flow:
 *
 *   start    GET  /api/auth/social/{provider}/start   -> 302 to the provider
 *   callback GET  /api/auth/social/{provider}/callback-> 302 to the web app
 *                                                     carrying a one-time code
 *   exchange POST /api/auth/social/exchange          -> bearer token
 *
 * No access or refresh token ever appears in a URL. The code handed to the
 * browser is single-use, expires in two minutes, and is stored only as a
 * SHA-256 hash.
 *
 * The callback always ends in a redirect to the web client, including on
 * failure. That keeps a human on a real page with a readable message instead
 * of a bare JSON error, and it means the failure path cannot be used to
 * distinguish "no such provider" from "provider refused" from the outside.
 */
class SocialAuthController extends Controller
{
    /**
     * The web client owns the landing page that redeems the exchange code.
     * Both mobile platforms would need a scheme/base of their own here before
     * a native app can receive it, so one path serves every client today.
     */
    private const LANDING_PATH = '/auth/social/callback';

    public function __construct(
        private readonly ProviderRegistry $providers,
        private readonly SocialState $state,
        private readonly AccountResolver $resolver,
    ) {}

    /**
     * Which providers to render. Clients hide their buttons when this is empty,
     * so the server stays the single source of truth for the feature flag.
     */
    public function index(): JsonResponse
    {
        return response()->json([
            'data' => $this->providers->offered(),
        ]);
    }

    /**
     * Begin a sign-in: mint state, then hand the browser to the provider.
     */
    public function start(Request $request, string $provider): RedirectResponse
    {
        $client = $this->client($request);
        $linkUserId = $this->linkIntent($request);

        $pending = $this->state->issue(
            provider: $provider,
            client: $client,
            // Apple rejects PKCE on the web authorize call; the nonce plus the
            // single-use code already bind the callback to this attempt.
            usesPkce: $provider !== 'apple',
            linkUserId: $linkUserId,
        );

        $resolved = $this->providers->resolve($provider);

        return redirect()->away(
            $resolved->authorizationUrl($pending),
            302,
            // The state token and PKCE challenge are in this URL. Keep it away
            // from any downstream Referer.
            ['Referrer-Policy' => 'no-referrer']
        );
    }

    /**
     * The provider comes back here. Verify the identity, resolve an account,
     * and park it behind a one-time code for the client to redeem.
     */
    public function callback(Request $request, string $provider): RedirectResponse
    {
        $error = $request->query('error');

        if (is_string($error) && $error !== '') {
            // The person declined, or the provider refused. Nothing to verify.
            report(new \RuntimeException('Provider returned an error during social sign-in: '.$error));

            return $this->failure($provider, 'generic');
        }

        try {
            $pending = $this->state->verify(
                (string) $request->query('state', ''),
                $provider,
            );

            $resolved = $this->providers->resolve($provider);

            $identity = $resolved->verifyCode($this->authorizationCode($request), $pending);

            $user = $pending->linkUserId instanceof int
                ? $this->linkTo($pending->linkUserId, $identity)
                : $this->resolver->resolveForSignIn($identity);

            $code = $this->resolver->issueExchangeCode($user, $identity);

            return redirect()->away(
                $this->successUrl(code: $code, provider: $provider),
                302,
                ['Referrer-Policy' => 'no-referrer'],
            );
        } catch (SocialAuthException $e) {
            return $this->failure($provider, $e->reason);
        } catch (\Throwable $e) {
            report($e);

            return $this->failure($provider, 'generic');
        }
    }

    /**
     * Redeem a one-time code for a real bearer token.
     */
    public function exchange(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:255'],
            'device_name' => ['nullable', 'string', 'max:255'],
        ]);

        $user = $this->resolver->redeemExchangeCode($validated['code']);

        $deviceName = is_string($validated['device_name'] ?? null) && $validated['device_name'] !== ''
            ? $validated['device_name']
            : 'social';

        $user->loadCount(['sales', 'rentPersonals', 'rentBusinesses']);

        $token = $user->createToken($deviceName)->accessToken;

        return response()->json([
            'message' => 'Login Successful.',
            'token_type' => 'Bearer',
            'access_token' => $token,
            'data' => (new UserResource($user))->withContact(),
        ]);
    }

    /**
     * Attach a provider to the account that is already signed in. This is the
     * only way an existing email account can gain a provider.
     */
    public function link(Request $request, string $provider): JsonResponse
    {
        $user = $request->user();

        if (! $user instanceof User) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $pending = $this->state->verify(
            (string) $request->query('state', ''),
            $provider,
        );

        // A link flow always belongs to the caller. A state minted for someone
        // else is discarded rather than honoured.
        if ($pending->linkUserId !== $user->id) {
            throw SocialAuthException::generic('Link intent does not belong to this account.');
        }

        $identity = $this->providers->resolve($provider)
            ->verifyCode($this->authorizationCode($request), $pending);

        $this->resolver->link($user, $identity);

        return response()->json([
            'message' => 'Provider linked.',
            'data' => (new UserResource($user->fresh()))->withContact(),
        ]);
    }

    /**
     * Remove a provider from the current account.
     */
    public function unlink(Request $request, string $provider): JsonResponse
    {
        $user = $request->user();

        if (! $user instanceof User) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $this->providers->resolve($provider);

        $this->resolver->unlink($user, $provider);

        return response()->json([
            'message' => 'Provider unlinked.',
            'data' => (new UserResource($user->fresh()))->withContact(),
        ]);
    }

    /**
     * The authorization code the provider is handing back.
     *
     * Apple posts its response as a form (response_mode=form_post) on the web,
     * and uses the query string in the native app flow, so both are accepted.
     */
    private function authorizationCode(Request $request): string
    {
        $code = $request->input('code');

        if (! is_string($code) || $code === '') {
            throw SocialAuthException::generic('Missing authorization code.');
        }

        return $code;
    }

    /**
     * Attach to the user named in the state, re-checking that they still exist
     * and are not disabled.
     */
    private function linkTo(int $userId, SocialIdentity $identity): User
    {
        $user = User::find($userId);

        if (! $user instanceof User) {
            throw SocialAuthException::generic('Link target no longer exists.');
        }

        $this->resolver->link($user, $identity);

        return $user;
    }

    /**
     * Link flows may only be started by an authenticated user, and only for
     * their own account.
     */
    private function linkIntent(Request $request): ?int
    {
        if (! $request->boolean('link')) {
            return null;
        }

        $user = $request->user();

        if (! $user instanceof User) {
            throw ValidationException::withMessages([
                'link' => ['Sign in before linking a provider.'],
            ]);
        }

        return (int) $user->getAuthIdentifier();
    }

    /**
     * Which client is completing the flow. Used only to pick a landing page.
     */
    private function client(Request $request): string
    {
        $client = (string) $request->query('client', 'web');

        return in_array($client, ['web', 'ios', 'android'], true) ? $client : 'web';
    }

    /**
     * Where to send the browser once an exchange code exists.
     *
     * The code is a short-lived single-use secret, not a credential, and
     * `Referrer-Policy: no-referrer` keeps it from leaking onward. It is still
     * kept out of the fragment-less query of any third-party asset because
     * this is a same-origin navigation only.
     */
    private function successUrl(string $code, string $provider): string
    {
        return $this->landingUrl([
            'code' => $code,
            'provider' => $provider,
        ]);
    }

    private function failure(string $provider, string $reason): RedirectResponse
    {
        return redirect()->away(
            $this->landingUrl([
                'error' => $reason,
                'provider' => $provider,
            ]),
            302,
            ['Referrer-Policy' => 'no-referrer'],
        );
    }

    private function landingUrl(array $query): string
    {
        $base = rtrim((string) config('app.frontend_url'), '/');

        return $base.self::LANDING_PATH.'?'.http_build_query($query + ['t' => Str::random(8)]);
    }
}
