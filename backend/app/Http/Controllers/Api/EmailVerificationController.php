<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\EmailVerificationToken;
use App\Notifications\VerifyEmailNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class EmailVerificationController extends Controller
{
    public function sendLink(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->email_verified_at !== null) {
            return response()->json([
                'message' => 'This email address is already verified.',
            ]);
        }

        $plainTextToken = Str::random(64);

        EmailVerificationToken::query()->where('user_id', $user->getKey())->delete();

        EmailVerificationToken::query()->create([
            'user_id' => $user->getKey(),
            'token_hash' => hash('sha256', $plainTextToken),
            'expires_at' => now()->addMinutes((int) config('auth.verification.expire', 60)),
        ]);

        $user->notify(new VerifyEmailNotification($plainTextToken));

        return response()->json([
            'message' => 'If this account requires email verification, a verification link has been sent.',
        ], 202);
    }

    public function verify(Request $request): JsonResponse|RedirectResponse
    {
        $token = $request->route('token');

        if (! is_string($token) || $token === '') {
            return $this->respond($request, false, 404);
        }

        $record = EmailVerificationToken::query()
            ->with('user')
            ->where('token_hash', hash('sha256', $token))
            ->first();

        if (! $record || $record->isExpired() || $record->user === null) {
            Log::notice('Email verification link was rejected.', [
                'reason' => $record ? 'expired' : 'unknown_token',
                'ip' => $request->ip(),
            ]);

            return $this->respond($request, false);
        }

        $user = $record->user;

        $record->delete();

        if ($user->email_verified_at === null) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }

        return $this->respond($request, true);
    }

    private function respond(Request $request, bool $verified, int $status = 422): JsonResponse|RedirectResponse
    {
        $message = $verified
            ? 'Email address verified successfully.'
            : 'This verification link is invalid or has expired.';

        if ($request->wantsJson()) {
            return response()->json([
                'message' => $message,
                'data' => ['email_verified' => $verified],
            ], $verified ? 200 : $status);
        }

        return redirect()->away(
            config('app.frontend_url').'/verify-email?'.http_build_query([
                'status' => $verified ? 'verified' : 'invalid',
            ])
        );
    }
}
