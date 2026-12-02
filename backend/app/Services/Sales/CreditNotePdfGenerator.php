<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\CreditNote;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates a self-contained A4 PDF Credit Note document with embedded
 * Urbanist and JetBrains Mono TrueType fonts.
 */
final class CreditNotePdfGenerator
{
    private readonly A4PdfHelper $pdf;

    private readonly BrandIdentityResolver $brandResolver;

    public function __construct(
        ?A4PdfHelper $pdf = null,
        ?BrandIdentityResolver $brandResolver = null,
    ) {
        $this->pdf = $pdf ?? new A4PdfHelper;
        $this->brandResolver = $brandResolver ?? new BrandIdentityResolver;
    }

    /**
     * Generates raw %PDF-1.4 bytes for the given CreditNote.
     */
    public function generate(Tenant $tenant, CreditNote $cn): string
    {
        if ($cn->exists) {
            $cn->loadMissing([
                'branch.businessUnit',
                'salesInvoice.customer',
                'creator.roles:id,code,name,base_built_in_code',
                'approver.roles:id,code,name,base_built_in_code',
                'lines.product',
            ]);
        } else {
            $cn->loadMissing([
                'branch.businessUnit',
                'salesInvoice.customer',
                'creator',
                'approver',
                'lines.product',
            ]);
        }

        $brand = $this->brandResolver->resolve($tenant, $cn->branch?->businessUnit, $cn->branch);

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 782.0;

        $branchLabel = trim(($brand['branch_name'] ?? 'Main Branch').(! empty($brand['branch_code']) ? ' ('.$brand['branch_code'].')' : ''));

        $startPage = function () use (&$stream, &$pageImages, &$y, $cn): void {
            $stream = '';
            $pageImages = [];
            $stream .= $this->pdf->fillRect(0.0, A4PdfHelper::PAGE_HEIGHT - 8.0, A4PdfHelper::PAGE_WIDTH, 8.0, '0.16 0.13 0.36');
            $stream .= $this->pdf->fillRect(0.0, A4PdfHelper::PAGE_HEIGHT - 10.5, A4PdfHelper::PAGE_WIDTH, 2.5, '0.39 0.33 0.78');
            $y = 788.0;
            $watermark = $this->resolveWatermarkText($cn->status);
            if ($watermark !== null) {
                $stream .= $this->pdf->drawWatermark($watermark);
            }
        };

        $flushPage = function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = [
                    'stream' => $stream,
                    'images' => $pageImages,
                ];
                $stream = '';
                $pageImages = [];
            }
        };

        $startPage();

        // 1. Header: Brand Logo / Monogram (Left) & Document Title + Status Pill (Right)
        $header = $this->pdf->drawBrandHeader($brand, 'COMMERCIAL CREDIT NOTE', $y, $pageImages);
        $stream .= $header['stream'];

        $metaY = $y;
        $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X, $metaY, 'CREDIT NOTE', A4PdfHelper::FONT_SANS_BOLD, 16.5, '0.16 0.13 0.36');
        $metaY -= 16.5;
        $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X, $metaY, $cn->cn_number, A4PdfHelper::FONT_MONO_BOLD, 10.5, '0.07 0.09 0.15');
        $metaY -= 22.0;
        $stream .= $this->drawStatusBadge(A4PdfHelper::RIGHT_X, $metaY, $cn->status);
        $metaY -= 8.0;

        $y = min($header['bottom_y'], $metaY) - 12.0;

        // 2. 4-Column Quick Metadata Strip
        $stripHeight = 38.0;
        $stripBottomY = $y - $stripHeight;
        $stripWidth = A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X;
        $stream .= $this->pdf->fillAndStrokeRoundedRect(
            A4PdfHelper::MARGIN_X,
            $stripBottomY,
            $stripWidth,
            $stripHeight,
            5.5,
            '0.960 0.965 0.978',
            '0.84 0.86 0.91',
        );

        $issueDateLabel = $cn->created_at?->timezone('Asia/Jakarta')->format('d M Y, H:i').' WIB' ?? '-';
        $invoiceLabel = $cn->salesInvoice?->invoice_number ?: '-';
        $returnStatusLabel = $cn->return_received_at
            ? $cn->return_received_at->timezone('Asia/Jakarta')->format('d M Y')
            : 'Pending';

        $metaCells = [
            ['label' => 'CREDIT NOTE NO', 'value' => $cn->cn_number, 'mono' => true],
            ['label' => 'ISSUE DATE', 'value' => $issueDateLabel, 'mono' => false],
            ['label' => 'SALES INVOICE', 'value' => $invoiceLabel, 'mono' => true],
            ['label' => 'RETURN RECEIVED', 'value' => $returnStatusLabel, 'mono' => false],
        ];
        $cellWidth = $stripWidth / 4.0;
        foreach ($metaCells as $cellIdx => $cell) {
            $cellX = A4PdfHelper::MARGIN_X + ($cellIdx * $cellWidth);
            if ($cellIdx > 0) {
                $stream .= $this->pdf->vline($cellX, $stripBottomY + 5.5, $stripBottomY + $stripHeight - 5.5, '0.84 0.86 0.91');
            }
            $stream .= $this->pdf->text($cellX + 10.5, $stripBottomY + 24.5, $cell['label'], A4PdfHelper::FONT_MONO_BOLD, 6.5, '0.42 0.46 0.54', 0.4);
            $stream .= $this->pdf->text(
                $cellX + 10.5,
                $stripBottomY + 10.0,
                $cell['value'],
                $cell['mono'] ? A4PdfHelper::FONT_MONO_BOLD : A4PdfHelper::FONT_SANS_BOLD,
                $cell['mono'] ? 7.8 : 8.4,
                '0.10 0.12 0.18',
            );
        }

        $y = $stripBottomY - 14.0;

        // 3. Side-by-Side Bento Cards: CREDIT TO / CUSTOMER (Left) & CREDIT NOTE REFERENCE (Right)
        $colGap = 13.28;
        $colWidth = ($stripWidth - $colGap) / 2.0;
        $leftCardX = A4PdfHelper::MARGIN_X;
        $rightCardX = A4PdfHelper::MARGIN_X + $colWidth + $colGap;
        $innerMaxWidth = $colWidth - 24.0;

        $customer = $cn->salesInvoice?->customer;
        $customerName = trim(($customer?->name ?? 'Customer').($customer?->code ? ' ['.$customer->code.']' : ''));

        $customerLines = [];
        foreach ($this->pdf->wrapTextByWidth($customerName, A4PdfHelper::FONT_SANS_BOLD, 9.8, $innerMaxWidth) as $chunk) {
            $customerLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS_BOLD, 'size' => 9.8, 'color' => '0.07 0.09 0.15', 'step' => 14.5];
        }
        $customerAddress = ($customer?->address && trim($customer->address) !== '') ? trim($customer->address) : '-';
        foreach ($this->pdf->wrapTextByWidth($customerAddress, A4PdfHelper::FONT_SANS, 8.6, $innerMaxWidth) as $chunk) {
            $customerLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        }
        $customerLines[] = ['text' => 'Phone: '.($customer?->phone_number ?: '-'), 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        foreach ($this->pdf->wrapTextByWidth('Email: '.($customer?->contact_email ?: '-'), A4PdfHelper::FONT_SANS, 8.6, $innerMaxWidth) as $chunk) {
            $customerLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        }
        $customerLines[] = ['text' => 'NPWP: '.($customer?->tax_id_npwp ?: '-'), 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.28 0.32 0.38', 'step' => 13.0];

        $preparedByDisplay = PermissionCatalog::formatUserDisplayWithRole($cn->creator, 'Sales Staff');
        $approverDisplay = $cn->approver
            ? PermissionCatalog::formatUserDisplayWithRole($cn->approver, 'Approver')
            : 'Pending';

        $refLines = [];
        foreach ($this->pdf->wrapTextByWidth('Issued From: '.$branchLabel, A4PdfHelper::FONT_SANS_BOLD, 9.2, $innerMaxWidth) as $chunk) {
            $refLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS_BOLD, 'size' => 9.2, 'color' => '0.07 0.09 0.15', 'step' => 14.5];
        }
        $refLines[] = ['text' => 'Invoice Ref: '.$invoiceLabel, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        foreach ($this->pdf->wrapTextByWidth('Prepared By: '.$preparedByDisplay, A4PdfHelper::FONT_SANS, 8.6, $innerMaxWidth) as $chunk) {
            $refLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        }
        foreach ($this->pdf->wrapTextByWidth('Approved By: '.$approverDisplay, A4PdfHelper::FONT_SANS, 8.6, $innerMaxWidth) as $chunk) {
            $refLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        }

        $leftContentHeight = array_sum(array_column($customerLines, 'step'));
        $rightContentHeight = array_sum(array_column($refLines, 'step'));
        $cardHeaderBand = 22.0;
        $cardHeight = $cardHeaderBand + 14.0 + max($leftContentHeight, $rightContentHeight) + 6.0;
        $cardBottomY = $y - $cardHeight;

        foreach ([[$leftCardX, 'CREDIT TO / CUSTOMER'], [$rightCardX, 'CREDIT NOTE & APPROVAL REF']] as [$cardX, $cardTitle]) {
            $stream .= $this->pdf->fillAndStrokeRoundedRect(
                $cardX,
                $cardBottomY,
                $colWidth,
                $cardHeight,
                5.5,
                '1.00 1.00 1.00',
                '0.85 0.87 0.91',
            );
            $stream .= $this->pdf->fillTopRoundedBand(
                $cardX,
                $y - $cardHeaderBand,
                $colWidth,
                $cardHeaderBand,
                5.5,
                '0.945 0.950 0.968',
                '0.85 0.87 0.91',
            );
            $stream .= $this->pdf->fillRect($cardX + 11.0, $y - 14.8, 2.8, 8.0, '0.39 0.33 0.78');
            $stream .= $this->pdf->text($cardX + 18.5, $y - 13.8, $cardTitle, A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.22 0.25 0.34', 0.45);
        }

        $cursorLeftY = $y - $cardHeaderBand - 15.0;
        foreach ($customerLines as $lineSpec) {
            $stream .= $this->pdf->text($leftCardX + 12.0, $cursorLeftY, $lineSpec['text'], $lineSpec['font'], $lineSpec['size'], $lineSpec['color']);
            $cursorLeftY -= $lineSpec['step'];
        }

        $cursorRightY = $y - $cardHeaderBand - 15.0;
        foreach ($refLines as $lineSpec) {
            $stream .= $this->pdf->text($rightCardX + 12.0, $cursorRightY, $lineSpec['text'], $lineSpec['font'], $lineSpec['size'], $lineSpec['color']);
            $cursorRightY -= $lineSpec['step'];
        }

        $y = $cardBottomY - 15.0;

        // 4. Line Items Table
        $drawTableHeader = function () use (&$stream, &$y): void {
            $barHeight = 25.0;
            $barBottom = $y - $barHeight;
            $stream .= $this->pdf->fillTopRoundedBand(
                A4PdfHelper::MARGIN_X,
                $barBottom,
                A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X,
                $barHeight,
                5.5,
                '0.15 0.14 0.28',
                '0.15 0.14 0.28',
            );
            $headerBaseline = $barBottom + 9.2;
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 10.0, $headerBaseline, 'NO', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 34.0, $headerBaseline, 'ITEM & RETURN CONDITION', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $this->pdf->textRight(338.0, $headerBaseline, 'QTY', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $this->pdf->textRight(422.0, $headerBaseline, 'UNIT PRICE', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $this->pdf->textRight(464.0, $headerBaseline, 'PPN', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X - 10.0, $headerBaseline, 'LINE TOTAL', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $y = $barBottom;
        };

        $drawTableHeader();

        $subtotal = 0.0;
        foreach ($cn->lines as $idx => $line) {
            $qty = (float) $line->qty;
            $unitPrice = (float) $line->unit_price;
            $taxRate = (float) $line->tax_rate;
            $lineTotal = (float) $line->line_total;
            $subtotal += $qty * $unitPrice;

            $description = trim((string) ($line->product?->name ?? 'Credit Adjustment'));
            $conditionLabel = $this->pdf->formatStatusLabel((string) $line->return_condition);
            $metaBadge = ($line->product?->sku ? '['.$line->product->sku.'] · ' : '').$conditionLabel;
            $wrappedDesc = $this->pdf->wrapTextByWidth($description, A4PdfHelper::FONT_SANS_BOLD, 8.8, 198.0);
            $totalItemLines = count($wrappedDesc) + 1;
            $rowHeight = max(29.0, ($totalItemLines * 12.5) + 14.0);

            if ($y - $rowHeight < 140.0) {
                $flushPage();
                $startPage();
                $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X, $y, $cn->cn_number.' (Continued)', A4PdfHelper::FONT_SANS_BOLD, 9.5, '0.30 0.33 0.38');
                $y -= 15.0;
                $drawTableHeader();
            }

            $rowBottomY = $y - $rowHeight;
            if ($idx % 2 === 1) {
                $stream .= $this->pdf->fillRect(A4PdfHelper::MARGIN_X, $rowBottomY, A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X, $rowHeight, '0.976 0.980 0.988');
            }

            $firstLineBaseline = $y - 15.0;
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 10.0, $firstLineBaseline, str_pad((string) ($idx + 1), 2, '0', STR_PAD_LEFT), A4PdfHelper::FONT_MONO_BOLD, 7.8, '0.42 0.46 0.54');

            $itemCursorY = $firstLineBaseline;
            foreach ($wrappedDesc as $descChunk) {
                $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 34.0, $itemCursorY, $descChunk, A4PdfHelper::FONT_SANS_BOLD, 8.8, '0.08 0.10 0.16');
                $itemCursorY -= 12.5;
            }
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 34.0, $itemCursorY + 0.5, $metaBadge, A4PdfHelper::FONT_MONO, 7.2, '0.36 0.32 0.65');

            $stream .= $this->pdf->textRight(338.0, $firstLineBaseline, $this->pdf->formatQty($qty), A4PdfHelper::FONT_MONO_BOLD, 8.0, '0.18 0.21 0.27');
            $stream .= $this->pdf->textRight(422.0, $firstLineBaseline, $this->pdf->formatIdr($unitPrice), A4PdfHelper::FONT_MONO, 8.0, '0.18 0.21 0.27');
            $stream .= $this->pdf->textRight(464.0, $firstLineBaseline, number_format($taxRate * 100, 0).'%', A4PdfHelper::FONT_MONO, 8.0, '0.35 0.39 0.46');
            $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X - 10.0, $firstLineBaseline, $this->pdf->formatIdr($lineTotal), A4PdfHelper::FONT_MONO_BOLD, 8.2, '0.07 0.09 0.15');

            $stream .= $this->pdf->vline(A4PdfHelper::MARGIN_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $this->pdf->vline(A4PdfHelper::RIGHT_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $this->pdf->hline(A4PdfHelper::MARGIN_X, A4PdfHelper::RIGHT_X, $rowBottomY, '0.85 0.87 0.91');
            $y = $rowBottomY;
        }

        $totalAmount = (float) $cn->total_amount;
        $taxAmount = max(0.0, round($totalAmount - $subtotal, 2));

        // 5. Notes & Reason Box (Left) & Totals Box (Right)
        $summaryRows = [
            ['label' => 'Subtotal (Excl. Tax)', 'value' => $this->pdf->formatIdr($subtotal), 'color' => '0.12 0.15 0.20'],
            ['label' => 'PPN / Tax', 'value' => $this->pdf->formatIdr($taxAmount), 'color' => '0.12 0.15 0.20'],
        ];

        $summaryBandHeight = 29.0;
        $summaryRowStep = 16.5;
        $summaryBodyHeight = 16.0 + (count($summaryRows) * $summaryRowStep) + 6.0;
        $summaryHeight = $summaryBodyHeight + $summaryBandHeight;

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

        $summaryWidth = 249.0;
        $summaryX = A4PdfHelper::RIGHT_X - $summaryWidth;
        $notesWidth = $stripWidth - $summaryWidth - $colGap;
        $wrappedNotes = $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $notesWidth - 24.0);
        $notesMinHeight = max($summaryHeight, 36.0 + (count($wrappedNotes) * 12.8) + 12.0);
        $boxHeight = max($summaryHeight, $notesMinHeight);

        if ($y - 15.0 - $boxHeight < 52.0) {
            $flushPage();
            $startPage();
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X, $y, $cn->cn_number.' (Credit Summary)', A4PdfHelper::FONT_SANS_BOLD, 9.5, '0.30 0.33 0.38');
            $y -= 15.0;
        }

        $y -= 15.0;
        $boxBottomY = $y - $boxHeight;

        $stream .= $this->pdf->fillAndStrokeRoundedRect(
            A4PdfHelper::MARGIN_X,
            $boxBottomY,
            $notesWidth,
            $boxHeight,
            5.5,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->fillTopRoundedBand(
            A4PdfHelper::MARGIN_X,
            $y - 22.0,
            $notesWidth,
            22.0,
            5.5,
            '0.945 0.950 0.968',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->fillRect(A4PdfHelper::MARGIN_X + 11.0, $y - 14.8, 2.8, 8.0, '0.39 0.33 0.78');
        $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 18.5, $y - 13.8, 'REASON & NOTES', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.22 0.25 0.34', 0.45);

        $notesCursorY = $y - 36.0;
        foreach ($wrappedNotes as $noteLine) {
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 12.0, $notesCursorY, $noteLine, A4PdfHelper::FONT_SANS, 8.5, '0.22 0.25 0.32');
            $notesCursorY -= 12.8;
        }

        // Right-aligned Totals Card
        $stream .= $this->pdf->fillAndStrokeRoundedRect(
            $summaryX,
            $boxBottomY,
            $summaryWidth,
            $boxHeight,
            5.5,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->fillBottomRoundedBand(
            $summaryX,
            $boxBottomY,
            $summaryWidth,
            $summaryBandHeight,
            5.5,
            '0.935 0.932 0.985',
            '0.80 0.78 0.92',
        );

        $totalsRightX = A4PdfHelper::RIGHT_X - 12.0;
        $rowY = $y - 17.5;
        foreach ($summaryRows as $row) {
            $stream .= $this->pdf->text($summaryX + 12.0, $rowY, $row['label'], A4PdfHelper::FONT_SANS, 8.8, '0.32 0.36 0.43');
            $stream .= $this->pdf->textRight($totalsRightX, $rowY, $row['value'], A4PdfHelper::FONT_MONO_BOLD, 8.2, $row['color']);
            $rowY -= $summaryRowStep;
        }

        $totalBaseline = $boxBottomY + 10.5;
        $stream .= $this->pdf->text($summaryX + 12.0, $totalBaseline, 'TOTAL CREDIT', A4PdfHelper::FONT_SANS_BOLD, 9.5, '0.16 0.13 0.36');
        $stream .= $this->pdf->textRight($totalsRightX, $totalBaseline, $this->pdf->formatIdr($totalAmount), A4PdfHelper::FONT_MONO_BOLD, 10.0, '0.16 0.13 0.36');

        $flushPage();

        // Stamp page footers
        $totalPages = count($pages);
        $footerLeft = $brand['brand_name'].' | Credit Note '.$cn->cn_number;
        foreach ($pages as $pageIdx => &$pageData) {
            $pageData['stream'] .= $this->pdf->drawPageFooter($footerLeft, $pageIdx + 1, $totalPages);
        }
        unset($pageData);

        return $this->pdf->compilePdf($pages);
    }

    private function drawStatusBadge(float $rightX, float $bottomY, string $status): string
    {
        [$fillRgb, $borderRgb, $textRgb] = match ($status) {
            'POSTED' => ['0.91 0.97 0.93', '0.62 0.86 0.71', '0.07 0.42 0.23'],
            'APPROVED' => ['0.93 0.94 0.99', '0.73 0.76 0.93', '0.24 0.23 0.56'],
            'PENDING_APPROVAL' => ['0.99 0.95 0.87', '0.94 0.79 0.48', '0.56 0.31 0.04'],
            'REJECTED' => ['0.99 0.92 0.92', '0.93 0.70 0.70', '0.60 0.12 0.12'],
            default => ['0.94 0.95 0.97', '0.79 0.82 0.88', '0.25 0.29 0.36'],
        };

        $label = 'Status: '.$this->pdf->formatStatusLabel($status);
        $textWidth = $this->pdf->measureTextWidth($label, A4PdfHelper::FONT_MONO_BOLD, 7.6);
        $badgeWidth = $textWidth + 23.0;
        $badgeHeight = 17.5;
        $badgeX = $rightX - $badgeWidth;

        $out = $this->pdf->fillAndStrokeRoundedRect($badgeX, $bottomY, $badgeWidth, $badgeHeight, 8.75, $fillRgb, $borderRgb);
        $out .= $this->pdf->fillCircle($badgeX + 9.0, $bottomY + ($badgeHeight / 2.0), 2.2, $textRgb);
        $out .= $this->pdf->text($badgeX + 15.0, $bottomY + 6.0, $label, A4PdfHelper::FONT_MONO_BOLD, 7.6, $textRgb);

        return $out;
    }

    private function resolveWatermarkText(string $status): ?string
    {
        return match ($status) {
            'DRAFT' => 'DRAFT',
            'PENDING_APPROVAL' => 'PENDING',
            'REJECTED' => 'REJECTED',
            default => null,
        };
    }
}
