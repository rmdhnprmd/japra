<?php

declare(strict_types=1);

namespace App\Mail;

use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

final class SalesQuotationMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly Tenant $tenant,
        public readonly SalesQuotation $quotation,
        private readonly string $pdfBytes,
        public readonly ?string $customMessage = null,
    ) {}

    public function envelope(): Envelope
    {
        $company = $this->tenant->display_name ?: $this->tenant->legal_name ?: 'JapraERP';

        return new Envelope(
            subject: sprintf('Sales Quotation %s - %s', $this->quotation->quotation_number, $company),
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.sales.sales-quotation',
        );
    }

    /**
     * @return list<Attachment>
     */
    public function attachments(): array
    {
        return [
            Attachment::fromData(
                fn (): string => $this->pdfBytes,
                A4PdfHelper::sanitizePdfFilename((string) $this->quotation->quotation_number, 'sales-quotation'),
            )
                ->withMime('application/pdf'),
        ];
    }
}
