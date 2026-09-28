<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | Restrictive by design (audit S6): only the two SPA dev origins plus the
    | Capacitor WebView origins are allowed. Bearer tokens are used, so
    | credentials are never sent. Production origins must be locked down to
    | the real domains before launch.
    |
    */

    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:8100',
        'http://127.0.0.1:8100',
        // Capacitor/Android WebView origin
        'capacitor://localhost',
        // iOS WKWebView serves local content over file:// with a null origin
        'http://localhost',
    ],

    /*
    | Dev LAN access to the mobile app (192.168.x.x:8100 / :5173) is covered
    | by a pattern so the API stays usable from a phone without listing every
    | IP. Nothing else on the network is let through.
    */
    'allowed_origins_patterns' => [
        '#^http://192\.168\.\d{1,3}\.\d{1,3}:(5173|8100)$#',
    ],

    'allowed_headers' => [
        'Content-Type',
        'Accept',
        'Authorization',
        'X-Requested-With',
        'Origin',
    ],

    'exposed_headers' => ['X-RateLimit-Remaining', 'X-RateLimit-Limit'],

    'max_age' => 0,

    'supports_credentials' => false,

];