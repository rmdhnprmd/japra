<?php

declare(strict_types=1);

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * Delivers an individual employee Payslip (Slip Gaji) PDF attachment via Email,
 * optionally password-protected (DDMMYYYY or NIK) without disclosing plaintext password.
 */
final class PayslipMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $companyName,
        public readonly string $employeeName,
        public readonly string $periodYearMonth,
        public readonly string $runType,
        public readonly string $batchNumber,
        public readonly string $attachmentFilename,
        private readonly string $pdfBytes,
        public readonly bool $passwordProtected = false,
        public readonly string $passwordHint = 'Tanpa password',
    ) {}

    public function envelope(): Envelope
    {
        $typeLabel = strtoupper($this->runType) === 'THR' ? 'THR' : 'Gaji';

        return new Envelope(
            subject: "[{$this->companyName}] Slip {$typeLabel} Periode {$this->periodYearMonth} ({$this->batchNumber})",
        );
    }

    public function content(): Content
    {
        $typeLabel = strtoupper($this->runType) === 'THR' ? 'THR Keagamaan' : 'Gaji Bulanan';
        $securityNote = $this->passwordProtected
            ? "Lampiran PDF dilindungi password ({$this->passwordHint})."
            : 'Lampiran Slip Gaji PDF terlampir bersama email ini.';

        return new Content(
            htmlString: sprintf(
                '<div style="font-family:sans-serif;line-height:1.5;color:#111827">'
                .'<p>Yth. <strong>%s</strong>,</p>'
                .'<p>Berikut kami sampaikan <strong>Slip %s</strong> untuk periode <strong>%s</strong> (Batch <span style="font-family:monospace">%s</span>) dari <strong>%s</strong>.</p>'
                .'<p>%s</p>'
                .'<p style="font-size:12px;color:#6b7280">Email ini dikirim otomatis oleh JapraERP. Mohon tidak membalas email ini.</p>'
                .'</div>',
                e($this->employeeName),
                e($typeLabel),
                e($this->periodYearMonth),
                e($this->batchNumber),
                e($this->companyName),
                e($securityNote),
            ),
        );
    }

    /**
     * @return list<Attachment>
     */
    public function attachments(): array
    {
        return [
            Attachment::fromData(fn (): string => $this->pdfBytes, $this->attachmentFilename)
                ->withMime('application/pdf'),
        ];
    }
}
