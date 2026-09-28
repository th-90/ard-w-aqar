<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class RegisterationRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'first_name' => [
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
                'required',
                'string',
                'max:255',
            ],

            'phone_number' => [
                'required',
                'string',
                'regex:/^\+?[1-9]\d{0,2}\d{7,14}$/',
            ],

            'country' => [
                'required',
                'string',
                'max:255',
            ],

            'email' => [
                'required',
                'string',
                'email',
                'max:255',
            ],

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

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $identityExists = User::query()
                    ->where('email', $this->input('email'))
                    ->orWhere('phone_number', $this->input('phone_number'))
                    ->exists();

                if ($identityExists) {
                    $message = 'Unable to create an account with the provided details.';
                    $validator->errors()->add('email', $message);
                    $validator->errors()->add('phone_number', $message);
                }
            },
        ];
    }

    public function messages(): array
    {
        return [
            "first_name.required" => "Please enter valid first name.",
            "middle_name.required" => "Please enter valid middle name.",
            "last_name.required" => "Please enter valid last name.",
            "phone_number.required" => "Please enter valid phone number.",
            "country.required" => "Please enter valid country.",
            "email.required" => "Please enter valid email.",
            "password.required" => "Please enter valid password.",
        ];
    }
}
