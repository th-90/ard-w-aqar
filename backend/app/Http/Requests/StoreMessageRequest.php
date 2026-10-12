<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreMessageRequest extends FormRequest
{
    /**
     * Only authenticated users can send a message.
     *
     * The route is behind `auth:api`; this is defense-in-depth.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * SECURITY: only `body` is accepted. `sender_id`, `conversation_id`,
     * `read_at` and `created_at` are server-owned and never read from input.
     */
    public function rules(): array
    {
        return [
            'body' => ['required', 'string', 'min:1', 'max:2000'],
        ];
    }

    public function messages(): array
    {
        return [
            'body.required' => 'Please enter a message.',
            'body.max' => 'Your message cannot exceed 2000 characters.',
        ];
    }

    /**
     * Trim whitespace and strip null bytes before validation.
     *
     * We do NOT strip HTML: output encoding is the frontend's job (React
     * escapes by default). Same policy as StoreRatingRequest.
     */
    protected function prepareForValidation(): void
    {
        if ($this->has('body') && is_string($this->input('body'))) {
            $this->merge([
                'body' => str_replace("\0", '', trim($this->input('body'))),
            ]);
        }
    }
}
