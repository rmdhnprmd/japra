<?php

declare(strict_types=1);

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * Automated dunning reminder email for overdue / grace-period SaaS subscriptions (L2-PLAT-03).
 */
final class SubscriptionDunningMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $tenantName,
        public readonly string $recipientName,
        public readonly string $planCode,
        public readonly int $dunningLevel,
        public readonly string $billingUrl,
        public readonly ?string $graceEndsAtIso = null,
    ) {}

    public function envelope(): Envelope
    {
        $subject = $this->dunningLevel >= 3
            ? "[Tindakan Segera] Langganan {$this->tenantName} Akan Masuk Mode Read-Only"
            : "Pengingat Pembayaran Langganan JapraERP ({$this->tenantName})";

        return new Envelope(subject: $subject);
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.billing.subscription-dunning',
        );
    }
}
