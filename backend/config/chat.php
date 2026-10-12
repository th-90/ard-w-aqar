<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Open-contact listings
    |--------------------------------------------------------------------------
    |
    | Open-contact listings (long-term personal, business, sale) let any
    | signed-in non-owner start a thread without a prior booking. The
    | security-expert flagged this as an unmoderated harassment/spam channel
    | until report/block + moderation exists (ROADMAP 12.8) — see
    | audits/2026-10-12-security-expert-in-app-chat-threat-model.md
    | (Findings 1 and 12).
    |
    | Default OFF: v1 ships only the booking-gated short-term personal path,
    | where both parties have already transacted.
    |
    | WARNING: 12.8 (report/block + moderation) is NOT sufficient to flip this
    | on. The security-expert's re-review (2026-10-12) found the remaining
    | controls — IP-keyed start limits and a verified-email gate — are still
    | needed, because email verification is currently nudge-only and a farm of
    | cheap accounts can otherwise open threads at scale. Do not flip this
    | without those controls.
    |
    */

    'open_contact_enabled' => env('CHAT_OPEN_CONTACT_ENABLED', false),

    /*
    |--------------------------------------------------------------------------
    | Distinct-target start cap
    |--------------------------------------------------------------------------
    |
    | A per-account velocity cap on how many DISTINCT hosts one account may
    | start a thread with inside the window. Complements the per-minute
    | throttle: a slow, wide spray across many hosts stays under the per-minute
    | limit but is exactly the harassment pattern this catches. Mirrors the
    | contact-reveal cap in config/profile.php.
    |
    */

    'start_distinct_host_cap' => env('CHAT_START_DISTINCT_HOST_CAP', 20),

    'start_distinct_host_window_minutes' => env('CHAT_START_DISTINCT_HOST_WINDOW_MINUTES', 60),

];
