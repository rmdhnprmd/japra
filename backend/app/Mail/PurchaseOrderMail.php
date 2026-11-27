<?php

declare(strict_types=1);

namespace App\Mail;

use App\Models\PurchaseOrder;
use App\Models\Tenant;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

final class PurchaseOrderMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly Tenant $tenant,
        public readonly PurchaseOrder $po,
        private readonly string $pdfBytes,
        public readonly ?string $customMessage = null,
    ) {}

    public function envelope(): Envelope
    {
        $company = $this->tenant->display_name ?: $this->tenant->legal_name ?: 'JapraERP';

        return new Envelope(
            subject: sprintf('Purchase Order %s - %s', $this->po->po_number, $company),
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.purchasing.purchase-order',
        );
    }

    /**
     * @return list<Attachment>
     */
    public function attachments(): array
    {
        return [
            Attachment::fromData(fn (): string => $this->pdfBytes, $this->po->po_number.'.pdf')
                ->withMime('application/pdf'),
        ];
    }
}
