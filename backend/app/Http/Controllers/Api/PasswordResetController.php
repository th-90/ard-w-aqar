<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;

class PasswordResetController extends Controller
{
    public function show(Request $request): RedirectResponse
    {
        $token = $request->query('token');
        $email = $request->query('email');

        $params = ['email' => is_string($email) ? $email : ''];

        if (is_string($token) && $token !== '' && is_string($email) && $email !== '') {
            $params['token'] = $token;
            $params['status'] = 'ready';
        } else {
            $params['status'] = 'invalid';
        }

        return redirect()->away(config('app.frontend_url').'/reset-password?'.http_build_query($params));
    }

    public function forgot(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
        ]);

        $status = Password::broker()->sendResetLink($validated);

        if ($status !== Password::RESET_LINK_SENT) {
            Log::notice('Password reset link was not sent.', [
                'reason' => $status,
                'email_fingerprint' => hash('sha256', Str::lower($validated['email'])),
            ]);
        }

        return response()->json([
            'message' => 'If an account matches that email, a password reset link has been sent.',
        ], 202);
    }

    public function reset(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => [
                'required',
                'string',
                'min:8',
                'max:255',
                'confirmed',
                'regex:/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/',
            ],
        ]);

        $status = Password::broker()->reset(
            $validated,
            function (User $user, string $password): void {
                $user->forceFill([
                    'password' => $password,
                    'remember_token' => Str::random(60),
                    // Reaching this flow proves the person controls the
                    // mailbox, so the account now has a password of its own.
                    'password_set_at' => now(),
                ])->save();

                $user->tokens()
                    ->where('revoked', false)
                    ->update(['revoked' => true]);

                event(new PasswordReset($user));
            }
        );

        if ($status !== Password::PASSWORD_RESET) {
            Log::notice('Password reset was rejected.', [
                'reason' => $status,
                'email_fingerprint' => hash('sha256', Str::lower($validated['email'])),
            ]);

            return response()->json([
                'message' => 'Unable to reset the password with the provided details.',
                'errors' => [
                    'email' => ['Unable to reset the password with the provided details.'],
                ],
            ], 422);
        }

        return response()->json([
            'message' => 'Password reset successfully.',
        ]);
    }
}
