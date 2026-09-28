<?php

namespace App\Http\Requests;

use App\Rules\WholeOrHalf;
use App\Rules\YouTubeUrl;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class UpdateRentPersonalRequest extends FormRequest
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
            "rental_duration" => ["nullable", "string", "in:short_term,long_term"],
            "name" => ["sometimes", "required", "string", "max:250"],
            "location" => ["nullable", "string", "max:250"],
            "address" => ["nullable", "string", "max:500"],
            "latitude" => ["nullable", "numeric", "between:-90,90"],
            "longitude" => ["nullable", "numeric", "between:-180,180"],
            "price" => ["sometimes", "required", "numeric", "min:0", "max:99999999.99"],
            "area" => ["sometimes", "required", "numeric", "min:0", "max:4294967295"],
            "bedrooms" => ["nullable", "numeric", "between:1,127"],
            "bathrooms" => ["nullable", "numeric", "between:1,9.9", new WholeOrHalf],
            "roommates" => ["nullable", "numeric", "min:0", "max:9999"],
            "video_url" => ["nullable", "url", "max:500", new YouTubeUrl],
            "amenities" => ["nullable", "array"],
            "amenities.*" => ["boolean"],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'Property name is required.',
            'price.min' => 'Price cannot be negative.',
            'price.max' => 'Price is too large.',
            'area.min' => 'Property area cannot be negative.',
            'area.max' => 'Property area is too large.',
            'bedrooms.between' => 'Bedrooms must be between 1 and 127.',
            'bathrooms.between' => 'Bathrooms must be between 1 and 9.9.',
            'roommates.max' => 'Roommate count is too large.',
            'rental_duration.in' => 'Rental duration must be short_term or long_term.',
        ];
    }
}