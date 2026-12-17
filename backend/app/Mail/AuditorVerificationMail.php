<?php

declare(strict_types=1);

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * Transactional verification email sent to a newly registered or pending-rotation Auditor Email (L2-WKS-01).
 * Uses scalar properties exclusively so queued mail never depends on RLS session context.
 */
final class AuditorVerificationMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $tenantName,
        public readonly string $auditorEmail,
        public readonly string $verificationCode,
        public readonly string $verificationUrl,
        public readonly string $expiresAtIso,
        public readonly string $mode,
        public readonly string $initiatedByName,
    ) {}

    public function envelope(): Envelope
    {
        $subject = $this->mode === 'rotation'
            ? sprintf('Verifikasi Rotasi Email Auditor (72 Jam) - %s', $this->tenantName)
            : sprintf('Verifikasi Email Auditor Independen - %s', $this->tenantName);

        return new Envelope(subject: $subject);
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.workspace.auditor-verification',
        );
    }
}
