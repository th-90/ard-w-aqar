<?php

namespace App\Providers;

use App\Models\RentBusiness;
use App\Models\RentPersonal;
use App\Models\Sale;
use App\Policies\RentBusinessPolicy;
use App\Policies\RentPersonalPolicy;
use App\Policies\SalePolicy;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Laravel\Passport\Passport;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Token TTLs are captured by PassportServiceProvider::register() when it
        // registers the grants, so these must be set here (not in boot()). Our
        // auth/login uses createToken() → PersonalAccessGrant, so the personal
        // TTL is the one that drives client sessions; tokensExpireIn() covers
        // the other grant types for consistency.
        //
        // Short-lived (24h): clients re-login via the 401 interceptor (no
        // refresh-token flow yet). Existing tokens keep their original
        // expires_at (Passport looks it up per request).
        Passport::tokensExpireIn(now()->addHours(24));
        Passport::personalAccessTokensExpireIn(now()->addHours(24));
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        RateLimiter::for('login', function (Request $request): Limit {
            $email = $request->input('email');

            return Limit::perMinute(5)->by(
                $request->ip().'|'.(is_string($email) ? Str::lower($email) : '')
            );
        });

        RateLimiter::for('register', function (Request $request): Limit {
            return Limit::perMinute(3)->by($request->ip());
        });

        RateLimiter::for('profile-update', function (Request $request): Limit {
            return Limit::perMinute(10)->by(
                'user:'.($request->user()?->getAuthIdentifier() ?? $request->ip())
            );
        });

        // Public profile reads now disclose opted-in contact details, so this
        // endpoint is the one place an authenticated account could sweep ids to
        // harvest email/phone. The group's throttle:300,1 is keyed per user id,
        // which gives every account its own generous bucket; this adds a tighter
        // per user+IP cap specifically to blunt enumeration. See
        // audits/2026-10-12-security-expert-profile-contact-exposure.md.
        RateLimiter::for('profile-contact', function (Request $request): Limit {
            return Limit::perMinute(60)->by(
                'user:'.($request->user()?->getAuthIdentifier() ?? 'anon').'|'.$request->ip()
            );
        });

        // Chat: thread creation is the abuse-sensitive verb (first contact),
        // so it is capped tightly per user. See
        // audits/2026-10-12-security-expert-in-app-chat-threat-model.md
        // (Finding 2).
        RateLimiter::for('chat-start', function (Request $request): array {
            return [
                Limit::perMinute(10)->by(
                    'user:'.($request->user()?->getAuthIdentifier() ?? $request->ip())
                ),
                // IP-keyed so a farm of cheap accounts on one host cannot evade
                // the per-account limit (security-expert Finding 9).
                Limit::perMinute(30)->by('ip:'.$request->ip()),
            ];
        });

        // Chat: message flood / harassment / phishing-volume control.
        RateLimiter::for('chat-send', function (Request $request): Limit {
            return Limit::perMinute(30)->by(
                'user:'.($request->user()?->getAuthIdentifier() ?? $request->ip())
            );
        });

        // Chat: generous for a 10s poll cadence with several tabs, but bounded
        // so a client bug cannot become a self-inflicted DoS.
        RateLimiter::for('chat-poll', function (Request $request): Limit {
            return Limit::perMinute(120)->by(
                'user:'.($request->user()?->getAuthIdentifier() ?? $request->ip())
            );
        });

        RateLimiter::for('email-verification', function (Request $request): Limit {
            return Limit::perMinute(3)->by(
                'user:'.($request->user()?->getAuthIdentifier() ?? $request->ip())
            );
        });

        RateLimiter::for('host-verification', function (Request $request): Limit {
            return Limit::perMinute(5)->by(
                'user:'.($request->user()?->getAuthIdentifier() ?? $request->ip())
            );
        });

        RateLimiter::for('email-verification-confirm', function (Request $request): Limit {
            return Limit::perMinute(10)->by($request->ip());
        });

        RateLimiter::for('password-forgot', function (Request $request): Limit {
            $email = $request->input('email');

            return Limit::perMinute(3)->by(
                $request->ip().'|'.(is_string($email) ? Str::lower($email) : '')
            );
        });

        RateLimiter::for('password-reset', function (Request $request): Limit {
            return Limit::perMinute(5)->by($request->ip());
        });

        // Starting a provider redirect is unauthenticated and cheap, but each
        // one is a real round trip to Google/Apple, so it is capped per IP.
        RateLimiter::for('social-auth-start', function (Request $request): Limit {
            return Limit::perMinute(20)->by($request->ip());
        });

        // The callback is where an unverified authorization code is presented.
        // Capped tightly per IP+provider.
        RateLimiter::for('social-auth-callback', function (Request $request): Limit {
            return Limit::perMinute(30)->by($request->ip().'|'.$request->route('provider', ''));
        });

        // Redeeming an exchange code mints a real bearer token, so it is held
        // to the same budget as a password login.
        RateLimiter::for('social-auth-exchange', function (Request $request): Limit {
            return Limit::perMinute(10)->by($request->ip());
        });

        // Setting a first password is a credential-setting action, so it is
        // held to the same per-user budget as a password reset.
        RateLimiter::for('password-set', function (Request $request): Limit {
            return Limit::perMinute(5)->by(
                'user:'.($request->user()?->getAuthIdentifier() ?? $request->ip())
            );
        });

        // Link/unlink act on the authenticated account.
        RateLimiter::for('social-auth-manage', function (Request $request): Limit {
            return Limit::perMinute(10)->by(
                'user:'.($request->user()?->getAuthIdentifier() ?? $request->ip())
            );
        });

        ResetPassword::createUrlUsing(function (object $notifiable, string $token): string {
            return URL::temporarySignedRoute(
                'auth.password.reset.link',
                now()->addMinutes((int) config('auth.passwords.users.expire', 60)),
                [
                    'token' => $token,
                    'email' => $notifiable->getEmailForPasswordReset(),
                ]
            );
        });

        Gate::policy(Sale::class, SalePolicy::class);
        Gate::policy(RentPersonal::class, RentPersonalPolicy::class);
        Gate::policy(RentBusiness::class, RentBusinessPolicy::class);
    }
}
