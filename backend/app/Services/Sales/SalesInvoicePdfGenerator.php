<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates a self-contained A4 PDF Commercial Sales Invoice document without third-party binaries.
 */
final class SalesInvoicePdfGenerator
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
     * Generates raw %PDF-1.4 bytes for the given SalesInvoice.
     */
    public function generate(Tenant $tenant, SalesInvoice $invoice): string
    {
        if ($invoice->exists) {
            $invoice->loadMissing([
                'branch.businessUnit',
                'customer',
                'salesOrder',
                'creator.roles:id,code,name,base_built_in_code',
                'verifier.roles:id,code,name,base_built_in_code',
                'lines',
            ]);
        } else {
            $invoice->loadMissing([
                'branch.businessUnit',
                'customer',
                'salesOrder',
                'creator',
                'verifier',
                'lines',
            ]);
        }

        $brand = $this->brandResolver->resolve($tenant, $invoice->branch?->businessUnit, $invoice->branch);

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 782.0;

        $branchLabel = trim(($brand['branch_name'] ?? 'Main Branch').(! empty($brand['branch_code']) ? ' ('.$brand['branch_code'].')' : ''));

        $startPage = function () use (&$stream, &$pageImages, &$y, $invoice): void {
            $stream = '';
            $pageImages = [];
            $stream .= $this->pdf->fillRect(0.0, A4PdfHelper::PAGE_HEIGHT - 8.0, A4PdfHelper::PAGE_WIDTH, 8.0, '0.16 0.13 0.36');
            $stream .= $this->pdf->fillRect(0.0, A4PdfHelper::PAGE_HEIGHT - 10.5, A4PdfHelper::PAGE_WIDTH, 2.5, '0.39 0.33 0.78');
            $y = 788.0;
            $watermark = $this->resolveWatermarkText($invoice->status);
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

        // 1. Executive Header: Shared Brand Logo / Monogram (Left) & Document Title + Status Pill (Right)
        $header = $this->pdf->drawBrandHeader($brand, 'COMMERCIAL SALES INVOICE', $y, $pageImages);
        $stream .= $header['stream'];

        $metaY = $y;
        $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X, $metaY, 'SALES INVOICE', 'F2', 16.0, '0.16 0.13 0.36');
        $metaY -= 15.5;
        $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X, $metaY, $invoice->invoice_number, 'F2', 11.0, '0.07 0.09 0.15');
        $metaY -= 20.0;

        $stream .= $this->drawStatusBadge(A4PdfHelper::RIGHT_X, $metaY, $invoice->status);
        $metaY -= 6.0;

        $y = min($header['bottom_y'], $metaY) - 10.0;

        // 2. 4-Column Quick Metadata Strip
        $stripHeight = 34.0;
        $stripBottomY = $y - $stripHeight;
        $stripWidth = A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X;
        $stream .= $this->pdf->fillAndStrokeRoundedRect(
            A4PdfHelper::MARGIN_X,
            $stripBottomY,
            $stripWidth,
            $stripHeight,
            5.0,
            '0.960 0.965 0.978',
            '0.84 0.86 0.91',
        );

        $issueDateLabel = $invoice->created_at?->timezone('Asia/Jakarta')->format('d M Y') ?? '-';
        $dueDateLabel = $invoice->due_date?->format('d M Y') ?? '-';
        $taxInvoiceLabel = ($invoice->tax_invoice_no && trim($invoice->tax_invoice_no) !== '')
            ? trim($invoice->tax_invoice_no)
            : '-';

        $metaCells = [
            ['label' => 'INVOICE NUMBER', 'value' => $invoice->invoice_number],
            ['label' => 'ISSUE DATE', 'value' => $issueDateLabel],
            ['label' => 'DUE DATE', 'value' => $dueDateLabel],
            ['label' => 'TAX INVOICE NO', 'value' => $taxInvoiceLabel],
        ];
        $cellWidth = $stripWidth / 4.0;
        foreach ($metaCells as $cellIdx => $cell) {
            $cellX = A4PdfHelper::MARGIN_X + ($cellIdx * $cellWidth);
            if ($cellIdx > 0) {
                $stream .= $this->pdf->vline($cellX, $stripBottomY + 5.0, $stripBottomY + $stripHeight - 5.0, '0.84 0.86 0.91');
            }
            $stream .= $this->pdf->text($cellX + 10.0, $stripBottomY + 21.5, $cell['label'], 'F2', 6.8, '0.42 0.46 0.54');
            $stream .= $this->pdf->text($cellX + 10.0, $stripBottomY + 9.0, $cell['value'], 'F2', 8.5, '0.10 0.12 0.18');
        }

        $y = $stripBottomY - 12.0;

        // 3. Side-by-Side Bento Cards: BILL TO / CUSTOMER (Left) & BILLING & AR REFERENCE (Right)
        $colGap = 13.28;
        $colWidth = ($stripWidth - $colGap) / 2.0;
        $leftCardX = A4PdfHelper::MARGIN_X;
        $rightCardX = A4PdfHelper::MARGIN_X + $colWidth + $colGap;
        $innerMaxWidth = $colWidth - 22.0;

        $customer = $invoice->customer;
        $customerName = trim(($customer?->name ?? 'Customer').($customer?->code ? ' ['.$customer->code.']' : ''));

        $customerLines = [];
        foreach ($this->pdf->wrapTextByWidth($customerName, 'F2', 9.5, $innerMaxWidth) as $chunk) {
            $customerLines[] = ['text' => $chunk, 'font' => 'F2', 'size' => 9.5, 'color' => '0.07 0.09 0.15', 'step' => 12.5];
        }
        $customerAddress = ($customer?->address && trim($customer->address) !== '') ? trim($customer->address) : '-';
        foreach ($this->pdf->wrapTextByWidth($customerAddress, 'F1', 8.2, $innerMaxWidth) as $chunk) {
            $customerLines[] = ['text' => $chunk, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        }
        $customerLines[] = ['text' => 'NPWP: '.($customer?->tax_id_npwp ?: '-'), 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        $customerLines[] = ['text' => 'Phone: '.($customer?->phone_number ?: '-'), 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        foreach ($this->pdf->wrapTextByWidth('Email: '.($customer?->contact_email ?: '-'), 'F1', 8.2, $innerMaxWidth) as $chunk) {
            $customerLines[] = ['text' => $chunk, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        }

        $soLabel = $invoice->salesOrder?->so_number ?: 'Manual';
        $preparedByDisplay = PermissionCatalog::formatUserDisplayWithRole($invoice->creator, 'Accountant');
        $verifierDisplay = $invoice->verifier
            ? PermissionCatalog::formatUserDisplayWithRole($invoice->verifier, 'Authorized')
            : 'Pending';

        $billingLines = [];
        foreach ($this->pdf->wrapTextByWidth('Issued From: '.$branchLabel, 'F2', 9.0, $innerMaxWidth) as $chunk) {
            $billingLines[] = ['text' => $chunk, 'font' => 'F2', 'size' => 9.0, 'color' => '0.07 0.09 0.15', 'step' => 12.5];
        }
        $billingLines[] = ['text' => 'Sales Order: '.$soLabel, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        foreach ($this->pdf->wrapTextByWidth('Prepared By: '.$preparedByDisplay, 'F1', 8.2, $innerMaxWidth) as $chunk) {
            $billingLines[] = ['text' => $chunk, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        }
        foreach ($this->pdf->wrapTextByWidth('AR Verified By: '.$verifierDisplay, 'F1', 8.2, $innerMaxWidth) as $chunk) {
            $billingLines[] = ['text' => $chunk, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        }

        $leftContentHeight = array_sum(array_column($customerLines, 'step'));
        $rightContentHeight = array_sum(array_column($billingLines, 'step'));
        $cardHeaderBand = 20.0;
        $cardHeight = $cardHeaderBand + 10.0 + max($leftContentHeight, $rightContentHeight) + 6.0;
        $cardBottomY = $y - $cardHeight;

        foreach ([[$leftCardX, 'BILL TO / CUSTOMER'], [$rightCardX, 'BILLING & AR REFERENCE']] as [$cardX, $cardTitle]) {
            $stream .= $this->pdf->fillAndStrokeRoundedRect(
                $cardX,
                $cardBottomY,
                $colWidth,
                $cardHeight,
                5.0,
                '1.00 1.00 1.00',
                '0.85 0.87 0.91',
            );
            $stream .= $this->pdf->fillTopRoundedBand(
                $cardX,
                $y - $cardHeaderBand,
                $colWidth,
                $cardHeaderBand,
                5.0,
                '0.945 0.950 0.968',
                '0.85 0.87 0.91',
            );
            $stream .= $this->pdf->fillRect($cardX + 10.0, $y - 13.5, 2.8, 7.5, '0.39 0.33 0.78');
            $stream .= $this->pdf->text($cardX + 17.0, $y - 12.8, $cardTitle, 'F2', 7.5, '0.22 0.25 0.34');
        }

        $cursorLeftY = $y - $cardHeaderBand - 12.0;
        foreach ($customerLines as $lineSpec) {
            $stream .= $this->pdf->text($leftCardX + 11.0, $cursorLeftY, $lineSpec['text'], $lineSpec['font'], $lineSpec['size'], $lineSpec['color']);
            $cursorLeftY -= $lineSpec['step'];
        }

        $cursorRightY = $y - $cardHeaderBand - 12.0;
        foreach ($billingLines as $lineSpec) {
            $stream .= $this->pdf->text($rightCardX + 11.0, $cursorRightY, $lineSpec['text'], $lineSpec['font'], $lineSpec['size'], $lineSpec['color']);
            $cursorRightY -= $lineSpec['step'];
        }

        $y = $cardBottomY - 14.0;

        // 4. Line Items Table
        $drawTableHeader = function () use (&$stream, &$y): void {
            $barHeight = 22.0;
            $barBottom = $y - $barHeight;
            $stream .= $this->pdf->fillTopRoundedBand(
                A4PdfHelper::MARGIN_X,
                $barBottom,
                A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X,
                $barHeight,
                5.0,
                '0.15 0.14 0.28',
                '0.15 0.14 0.28',
            );
            $headerBaseline = $barBottom + 7.5;
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 8.0, $headerBaseline, 'NO', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 30.0, $headerBaseline, 'ITEM DESCRIPTION', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->pdf->textRight(342.0, $headerBaseline, 'QTY', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->pdf->textRight(424.0, $headerBaseline, 'UNIT PRICE', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->pdf->textRight(466.0, $headerBaseline, 'TAX %', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X - 8.0, $headerBaseline, 'LINE TOTAL', 'F2', 7.5, '0.96 0.97 1.00');
            $y = $barBottom;
        };

        $drawTableHeader();

        $subtotal = 0.0;
        foreach ($invoice->lines as $idx => $line) {
            $qty = (float) $line->qty;
            $unitPrice = (float) $line->unit_price;
            $taxRate = (float) $line->tax_rate;
            $lineTotal = (float) $line->line_total;
            $subtotal += $qty * $unitPrice;

            $description = trim((string) ($line->description ?? 'Item'));
            $wrappedDesc = $this->pdf->wrapTextByWidth($description, 'F2', 8.5, 202.0);
            $rowHeight = max(24.0, (count($wrappedDesc) * 11.0) + 10.0);

            if ($y - $rowHeight < 140.0) {
                $flushPage();
                $startPage();
                $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X, $y, $invoice->invoice_number.' (Continued)', 'F2', 9.5, '0.30 0.33 0.38');
                $y -= 14.0;
                $drawTableHeader();
            }

            $rowBottomY = $y - $rowHeight;
            if ($idx % 2 === 1) {
                $stream .= $this->pdf->fillRect(A4PdfHelper::MARGIN_X, $rowBottomY, A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X, $rowHeight, '0.976 0.980 0.988');
            }

            $firstLineBaseline = $y - 13.0;
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 8.0, $firstLineBaseline, str_pad((string) ($idx + 1), 2, '0', STR_PAD_LEFT), 'F2', 8.0, '0.42 0.46 0.54');

            $itemCursorY = $firstLineBaseline;
            foreach ($wrappedDesc as $descChunk) {
                $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 30.0, $itemCursorY, $descChunk, 'F2', 8.5, '0.08 0.10 0.16');
                $itemCursorY -= 11.0;
            }

            $stream .= $this->pdf->textRight(342.0, $firstLineBaseline, $this->pdf->formatQty($qty), 'F2', 8.5, '0.18 0.21 0.27');
            $stream .= $this->pdf->textRight(424.0, $firstLineBaseline, $this->pdf->formatIdr($unitPrice), 'F1', 8.5, '0.18 0.21 0.27');
            $stream .= $this->pdf->textRight(466.0, $firstLineBaseline, number_format($taxRate * 100, 0).'%', 'F1', 8.5, '0.35 0.39 0.46');
            $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X - 8.0, $firstLineBaseline, $this->pdf->formatIdr($lineTotal), 'F2', 8.5, '0.07 0.09 0.15');

            $stream .= $this->pdf->vline(A4PdfHelper::MARGIN_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $this->pdf->vline(A4PdfHelper::RIGHT_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $this->pdf->hline(A4PdfHelper::MARGIN_X, A4PdfHelper::RIGHT_X, $rowBottomY, '0.85 0.87 0.91');
            $y = $rowBottomY;
        }

        $totalAmount = (float) $invoice->total_amount;
        $paidAmount = (float) $invoice->paid_amount;
        $creditedAmount = (float) $invoice->credited_amount;
        $taxAmount = max(0.0, round($totalAmount - $subtotal, 2));
        $openBalance = max(0.0, round($totalAmount - $paidAmount - $creditedAmount, 2));
        $arRef = ($invoice->ar_payment_reference && trim($invoice->ar_payment_reference) !== '')
            ? trim($invoice->ar_payment_reference)
            : null;

        // 5. Totals & Settlement Summary Box (235pt right-aligned) + Optional Notes Box (Left)
        $summaryRows = [
            ['label' => 'Subtotal (Excl. Tax)', 'value' => $this->pdf->formatIdr($subtotal)],
            ['label' => 'Tax Amount', 'value' => $this->pdf->formatIdr($taxAmount)],
            ['label' => 'Total Invoice', 'value' => $this->pdf->formatIdr($totalAmount)],
            ['label' => 'Paid Amount', 'value' => $this->pdf->formatIdr($paidAmount)],
            ['label' => 'Credited Amount', 'value' => $this->pdf->formatIdr($creditedAmount)],
        ];
        if ($arRef !== null) {
            $summaryRows[] = ['label' => 'AR Ref', 'value' => $arRef];
        }

        $summaryBandHeight = 25.0;
        $summaryBodyHeight = 14.0 + (count($summaryRows) * 15.5) + 4.0;
        $summaryHeight = $summaryBodyHeight + $summaryBandHeight;

        $hasNotes = $invoice->notes !== null && trim($invoice->notes) !== '';
        $summaryWidth = 235.0;
        $summaryX = A4PdfHelper::RIGHT_X - $summaryWidth;
        $notesWidth = $stripWidth - $summaryWidth - $colGap;
        $wrappedNotes = $hasNotes
            ? $this->pdf->wrapMultilineTextByWidth(trim((string) $invoice->notes), 'F1', 8.2, $notesWidth - 22.0)
            : [];
        $notesMinHeight = $hasNotes ? max($summaryHeight, 30.0 + (count($wrappedNotes) * 11.2) + 10.0) : $summaryHeight;
        $boxHeight = max($summaryHeight, $notesMinHeight);

        if ($y - 14.0 - $boxHeight < 52.0) {
            $flushPage();
            $startPage();
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X, $y, $invoice->invoice_number.' (Settlement Summary)', 'F2', 9.5, '0.30 0.33 0.38');
            $y -= 14.0;
        }

        $y -= 14.0;
        $boxBottomY = $y - $boxHeight;

        if ($hasNotes) {
            $stream .= $this->pdf->fillAndStrokeRoundedRect(
                A4PdfHelper::MARGIN_X,
                $boxBottomY,
                $notesWidth,
                $boxHeight,
                5.0,
                '1.00 1.00 1.00',
                '0.85 0.87 0.91',
            );
            $stream .= $this->pdf->fillTopRoundedBand(
                A4PdfHelper::MARGIN_X,
                $y - 19.0,
                $notesWidth,
                19.0,
                5.0,
                '0.945 0.950 0.968',
                '0.85 0.87 0.91',
            );
            $stream .= $this->pdf->fillRect(A4PdfHelper::MARGIN_X + 10.0, $y - 13.0, 2.8, 7.5, '0.39 0.33 0.78');
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 17.0, $y - 12.2, 'INVOICE NOTES', 'F2', 7.5, '0.22 0.25 0.34');

            $notesCursorY = $y - 31.0;
            foreach ($wrappedNotes as $noteLine) {
                $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 11.0, $notesCursorY, $noteLine, 'F1', 8.2, '0.22 0.25 0.32');
                $notesCursorY -= 11.2;
            }
        }

        // Right-aligned 235pt Totals & Settlement Card
        $stream .= $this->pdf->fillAndStrokeRoundedRect(
            $summaryX,
            $boxBottomY,
            $summaryWidth,
            $boxHeight,
            5.0,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->fillBottomRoundedBand(
            $summaryX,
            $boxBottomY,
            $summaryWidth,
            $summaryBandHeight,
            5.0,
            '0.935 0.932 0.985',
            '0.80 0.78 0.92',
        );

        $totalsRightX = A4PdfHelper::RIGHT_X - 11.0;
        $rowY = $y - 15.5;
        foreach ($summaryRows as $row) {
            $stream .= $this->pdf->text($summaryX + 11.0, $rowY, $row['label'], 'F1', 8.5, '0.32 0.36 0.43');
            $stream .= $this->pdf->textRight($totalsRightX, $rowY, $row['value'], 'F2', 8.5, '0.12 0.15 0.20');
            $rowY -= 15.5;
        }

        $openBaseline = $boxBottomY + 8.5;
        $stream .= $this->pdf->text($summaryX + 11.0, $openBaseline, 'OPEN AR BALANCE', 'F2', 9.2, '0.16 0.13 0.36');
        $stream .= $this->pdf->textRight($totalsRightX, $openBaseline, $this->pdf->formatIdr($openBalance), 'F2', 10.2, '0.16 0.13 0.36');

        $flushPage();

        // Stamp page footers
        $totalPages = count($pages);
        $footerLeft = $brand['brand_name'].' | Sales Invoice '.$invoice->invoice_number;
        foreach ($pages as $pageIdx => &$pageData) {
            $pageData['stream'] .= $this->pdf->drawPageFooter($footerLeft, $pageIdx + 1, $totalPages);
        }
        unset($pageData);

        return $this->pdf->compilePdf($pages);
    }

    private function drawStatusBadge(float $rightX, float $bottomY, string $status): string
    {
        [$fillRgb, $borderRgb, $textRgb] = match ($status) {
            'PAID' => ['0.91 0.97 0.93', '0.62 0.86 0.71', '0.07 0.42 0.23'],
            'PARTIALLY_PAID', 'ISSUED' => ['0.93 0.94 0.99', '0.73 0.76 0.93', '0.24 0.23 0.56'],
            'OVERDUE', 'VOIDED' => ['0.99 0.92 0.92', '0.93 0.70 0.70', '0.60 0.12 0.12'],
            default => ['0.94 0.95 0.97', '0.79 0.82 0.88', '0.25 0.29 0.36'],
        };

        $label = 'Status: '.$status;
        $textWidth = $this->pdf->measureTextWidth($label, 'F2', 8.0);
        $badgeWidth = $textWidth + 20.0;
        $badgeHeight = 16.5;
        $badgeX = $rightX - $badgeWidth;

        $out = $this->pdf->fillAndStrokeRoundedRect($badgeX, $bottomY, $badgeWidth, $badgeHeight, 8.0, $fillRgb, $borderRgb);
        $out .= $this->pdf->fillCircle($badgeX + 8.5, $bottomY + ($badgeHeight / 2.0), 2.3, $textRgb);
        $out .= $this->pdf->text($badgeX + 14.0, $bottomY + 5.4, $label, 'F2', 8.0, $textRgb);

        return $out;
    }

    private function resolveWatermarkText(string $status): ?string
    {
        return match ($status) {
            'DRAFT' => 'DRAFT',
            'VOIDED' => 'VOIDED',
            default => null,
        };
    }
}
