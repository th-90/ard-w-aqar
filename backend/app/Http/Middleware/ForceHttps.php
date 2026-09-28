<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ForceHttps
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $this->allowsHttp($request) && ! $request->isSecure()) {
            return response()->json([
                'message' => 'HTTPS is required.',
            ], 426);
        }

        return $next($request);
    }

    private function allowsHttp(Request $request): bool
    {
        if (app()->environment('testing')) {
            return true;
        }

        return app()->environment('local') && $this->isLocalDevelopmentHost($request);
    }

    private function isLocalDevelopmentHost(Request $request): bool
    {
        $host = strtolower(trim($request->getHost(), '[]'));

        if (in_array($host, ['localhost', '127.0.0.1', '::1'], true)) {
            return true;
        }

        if (filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) === false) {
            return false;
        }

        $octets = array_map(
            static fn (string $octet): int => (int) $octet,
            explode('.', $host)
        );

        return
            $octets[0] === 10
            || ($octets[0] === 172 && $octets[1] >= 16 && $octets[1] <= 31)
            || ($octets[0] === 192 && $octets[1] === 168);
    }
}
