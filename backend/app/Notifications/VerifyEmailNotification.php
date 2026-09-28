<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\URL;

class VerifyEmailNotification extends Notification
{
    use Queueable;

    public function __construct(private readonly string $plainTextToken) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = URL::temporarySignedRoute(
            'auth.email.verify',
            now()->addMinutes((int) config('auth.verification.expire', 60)),
            ['token' => $this->plainTextToken]
        );

        return (new MailMessage)
            ->subject('Verify your email address')
            ->line('Confirm your email address to finish setting up your account.')
            ->action('Verify email address', $url)
            ->line('This link can only be used once and expires shortly.')
            ->line('If you did not create an account, no further action is required.');
    }
}
