<?php

namespace App\Http\Requests;

use App\Rules\WholeOrHalf;
use App\Rules\YouTubeUrl;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreSaleRequest extends FormRequest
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
            'type' => ['required', 'string', 'in:apartment,building,land'],
            'name' => ['required', 'string', 'max:250'],
            'location' => ['nullable', 'string', 'max:250'],
            'address' => ['nullable', 'string', 'max:500'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'price' => ['required', 'numeric', 'min:0', 'max:99999999.99'],
            'area' => ['required', 'numeric', 'min:0', 'max:4294967295'],
            'bedrooms' => ['nullable', 'numeric', 'between:1,127'],
            'bathrooms' => ['nullable', 'numeric', 'between:1,9.9', new WholeOrHalf],
            'floors' => ['nullable', 'numeric', 'min:1', 'max:500'],
            'apartments' => ['nullable', 'numeric', 'min:1', 'max:9999'],
            'video_url' => ['nullable', 'url', 'max:500', new YouTubeUrl],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator) {
                $hasAddress = filled($this->input('address'));
                $hasLat = filled($this->input('latitude'));
                $hasLng = filled($this->input('longitude'));

                if ($hasLat xor $hasLng) {
                    $validator->errors()->add(
                        'latitude',
                        'Latitude and longitude must be provided together.'
                    );
                }

                if (! $hasAddress && ! ($hasLat && $hasLng)) {
                    $validator->errors()->add(
                        'address',
                        'Please provide either a street address or both latitude and longitude coordinates.'
                    );
                }
            },
        ];
    }

    public function messages(): array
    {
        return [
            'type.required' => 'Property type is required.',

            'name.required' => 'Property name is required.',

            'location.required' => 'Property location is required.',

            'address.required_without' => 'Please provide either a street address or both latitude and longitude coordinates.',

            'latitude.required_without' => 'Latitude is required when no address is provided.',

            'longitude.required_without' => 'Longitude is required when no address is provided.',

            'price.min' => 'Price cannot be negative.',

            'price.max' => 'Price is too large.',

            'area.min' => 'Property area cannot be negative.',

            'area.max' => 'Property area is too large.',

            'bedrooms.between' => 'Bedrooms must be between 1 and 127.',

            'bathrooms.between' => 'Bathrooms must be between 1 and 9.9.',

            'bathrooms.max' => 'Bathroom number is too high',
        ];
    }
}
