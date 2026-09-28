<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Amenity lists per rental type
    |--------------------------------------------------------------------------
    |
    | Each amenity is stored by slug. The frontend supplies icons and labels.
    | Validation ensures only these slugs are accepted.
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