<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class MarkConversationReadRequest extends FormRequest
{
    /**
     * Only authenticated users can mark a thread read.
     *
     * The route is behind `auth:api`; this is defense-in-depth.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * `last_read_message_id` is optional: when omitted, every incoming
     * message in the thread is marked read. When supplied, it must belong
     * to the conversation (checked in the controller, which has the model).
     */
    public function rules(): array
    {
        return [
            'last_read_message_id' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
