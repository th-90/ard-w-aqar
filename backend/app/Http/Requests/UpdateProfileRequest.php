<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateProfileRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true; // Any authenticated user can update their own profile
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * Note: Email and password are NOT editable here. Those require
     * dedicated verification flows and are deferred to post-demo.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $userId = $this->user()->id;

        return [
            'first_name' => [
                'sometimes',
                'required',
                'string',
                'max:255',
            ],

            'middle_name' => [
                'nullable',
                'string',
                'max:255',
            ],

            'last_name' => [
                'sometimes',
                'required',
                'string',
                'max:255',
            ],

            'phone_number' => [
                'sometimes',
                'required',
                'string',
                'regex:/^\+?[1-9]\d{0,2}\d{7,14}$/',
                // Unique check ignores the current user's own record
                Rule::unique('users', 'phone_number')->ignore($userId),
            ],

            'country' => [
                'sometimes',
                'required',
                'string',
                'max:255',
            ],

            // Opt-in contact visibility on the public profile. Optional: if the
            // client omits them, the stored value is left untouched (the update
            // path only writes keys present in the request).
            'show_email_publicly' => [
                'sometimes',
                'boolean',
            ],

            'show_phone_publicly' => [
                'sometimes',
                'boolean',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'first_name.required' => 'Please enter your first name.',
            'last_name.required' => 'Please enter your last name.',
            'phone_number.required' => 'Please enter your phone number.',
            'phone_number.regex' => 'Please enter a valid phone number.',
            'phone_number.unique' => 'Unable to update your profile with the provided details.',
            'country.required' => 'Please enter your country.',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if (! $validator->errors()->has('phone_number')) {
                return;
            }

            $phone = $this->input('phone_number');

            Log::warning('Profile update rejected a phone number.', [
                'user_id' => $this->user()?->id,
                'phone_fingerprint' => is_string($phone)
                    ? hash('sha256', $phone)
                    : null,
                'ip' => $this->ip(),
            ]);
        });
    }
}
