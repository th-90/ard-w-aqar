<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class HostVerificationResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * SECURITY: national_id is PII. It is only exposed to the record's owner
     * and to callers holding the `host_verifications.view_pii` permission
     * (granted to admin/super_admin, deliberately NOT support). The `user`
     * block is only included when the relation is loaded (admin views).
     */
    public function toArray(Request $request): array
    {
        $viewer = $request->user();
        $canViewPii = $viewer !== null && (
            $viewer->id === $this->user_id
            || $viewer->hasPermission('host_verifications.view_pii')
        );

        return [
            'id' => $this->id,
            'status' => $this->status,
            'national_id' => $this->when($canViewPii, $this->national_id),
            'address' => $this->address,
            'statement' => $this->statement,
            'rejection_reason' => $this->rejection_reason,
            'reviewed_at' => $this->reviewed_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'user' => $this->whenLoaded('user', fn () => [
                'id' => $this->user->id,
                'first_name' => $this->user->first_name,
                'last_name' => $this->user->last_name,
                'email' => $this->user->email,
                'role' => $this->user->role->slug ?? 'user',
            ]),
            'reviewer' => $this->whenLoaded('reviewer', fn () => [
                'id' => $this->reviewer->id,
                'first_name' => $this->reviewer->first_name,
                'last_name' => $this->reviewer->last_name,
            ]),
        ];
    }
}