<?php

declare(strict_types=1);

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * Security notification sent to the current verified Auditor Email when a 72-hour rotation is initiated (L2-WKS-01).
 */
final class AuditorRotationNoticeMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $tenantName,
        public readonly string $currentAuditorEmail,
        public readonly string $pendingAuditorEmail,
        public readonly string $effectiveAtIso,
        public readonly string $initiatedByName,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: sprintf('Pemberitahuan Keamanan: Rotasi Email Auditor (72 Jam) - %s', $this->tenantName),
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.workspace.auditor-rotation-notice',
        );
    }
}
