<?php

use App\Exceptions\SocialAuthException;
use App\Http\Middleware\EnsureUserIsNotSuspended;
use App\Http\Middleware\ForceHttps;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->append(ForceHttps::class);

        // A suspended account is refused on every authenticated request, so a
        // token minted before the suspension cannot be used afterwards.
        $middleware->alias([
            'not-suspended' => EnsureUserIsNotSuspended::class,
        ]);

        // For API requests, return 401 JSON instead of attempting
        // to redirect to a "login" route (which doesn't exist).
        $middleware->redirectGuestsTo(function (Request $request) {
            if ($request->is('api/*')) {
                return null;
            }

            return '/login';
        });

        $trustedProxies = array_values(array_filter(array_map(
            static fn (string $proxy): string => trim($proxy),
            explode(',', (string) env('TRUSTED_PROXIES', ''))
        )));

        if (in_array('*', $trustedProxies, true)) {
            throw new InvalidArgumentException('TRUSTED_PROXIES must not contain a wildcard.');
        }

        if ($trustedProxies !== []) {
            $middleware->trustProxies(
                $trustedProxies,
                Request::HEADER_X_FORWARDED_FOR
                | Request::HEADER_X_FORWARDED_HOST
                | Request::HEADER_X_FORWARDED_PORT
                | Request::HEADER_X_FORWARDED_PROTO
                | Request::HEADER_X_FORWARDED_AWS_ELB
            );
        }
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // A refused provider flow is a client-correctable outcome, not a
        // server fault, so it answers 422 with the coarse message plus a
        // machine-readable `reason` the client can branch on. The browser
        // callback never reaches here — it catches this itself and redirects.
        $exceptions->render(function (SocialAuthException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return response()->json([
                    'message' => $e->getMessage(),
                    'reason' => $e->reason,
                ], 422);
            }

            return null;
        });
    })->create();
