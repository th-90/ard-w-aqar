<?php

namespace App\Http\Requests;

/**
 * A business-rental update validates identically to a personal-rental
 * update, so it inherits every rule and message unchanged.
 */
class UpdateRentBusinessRequest extends UpdateRentPersonalRequest
{
}
