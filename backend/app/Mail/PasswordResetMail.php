<?php

declare(strict_types=1);

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * Transactional email containing a short-lived single-use password reset link (L2-AUTH-01).
 * Uses scalar properties exclusively so queued mail never depends on RLS session context.
 */
final class PasswordResetMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $recipientName,
        public readonly string $email,
        public readonly string $resetUrl,
        public readonly int $expiresInMinutes,
        public readonly string $tenantDisplayName,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: sprintf('Reset Password JapraERP - %s', $this->tenantDisplayName),
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.auth.password-reset',
        );
    }
}
