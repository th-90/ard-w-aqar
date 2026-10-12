<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Contact-reveal velocity guard
    |--------------------------------------------------------------------------
    |
    | A non-privileged viewer may reveal the contact details of at most this
    | many DISTINCT users within the window (minutes). Sequential reveals of
    | distinct users are the bulk-harvest signature; re-viewing a profile
    | already revealed in the window is free. Set the cap to 0 to disable.
    |
    | Enforced in UserProfileController::contactInfoFor(), counted from the
    | contact_reveals audit table. See
    | audits/2026-10-12-security-expert-profile-contact-exposure.md.
    */

    'contact_distinct_target_cap' => 30,

    'contact_distinct_target_window_minutes' => 60,

];
