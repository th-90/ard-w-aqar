<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class SetPasswordRequest extends FormRequest
{
    /**
     * The caller is already authenticated by the auth:api middleware; this
     * request only ever sets the CURRENT user's own password, and the handler
     * re-checks that they do not already have one.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Identical strength rules to registration and reset, so a password
     * accepted here is a password the rest of the system would accept.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'password' => [
                'required',
                'string',
                'min:8',
                'max:255',
                'confirmed',
                'regex:/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/',
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'password.required' => 'Please enter a password.',
            'password.confirmed' => 'The password confirmation does not match.',
            'password.regex' => 'The password must include an uppercase letter, a lowercase letter, a number, and a symbol.',
            'password.min' => 'The password must be at least 8 characters.',
        ];
    }
}
