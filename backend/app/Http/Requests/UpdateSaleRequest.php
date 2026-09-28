<?php

namespace App\Http\Requests;

use App\Rules\WholeOrHalf;
use App\Rules\YouTubeUrl;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateSaleRequest extends FormRequest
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
            'type' => ['sometimes', 'string', 'in:apartment,building,land'],
            'name' => ['sometimes', 'required', 'string', 'max:250'],
            'location' => ['nullable', 'string', 'max:250'],
            'address' => ['nullable', 'string', 'max:500'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'price' => ['sometimes', 'required', 'numeric', 'min:0', 'max:99999999.99'],
            'area' => ['sometimes', 'required', 'numeric', 'min:0', 'max:4294967295'],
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
                $hasLat = $this->exists('latitude') && filled($this->input('latitude'));
                $hasLng = $this->exists('longitude') && filled($this->input('longitude'));

                if ($hasLat xor $hasLng) {
                    $validator->errors()->add(
                        'latitude',
                        'Latitude and longitude must be provided together.'
                    );
                }
            },
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'Property Name is required.',
            'price.min' => 'Property price cannot be in negative.',
            'price.max' => 'Property price is too large.',
            'area.min' => 'Property area cannot be in negative.',
            'area.max' => 'Property area is too large.',
            'bedrooms.numeric' => 'Number of bedrooms must be a number.',
            'bedrooms.between' => 'Bedrooms must be between 1 and 127.',
            'bathrooms.min' => 'Bathrooms cannot be in negative.',
            'bathrooms.between' => 'Bathrooms must be between 1 and 9.9.',
            'floors.numeric' => 'Floors must be a number.',
            'floors.max' => 'Floor count is too large.',
            'apartments.numeric' => 'Apartments must be a number.',
            'apartments.max' => 'Apartment count is too large.',
        ];
    }
}
