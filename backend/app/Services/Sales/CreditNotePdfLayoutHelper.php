<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\CreditNote;
use App\Models\Customer;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\PermissionCatalog;

/**
 * Renders the Credit Note A4 PDF header cards, return-condition item table, and summary sections.
 */
final class CreditNotePdfLayoutHelper
{
    private const COL_GAP = 13.28;

    private const SUMMARY_WIDTH = 249.0;

    /**
     * Renders the brand header, metadata strip, and customer/reference cards.
     *
     * @param  array<string, mixed>  $brand
     * @param  array<string, array{width: int, height: int, data: string}>  $pageImages
     */
    public function renderHeaderAndCards(
        A4PdfHelper $pdf,
        CreditNote $cn,
        array $brand,
        string $timezone,
        float &$y,
        array &$pageImages,
    ): string {
        $header = $pdf->drawBrandHeader($brand, 'COMMERCIAL CREDIT NOTE', $y, $pageImages);
        $titleBlock = $pdf->drawDocumentTitleBlock('CREDIT NOTE', $cn->cn_number, null, null, $y);
        $stream = $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $invoiceLabel = $cn->salesInvoice?->invoice_number ?: '-';
        $strip = $pdf->drawMetadataStrip($y, [
            ['label' => 'CREDIT NOTE NO', 'value' => $cn->cn_number, 'mono' => true],
            ['label' => 'ISSUE DATE', 'value' => $pdf->formatWorkspaceTimestamp($cn->created_at, $timezone)],
            ['label' => 'SALES INVOICE', 'value' => $invoiceLabel, 'mono' => true],
            ['label' => 'RETURN RECEIVED', 'value' => $this->resolveReturnStatusLabel($cn, $timezone)],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $stripWidth = A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X;
        $innerMaxWidth = (($stripWidth - self::COL_GAP) / 2.0) - 24.0;
        $branchLabel = $pdf->formatBranchLabel($brand);

        $cards = $pdf->drawTwoColumnInfoCards(
            $y,
            'CREDIT TO / CUSTOMER',
            $this->buildCustomerLines($pdf, $cn->salesInvoice?->customer, $innerMaxWidth),
            'CREDIT NOTE & APPROVAL REF',
            $this->buildReferenceLines($pdf, $cn, $branchLabel, $invoiceLabel, $innerMaxWidth),
            self::COL_GAP,
        );
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        return $stream;
    }

    /**
     * Renders the Credit Note line items table with return condition badges and returns the excl-tax subtotal.
     *
     * @param  callable(): void  $onPageBreak
     */
    public function renderLineItems(
        A4PdfHelper $pdf,
        CreditNote $cn,
        string &$stream,
        float &$y,
        callable $onPageBreak,
    ): float {
        $drawHeader = function () use ($pdf, &$stream, &$y): void {
            $barBottom = $y - 25.0;
            $stream .= $pdf->fillTopRoundedBand(
                A4PdfHelper::MARGIN_X,
                $barBottom,
                A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X,
                25.0,
                5.5,
                '0.15 0.14 0.28',
                '0.15 0.14 0.28',
            );
            $baseline = $barBottom + 9.2;
            $stream .= $pdf->text(A4PdfHelper::MARGIN_X + 10.0, $baseline, 'NO', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $pdf->text(A4PdfHelper::MARGIN_X + 34.0, $baseline, 'ITEM & RETURN CONDITION', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $pdf->textRight(338.0, $baseline, 'QTY', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $pdf->textRight(422.0, $baseline, 'UNIT PRICE', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $pdf->textRight(464.0, $baseline, 'PPN', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $pdf->textRight(A4PdfHelper::RIGHT_X - 10.0, $baseline, 'LINE TOTAL', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $y = $barBottom;
        };

        $drawHeader();

        $subtotal = 0.0;
        foreach ($cn->lines as $idx => $line) {
            $qty = (float) $line->qty;
            $unitPrice = (float) $line->unit_price;
            $taxRate = (float) $line->tax_rate;
            $lineTotal = (float) $line->line_total;
            $subtotal += $qty * $unitPrice;

            $description = trim((string) ($line->product?->name ?? 'Credit Adjustment'));
            $conditionLabel = $pdf->formatStatusLabel((string) $line->return_condition);
            $metaBadge = ($line->product?->sku ? '['.$line->product->sku.'] · ' : '').$conditionLabel;
            $wrappedDesc = $pdf->wrapTextByWidth($description, A4PdfHelper::FONT_SANS_BOLD, 8.8, 198.0);
            $rowHeight = max(29.0, ((count($wrappedDesc) + 1) * 12.5) + 14.0);

            if ($y - $rowHeight < 140.0) {
                $onPageBreak();
                $stream .= $pdf->text(A4PdfHelper::MARGIN_X, $y, $cn->cn_number.' (Continued)', A4PdfHelper::FONT_SANS_BOLD, 9.5, '0.30 0.33 0.38');
                $y -= 15.0;
                $drawHeader();
            }

            $rowBottomY = $y - $rowHeight;
            if ($idx % 2 === 1) {
                $stream .= $pdf->fillRect(A4PdfHelper::MARGIN_X, $rowBottomY, A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X, $rowHeight, '0.976 0.980 0.988');
            }

            $firstLineBaseline = $y - 15.0;
            $stream .= $pdf->text(A4PdfHelper::MARGIN_X + 10.0, $firstLineBaseline, str_pad((string) ($idx + 1), 2, '0', STR_PAD_LEFT), A4PdfHelper::FONT_MONO_BOLD, 7.8, '0.42 0.46 0.54');

            $itemCursorY = $firstLineBaseline;
            foreach ($wrappedDesc as $descChunk) {
                $stream .= $pdf->text(A4PdfHelper::MARGIN_X + 34.0, $itemCursorY, $descChunk, A4PdfHelper::FONT_SANS_BOLD, 8.8, '0.08 0.10 0.16');
                $itemCursorY -= 12.5;
            }
            $stream .= $pdf->text(A4PdfHelper::MARGIN_X + 34.0, $itemCursorY + 0.5, $metaBadge, A4PdfHelper::FONT_MONO, 7.2, '0.36 0.32 0.65');

            $stream .= $pdf->textRight(338.0, $firstLineBaseline, $pdf->formatQty($qty), A4PdfHelper::FONT_MONO_BOLD, 8.0, '0.18 0.21 0.27');
            $stream .= $pdf->textRight(422.0, $firstLineBaseline, $pdf->formatIdr($unitPrice), A4PdfHelper::FONT_MONO, 8.0, '0.18 0.21 0.27');
            $stream .= $pdf->textRight(464.0, $firstLineBaseline, number_format($taxRate * 100, 0).'%', A4PdfHelper::FONT_MONO, 8.0, '0.35 0.39 0.46');
            $stream .= $pdf->textRight(A4PdfHelper::RIGHT_X - 10.0, $firstLineBaseline, $pdf->formatIdr($lineTotal), A4PdfHelper::FONT_MONO_BOLD, 8.2, '0.07 0.09 0.15');

            $stream .= $pdf->vline(A4PdfHelper::MARGIN_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $pdf->vline(A4PdfHelper::RIGHT_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $pdf->hline(A4PdfHelper::MARGIN_X, A4PdfHelper::RIGHT_X, $rowBottomY, '0.85 0.87 0.91');
            $y = $rowBottomY;
        }

        return $subtotal;
    }

    /**
     * Renders paired Reason & Notes (left) and Total Credit summary (right) cards.
     *
     * @param  callable(): void  $onPageBreak
     */
    public function renderNotesAndTotals(
        A4PdfHelper $pdf,
        CreditNote $cn,
        float $subtotal,
        string &$stream,
        float &$y,
        callable $onPageBreak,
    ): void {
        $totalAmount = (float) $cn->total_amount;
        $taxAmount = max(0.0, round($totalAmount - $subtotal, 2));
        $summaryRows = [
            ['label' => 'Subtotal (Excl. Tax)', 'value' => $pdf->formatIdr($subtotal), 'color' => '0.12 0.15 0.20'],
            ['label' => 'PPN / Tax', 'value' => $pdf->formatIdr($taxAmount), 'color' => '0.12 0.15 0.20'],
        ];

        $noteParts = [];
        if (trim((string) $cn->reason) !== '') {
            $noteParts[] = 'Reason: '.trim((string) $cn->reason);
        }
        if ($cn->notes !== null && trim((string) $cn->notes) !== '') {
            $noteParts[] = trim((string) $cn->notes);
        }
        $noteText = $noteParts !== []
            ? implode("\n", $noteParts)
            : 'Credit Note issued for sales return or price adjustment against the referenced Sales Invoice.';

        $stripWidth = A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X;
        $summaryX = A4PdfHelper::RIGHT_X - self::SUMMARY_WIDTH;
        $notesWidth = $stripWidth - self::SUMMARY_WIDTH - self::COL_GAP;
        $wrappedNotes = $pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $notesWidth - 24.0);

        $summaryRowStep = 16.5;
        $summaryHeight = 29.0 + 18.0 + (count($summaryRows) * $summaryRowStep) + 6.0;
        $neededHeight = max($summaryHeight, 36.0 + (count($wrappedNotes) * 12.8) + 12.0);

        if ($y - 15.0 - $neededHeight < 52.0) {
            $onPageBreak();
            $stream .= $pdf->text(A4PdfHelper::MARGIN_X, $y, $cn->cn_number.' (Credit Summary)', A4PdfHelper::FONT_SANS_BOLD, 9.5, '0.30 0.33 0.38');
            $y -= 15.0;
        }
        $y -= 15.0;

        $midCards = $pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $notesWidth,
            summaryX: $summaryX,
            summaryWidth: self::SUMMARY_WIDTH,
            notesTitle: 'REASON & NOTES',
            wrappedNotes: $wrappedNotes,
            summaryRows: $summaryRows,
            grandLabel: 'TOTAL CREDIT',
            grandValue: $pdf->formatIdr($totalAmount),
            rowStep: $summaryRowStep,
        );
        $stream .= $midCards['stream'];
        $y = $midCards['bottom_y'];
    }

    private function resolveReturnStatusLabel(CreditNote $cn, string $timezone): string
    {
        $needsPhysicalReceipt = $cn->lines->contains(
            static fn ($line): bool => in_array($line->return_condition, ['AVAILABLE', 'DAMAGED_QUARANTINE'], true),
        );

        return match (true) {
            $cn->return_received_at !== null => $cn->return_received_at->copy()->timezone($timezone)->format('d M Y'),
            in_array($cn->status, ['CANCELLED', 'REJECTED'], true) => '-',
            $cn->lines->isNotEmpty() && ! $needsPhysicalReceipt => 'Not Required',
            default => 'Pending',
        };
    }

    /**
     * @return list<array{text: string, font: string, size: float, color: string, step: float}>
     */
    private function buildCustomerLines(A4PdfHelper $pdf, ?Customer $customer, float $maxWidth): array
    {
        $lines = [];
        $pdf->appendWrappedInfoLine($lines, trim($customer?->name ?? 'Customer'), $maxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.8, '0.07 0.09 0.15', 14.5);

        $customerPic = $customer?->pic_name !== null ? trim($customer->pic_name) : '';
        if ($customerPic !== '') {
            $pdf->appendWrappedInfoLine($lines, 'PIC / Attn: '.$customerPic, $maxWidth, A4PdfHelper::FONT_SANS, 8.6, '0.20 0.24 0.30');
        }

        $customerAddress = ($customer?->address && trim($customer->address) !== '') ? trim($customer->address) : '-';
        $pdf->appendWrappedInfoLine($lines, $customerAddress, $maxWidth);
        $lines[] = ['text' => 'Phone: '.($customer?->phone_number ?: '-'), 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        $pdf->appendWrappedInfoLine($lines, 'Email: '.($customer?->contact_email ?: '-'), $maxWidth);
        $lines[] = ['text' => 'NPWP: '.($customer?->tax_id_npwp ?: '-'), 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.28 0.32 0.38', 'step' => 13.0];

        return $lines;
    }

    /**
     * @return list<array{text: string, font: string, size: float, color: string, step: float}>
     */
    private function buildReferenceLines(
        A4PdfHelper $pdf,
        CreditNote $cn,
        string $branchLabel,
        string $invoiceLabel,
        float $maxWidth,
    ): array {
        $preparedByDisplay = PermissionCatalog::formatUserDisplayWithRole($cn->creator, 'Sales Staff');
        $approverDisplay = $cn->approver
            ? PermissionCatalog::formatUserDisplayWithRole($cn->approver, 'Approver')
            : 'Pending';

        $lines = [];
        $pdf->appendWrappedInfoLine($lines, 'Issued From: '.$branchLabel, $maxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 14.5);
        $lines[] = ['text' => 'Invoice Ref: '.$invoiceLabel, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        $pdf->appendWrappedInfoLine($lines, 'Prepared By: '.$preparedByDisplay, $maxWidth);
        $pdf->appendWrappedInfoLine($lines, 'Approved By: '.$approverDisplay, $maxWidth);

        return $lines;
    }
}
