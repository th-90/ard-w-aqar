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
    | where both parties have already transacted. Flip to true only once
    | 12.8 (report/block + moderation) has shipped.
    |
    */

    'open_contact_enabled' => env('CHAT_OPEN_CONTACT_ENABLED', false),

];
