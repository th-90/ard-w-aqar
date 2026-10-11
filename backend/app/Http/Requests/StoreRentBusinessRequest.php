<?php

namespace App\Http\Requests;

/**
 * A business-rental create shares the personal-rental rules. It differs in
 * two ways: bedrooms and roommates accept decimals (numeric rather than
 * integer), and the personal-only latitude/longitude messages do not apply.
 */
class StoreRentBusinessRequest extends StoreRentPersonalRequest
{
    public function rules(): array
    {
        $rules = parent::rules();
        $rules['bedrooms'] = ["nullable", "numeric", "between:1,127"];
        $rules['roommates'] = ["nullable", "numeric", "min:0", "max:9999"];

        return $rules;
    }

    public function messages(): array
    {
        $messages = parent::messages();
        unset($messages['latitude.between'], $messages['longitude.between']);

        return $messages;
    }
}
