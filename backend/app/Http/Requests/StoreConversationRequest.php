<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreConversationRequest extends FormRequest
{
    /**
     * Only authenticated users can start a thread.
     *
     * The route is behind `auth:api`; this is defense-in-depth.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * SECURITY: only the listing reference is accepted. `host_id`,
     * `initiator_id` and `booking_id` are derived server-side from the
     * listing + the authenticated user and are never read from the payload.
     *
     * `listable_type` is a whitelisted string, never a model class name —
     * the controller maps it to a class, so a client cannot pass an
     * arbitrary class to morph resolution.
     */
    public function rules(): array
    {
        return [
            'listable_type' => ['required', 'string', 'in:sale,rent_personal,rent_business'],
            'listable_id' => ['required', 'integer', 'min:1'],
        ];
    }

    public function messages(): array
    {
        return [
            'listable_type.in' => 'The listing type must be one of: sale, rent_personal, rent_business.',
        ];
    }
}
