<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Amenity lists per rental type
    |--------------------------------------------------------------------------
    |
    | Each amenity is stored by slug. The frontend supplies icons and labels.
    | The amenity payload is validated only as an array; the whitelist is
    | applied when saving — saveAmenities() iterates exactly these slugs and
    | ignores anything else the client sends.
    |
    */

    'rent-personal' => [
        'wifi',
        'ac',
        'furnished',
        'pets',
        'smoking',
    ],

    'rent-business' => [
        'wifi',
        'parking',
        'meeting_rooms',
        'reception',
        'kitchenette',
    ],
];