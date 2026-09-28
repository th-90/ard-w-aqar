<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Social authentication
    |--------------------------------------------------------------------------
    |
    | Master switch for provider sign-in. Defaults to false so the feature is
    | completely inert until real provider credentials exist. The clients
    | read this through GET /api/auth/social/providers and hide their buttons
    | while it is off, so a half-configured deployment cannot offer a sign-in
    | option that cannot work.
    |
    | Credentials are read from the environment only. Never commit real
    | values and never ship placeholder secrets: a non-empty fake secret is
    | worse than none, because it makes the provider look configured.
    |
    */

    'enabled' => (bool) env('SOCIAL_AUTH_ENABLED', false),

    /*
    |--------------------------------------------------------------------------
    | Providers
    |--------------------------------------------------------------------------
    |
    | The keys below are the canonical allow-list of provider slugs. A slug
    | that is not in this list is rejected by the SocialAccount model and by
    | request validation, so no unrecognised provider can be linked to a user.
    |
    | Each provider additionally needs its own enabled flag plus credentials
    | before it can be offered. 'redirect' must be the exact callback URL
    | registered with the provider, including the path.
    |
    */

    'providers' => [
        'google' => [
            'enabled' => (bool) env('SOCIAL_AUTH_GOOGLE_ENABLED', false),
            'client_id' => env('SOCIAL_AUTH_GOOGLE_CLIENT_ID'),
            'client_secret' => env('SOCIAL_AUTH_GOOGLE_CLIENT_SECRET'),
            'redirect' => env('SOCIAL_AUTH_GOOGLE_REDIRECT'),
        ],

        'apple' => [
            'enabled' => (bool) env('SOCIAL_AUTH_APPLE_ENABLED', false),
            'client_id' => env('SOCIAL_AUTH_APPLE_CLIENT_ID'),
            'redirect' => env('SOCIAL_AUTH_APPLE_REDIRECT'),

            // Apple has no stored client secret. It is a short-lived JWT that
            // we sign on demand with the team key below, so there is no
            // long-lived secret for Apple to leak.
            'team_id' => env('SOCIAL_AUTH_APPLE_TEAM_ID'),
            'key_id' => env('SOCIAL_AUTH_APPLE_KEY_ID'),
            'private_key' => env('SOCIAL_AUTH_APPLE_PRIVATE_KEY'),
        ],
    ],
];
