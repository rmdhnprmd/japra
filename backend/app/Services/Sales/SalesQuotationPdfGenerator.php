<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates a self-contained A4 PDF Commercial Sales Quotation document without third-party binaries.
 */
final class SalesQuotationPdfGenerator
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
     * Generates raw %PDF-1.4 bytes for the given SalesQuotation.
     */
    public function generate(Tenant $tenant, SalesQuotation $quotation): string
    {
        if ($quotation->exists) {
            $quotation->loadMissing([
                'branch.businessUnit',
                'customer',
                'creator.roles:id,code,name,base_built_in_code',
                'lines.product',
            ]);
        } else {
            $quotation->loadMissing([
                'branch.businessUnit',
                'customer',
                'creator',
                'lines.product',
            ]);
        }

        $brand = $this->brandResolver->resolve($tenant, $quotation->branch?->businessUnit, $quotation->branch);

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 782.0;

        $branchLabel = trim(($brand['branch_name'] ?? 'Main Branch').(! empty($brand['branch_code']) ? ' ('.$brand['branch_code'].')' : ''));

        $startPage = function () use (&$stream, &$pageImages, &$y, $quotation): void {
            $stream = '';
            $pageImages = [];
            $stream .= $this->pdf->fillRect(0.0, A4PdfHelper::PAGE_HEIGHT - 8.0, A4PdfHelper::PAGE_WIDTH, 8.0, '0.16 0.13 0.36');
            $stream .= $this->pdf->fillRect(0.0, A4PdfHelper::PAGE_HEIGHT - 10.5, A4PdfHelper::PAGE_WIDTH, 2.5, '0.39 0.33 0.78');
            $y = 788.0;
            $watermark = $this->resolveWatermarkText($quotation->status);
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

        // 1. Executive Header
        $header = $this->pdf->drawBrandHeader($brand, 'COMMERCIAL SALES QUOTATION', $y, $pageImages);
        $stream .= $header['stream'];

        $metaY = $y;
        $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X, $metaY, 'SALES QUOTATION', 'F2', 16.0, '0.16 0.13 0.36');
        $metaY -= 15.5;
        $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X, $metaY, $quotation->quotation_number, 'F2', 11.0, '0.07 0.09 0.15');
        $metaY -= 20.0;

        $stream .= $this->drawStatusBadge(A4PdfHelper::RIGHT_X, $metaY, $quotation->status);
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

        $createdLabel = $quotation->created_at?->timezone('Asia/Jakarta')->format('d M Y, H:i').' WIB' ?? '-';
        $validUntilLabel = $quotation->valid_until ? $quotation->valid_until->format('d M Y') : '-';
        $termsDays = $quotation->customer?->payment_terms_days ?? 30;
        $metaCells = [
            ['label' => 'QUOTATION NO', 'value' => $quotation->quotation_number],
            ['label' => 'ISSUE DATE', 'value' => $createdLabel],
            ['label' => 'VALID UNTIL', 'value' => $validUntilLabel],
            ['label' => 'PAYMENT TERMS', 'value' => 'Net '.$termsDays.' Days'],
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

        // 3. Side-by-Side Bento Cards: QUOTED TO / CUSTOMER & QUOTATION DETAILS
        $colGap = 13.28;
        $colWidth = ($stripWidth - $colGap) / 2.0;
        $leftCardX = A4PdfHelper::MARGIN_X;
        $rightCardX = A4PdfHelper::MARGIN_X + $colWidth + $colGap;
        $innerMaxWidth = $colWidth - 22.0;

        $customer = $quotation->customer;
        $customerName = trim(($customer?->name ?? 'Customer').($customer?->code ? ' ['.$customer->code.']' : ''));

        $customerLines = [];
        foreach ($this->pdf->wrapTextByWidth($customerName, 'F2', 9.5, $innerMaxWidth) as $chunk) {
            $customerLines[] = ['text' => $chunk, 'font' => 'F2', 'size' => 9.5, 'color' => '0.07 0.09 0.15', 'step' => 12.5];
        }
        $customerAddress = ($customer?->address && trim($customer->address) !== '') ? trim($customer->address) : '-';
        foreach ($this->pdf->wrapTextByWidth($customerAddress, 'F1', 8.2, $innerMaxWidth) as $chunk) {
            $customerLines[] = ['text' => $chunk, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        }
        foreach ($this->pdf->wrapTextByWidth('Email: '.($customer?->contact_email ?: '-'), 'F1', 8.2, $innerMaxWidth) as $chunk) {
            $customerLines[] = ['text' => $chunk, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        }
        $customerLines[] = ['text' => 'Phone / WA: '.($customer?->phone_number ?: '-'), 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        $customerLines[] = ['text' => 'NPWP: '.($customer?->tax_id_npwp ?: '-'), 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];

        $preparedByDisplay = PermissionCatalog::formatUserDisplayWithRole($quotation->creator, 'Sales Staff');
        $sentLabel = $quotation->sent_at
            ? $quotation->sent_at->timezone('Asia/Jakarta')->format('d M Y, H:i').' WIB'
            : 'Not sent yet';

        $quoteInfoLines = [];
        foreach ($this->pdf->wrapTextByWidth('Issued From: '.$branchLabel, 'F2', 9.0, $innerMaxWidth) as $chunk) {
            $quoteInfoLines[] = ['text' => $chunk, 'font' => 'F2', 'size' => 9.0, 'color' => '0.07 0.09 0.15', 'step' => 12.5];
        }
        foreach ($this->pdf->wrapTextByWidth('Prepared By: '.$preparedByDisplay, 'F1', 8.2, $innerMaxWidth) as $chunk) {
            $quoteInfoLines[] = ['text' => $chunk, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        }
        $quoteInfoLines[] = ['text' => 'Sent At: '.$sentLabel, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        $quoteInfoLines[] = ['text' => 'Valid Until: '.$validUntilLabel, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];

        $leftContentHeight = array_sum(array_column($customerLines, 'step'));
        $rightContentHeight = array_sum(array_column($quoteInfoLines, 'step'));
        $cardHeaderBand = 20.0;
        $cardHeight = $cardHeaderBand + 10.0 + max($leftContentHeight, $rightContentHeight) + 6.0;
        $cardBottomY = $y - $cardHeight;

        foreach ([[$leftCardX, 'QUOTED TO / CUSTOMER'], [$rightCardX, 'QUOTATION & VALIDITY']] as [$cardX, $cardTitle]) {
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
        foreach ($quoteInfoLines as $lineSpec) {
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
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 30.0, $headerBaseline, 'SKU / ITEM DESCRIPTION', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->pdf->textRight(314.0, $headerBaseline, 'QTY', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->pdf->textRight(388.0, $headerBaseline, 'UNIT PRICE', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->pdf->textRight(442.0, $headerBaseline, 'DISC', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->pdf->textRight(476.0, $headerBaseline, 'PPN', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X - 8.0, $headerBaseline, 'LINE TOTAL', 'F2', 7.5, '0.96 0.97 1.00');
            $y = $barBottom;
        };

        $drawTableHeader();

        $grossSubtotal = 0.0;
        $discountTotal = 0.0;
        foreach ($quotation->lines as $idx => $line) {
            $qty = (float) $line->qty;
            $unitPrice = (float) $line->unit_price;
            $discountAmount = (float) $line->discount_amount;
            $taxRate = (float) $line->tax_rate;
            $lineTotal = (float) $line->line_total;
            $grossSubtotal += $qty * $unitPrice;
            $discountTotal += $discountAmount;

            $productName = trim($line->product?->name ?? 'Product');
            $skuBadge = $line->product?->sku ? '['.$line->product->sku.']' : null;
            $wrappedName = $this->pdf->wrapTextByWidth($productName, 'F2', 8.5, 174.0);
            $totalItemLines = count($wrappedName) + ($skuBadge !== null ? 1 : 0);
            $rowHeight = max(24.0, ($totalItemLines * 11.0) + 10.0);

            if ($y - $rowHeight < 135.0) {
                $flushPage();
                $startPage();
                $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X, $y, $quotation->quotation_number.' (Continued)', 'F2', 9.5, '0.30 0.33 0.38');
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
            foreach ($wrappedName as $nameChunk) {
                $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 30.0, $itemCursorY, $nameChunk, 'F2', 8.5, '0.08 0.10 0.16');
                $itemCursorY -= 11.0;
            }
            if ($skuBadge !== null) {
                $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 30.0, $itemCursorY + 1.0, 'SKU: '.$skuBadge, 'F1', 7.5, '0.36 0.32 0.65');
            }

            $stream .= $this->pdf->textRight(314.0, $firstLineBaseline, $this->pdf->formatQty($qty).' '.$line->uom_name, 'F2', 8.5, '0.18 0.21 0.27');
            $stream .= $this->pdf->textRight(388.0, $firstLineBaseline, $this->pdf->formatIdr($unitPrice), 'F1', 8.2, '0.18 0.21 0.27');
            $stream .= $this->pdf->textRight(442.0, $firstLineBaseline, $discountAmount > 0 ? $this->pdf->formatIdr($discountAmount) : '-', 'F1', 8.0, '0.35 0.39 0.46');
            $stream .= $this->pdf->textRight(476.0, $firstLineBaseline, number_format($taxRate * 100, 0).'%', 'F1', 8.2, '0.35 0.39 0.46');
            $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X - 8.0, $firstLineBaseline, $this->pdf->formatIdr($lineTotal), 'F2', 8.5, '0.07 0.09 0.15');

            $stream .= $this->pdf->vline(A4PdfHelper::MARGIN_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $this->pdf->vline(A4PdfHelper::RIGHT_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $this->pdf->hline(A4PdfHelper::MARGIN_X, A4PdfHelper::RIGHT_X, $rowBottomY, '0.85 0.87 0.91');
            $y = $rowBottomY;
        }

        if ($y < 165.0) {
            $flushPage();
            $startPage();
        }

        $y -= 14.0;
        $totalAmount = (float) $quotation->total_amount;
        $netSubtotal = max(0.0, round($grossSubtotal - $discountTotal, 2));
        $taxAmount = max(0.0, round($totalAmount - $netSubtotal, 2));

        // 5. Notes Card (Left) & Financial Summary Card (Right)
        $noteText = ($quotation->notes && trim($quotation->notes) !== '')
            ? trim($quotation->notes)
            : 'Prices and availability are valid until '.$validUntilLabel.'. Please confirm approval to proceed with Sales Order processing.';
        $wrappedNotes = $this->pdf->wrapMultilineTextByWidth($noteText, 'F1', 8.2, $colWidth - 24.0);
        $summaryRowsCount = $discountTotal > 0 ? 3 : 2;
        $minTotalsHeight = 25.0 + 16.0 + ($summaryRowsCount * 16.0) + 6.0;
        $midBoxHeight = max($minTotalsHeight, 68.0, 24.0 + (count($wrappedNotes) * 11.2) + 10.0);
        $midBoxBottomY = $y - $midBoxHeight;

        $stream .= $this->pdf->fillAndStrokeRoundedRect(
            $leftCardX,
            $midBoxBottomY,
            $colWidth,
            $midBoxHeight,
            5.0,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->fillTopRoundedBand(
            $leftCardX,
            $y - 19.0,
            $colWidth,
            19.0,
            5.0,
            '0.945 0.950 0.968',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->fillRect($leftCardX + 10.0, $y - 13.0, 2.8, 7.5, '0.39 0.33 0.78');
        $stream .= $this->pdf->text($leftCardX + 17.0, $y - 12.2, 'NOTES & QUOTATION TERMS', 'F2', 7.5, '0.22 0.25 0.34');

        $notesCursorY = $y - 31.0;
        foreach ($wrappedNotes as $noteLine) {
            $stream .= $this->pdf->text($leftCardX + 11.0, $notesCursorY, $noteLine, 'F1', 8.2, '0.22 0.25 0.32');
            $notesCursorY -= 11.2;
        }

        $grandBandHeight = 25.0;
        $stream .= $this->pdf->fillAndStrokeRoundedRect(
            $rightCardX,
            $midBoxBottomY,
            $colWidth,
            $midBoxHeight,
            5.0,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->fillBottomRoundedBand(
            $rightCardX,
            $midBoxBottomY,
            $colWidth,
            $grandBandHeight,
            5.0,
            '0.935 0.932 0.985',
            '0.80 0.78 0.92',
        );

        $totalsRightX = A4PdfHelper::RIGHT_X - 11.0;
        $totalsRowY = $y - 15.5;
        $stream .= $this->pdf->text($rightCardX + 11.0, $totalsRowY, 'Subtotal', 'F1', 8.8, '0.32 0.36 0.43');
        $stream .= $this->pdf->textRight($totalsRightX, $totalsRowY, $this->pdf->formatIdr($grossSubtotal), 'F2', 8.8, '0.12 0.15 0.20');
        $totalsRowY -= 16.0;

        if ($discountTotal > 0) {
            $stream .= $this->pdf->text($rightCardX + 11.0, $totalsRowY, 'Discount', 'F1', 8.8, '0.32 0.36 0.43');
            $stream .= $this->pdf->textRight($totalsRightX, $totalsRowY, '-'.$this->pdf->formatIdr($discountTotal), 'F2', 8.8, '0.60 0.12 0.12');
            $totalsRowY -= 16.0;
        }

        $stream .= $this->pdf->text($rightCardX + 11.0, $totalsRowY, 'PPN / Tax', 'F1', 8.8, '0.32 0.36 0.43');
        $stream .= $this->pdf->textRight($totalsRightX, $totalsRowY, $this->pdf->formatIdr($taxAmount), 'F2', 8.8, '0.12 0.15 0.20');

        $grandBaseline = $midBoxBottomY + 8.5;
        $stream .= $this->pdf->text($rightCardX + 11.0, $grandBaseline, 'QUOTED TOTAL', 'F2', 9.5, '0.16 0.13 0.36');
        $stream .= $this->pdf->textRight($totalsRightX, $grandBaseline, $this->pdf->formatIdr($totalAmount), 'F2', 10.5, '0.16 0.13 0.36');

        // 6. Framed Signature Cards (Prepared By & Customer Acceptance)
        $creatorImage = $this->pdf->encodeImageAsJpeg($quotation->creator?->signature_data_url);
        $sigCardHeight = 96.0;
        $sigTopY = $midBoxBottomY - 14.0;
        if ($sigTopY - $sigCardHeight < 52.0) {
            $flushPage();
            $startPage();
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X, $y, $quotation->quotation_number.' (Authorization & Confirmation)', 'F2', 9.5, '0.30 0.33 0.38');
            $sigTopY = $y - 16.0;
        }

        $sigBottomY = $sigTopY - $sigCardHeight;
        $sigLineY = $sigBottomY + 30.0;

        // Left Signature Card (Prepared By)
        $stream .= $this->pdf->fillAndStrokeRoundedRect($leftCardX, $sigBottomY, $colWidth, $sigCardHeight, 5.0, '1.00 1.00 1.00', '0.85 0.87 0.91');
        $stream .= $this->pdf->fillTopRoundedBand($leftCardX, $sigTopY - 19.0, $colWidth, 19.0, 5.0, '0.945 0.950 0.968', '0.85 0.87 0.91');
        $stream .= $this->pdf->textCenter($leftCardX + ($colWidth / 2.0), $sigTopY - 12.2, 'PREPARED BY', 'F2', 7.2, '0.28 0.32 0.42');
        if ($creatorImage !== null) {
            $pageImages['ImCreator'] = $creatorImage;
            $stream .= $this->pdf->drawImageCentered($creatorImage, 'ImCreator', $leftCardX + 24.0, $sigLineY + 2.5, $colWidth - 48.0, 40.0);
        }
        $stream .= $this->pdf->hline($leftCardX + 24.0, $leftCardX + $colWidth - 24.0, $sigLineY, '0.78 0.81 0.86');
        $stream .= $this->pdf->textCenter($leftCardX + ($colWidth / 2.0), $sigLineY - 12.0, $preparedByDisplay, 'F2', 8.8, '0.08 0.10 0.16');
        $stream .= $this->pdf->textCenter($leftCardX + ($colWidth / 2.0), $sigLineY - 22.5, 'Sales Quotation Representative', 'F1', 7.2, '0.45 0.49 0.56');

        // Right Signature Card (Customer Confirmation)
        $stream .= $this->pdf->fillAndStrokeRoundedRect($rightCardX, $sigBottomY, $colWidth, $sigCardHeight, 5.0, '1.00 1.00 1.00', '0.85 0.87 0.91');
        $stream .= $this->pdf->fillTopRoundedBand($rightCardX, $sigTopY - 19.0, $colWidth, 19.0, 5.0, '0.945 0.950 0.968', '0.85 0.87 0.91');
        $stream .= $this->pdf->textCenter($rightCardX + ($colWidth / 2.0), $sigTopY - 12.2, 'CUSTOMER ACCEPTANCE', 'F2', 7.2, '0.28 0.32 0.42');
        $stream .= $this->pdf->hline($rightCardX + 24.0, $rightCardX + $colWidth - 24.0, $sigLineY, '0.78 0.81 0.86');
        $stream .= $this->pdf->textCenter($rightCardX + ($colWidth / 2.0), $sigLineY - 12.0, $customer?->name ?? 'Customer', 'F2', 8.8, '0.08 0.10 0.16');
        $stream .= $this->pdf->textCenter($rightCardX + ($colWidth / 2.0), $sigLineY - 22.5, 'Authorized Signature & Date', 'F1', 7.2, '0.45 0.49 0.56');

        $flushPage();

        // Stamp page footers
        $totalPages = count($pages);
        $footerLeft = $brand['brand_name'].' | Official Sales Quotation '.$quotation->quotation_number;
        foreach ($pages as $pageIdx => &$pageData) {
            $pageData['stream'] .= $this->pdf->drawPageFooter($footerLeft, $pageIdx + 1, $totalPages);
        }
        unset($pageData);

        return $this->pdf->compilePdf($pages);
    }

    private function drawStatusBadge(float $rightX, float $bottomY, string $status): string
    {
        [$fillRgb, $borderRgb, $textRgb] = match ($status) {
            'ACCEPTED' => ['0.91 0.97 0.93', '0.62 0.86 0.71', '0.07 0.42 0.23'],
            'SENT' => ['0.93 0.94 0.99', '0.73 0.76 0.93', '0.24 0.23 0.56'],
            'EXPIRED' => ['0.99 0.95 0.87', '0.94 0.79 0.48', '0.56 0.31 0.04'],
            'REJECTED' => ['0.99 0.92 0.92', '0.93 0.70 0.70', '0.60 0.12 0.12'],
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
            'REJECTED' => 'REJECTED',
            'EXPIRED' => 'EXPIRED',
            default => null,
        };
    }
}
