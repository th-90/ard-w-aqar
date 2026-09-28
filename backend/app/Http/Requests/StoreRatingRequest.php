<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreRatingRequest extends FormRequest
{
    /**
     * Only authenticated users can submit a rating.
     *
     * The route itself is behind `auth:api`, so this is defense-in-depth.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * Validation rules for creating a rating.
     *
     * SECURITY: `rater_id`, `host_id`, `rateable_type`, `rateable_id`,
     * and `booking_id` are NOT accepted from the client. They are derived
     * server-side from the authenticated user + the booking route binding.
     */
    public function rules(): array
    {
        return [
            'listing_rating' => ['required', 'integer', 'min:1', 'max:5'],
            'host_rating' => ['required', 'integer', 'min:1', 'max:5'],
            'review' => ['nullable', 'string', 'min:10', 'max:2000'],
        ];
    }

    /**
     * Custom validation messages.
     */
    public function messages(): array
    {
        return [
            'listing_rating.required' => 'Please rate the listing (1–5 stars).',
            'listing_rating.min' => 'Listing rating must be at least 1 star.',
            'listing_rating.max' => 'Listing rating cannot exceed 5 stars.',
            'host_rating.required' => 'Please rate the host (1–5 stars).',
            'host_rating.min' => 'Host rating must be at least 1 star.',
            'host_rating.max' => 'Host rating cannot exceed 5 stars.',
            'review.min' => 'Your review must be at least 10 characters.',
            'review.max' => 'Your review cannot exceed 2000 characters.',
        ];
    }

    /**
     * Sanitize the review text before validation.
     *
     * - Trim leading/trailing whitespace
     * - Strip null bytes (defense against log injection)
     *
     * We do NOT strip HTML here. Output encoding is the responsibility of
     * the frontend (React escapes by default). Any server-side rendering
     * or email use will escape at the point of output.
     */
    protected function prepareForValidation(): void
    {
        if ($this->has('review') && is_string($this->input('review'))) {
            $this->merge([
                'review' => str_replace("\0", '', trim($this->input('review'))),
            ]);
        }
    }
}