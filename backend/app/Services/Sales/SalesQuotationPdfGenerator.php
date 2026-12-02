<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates a self-contained A4 PDF Commercial Sales Quotation document with embedded
 * Urbanist and JetBrains Mono TrueType fonts.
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
        $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X, $metaY, 'SALES QUOTATION', A4PdfHelper::FONT_SANS_BOLD, 16.5, '0.16 0.13 0.36');
        $metaY -= 16.5;
        $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X, $metaY, $quotation->quotation_number, A4PdfHelper::FONT_MONO_BOLD, 10.5, '0.07 0.09 0.15');
        $metaY -= 22.0;

        $stream .= $this->drawStatusBadge(A4PdfHelper::RIGHT_X, $metaY, $quotation->status);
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

        $createdLabel = $quotation->created_at?->timezone('Asia/Jakarta')->format('d M Y, H:i').' WIB' ?? '-';
        $validUntilLabel = $quotation->valid_until ? $quotation->valid_until->format('d M Y') : '-';
        $termsDays = $quotation->customer?->payment_terms_days ?? 30;
        $metaCells = [
            ['label' => 'QUOTATION NO', 'value' => $quotation->quotation_number, 'mono' => true],
            ['label' => 'ISSUE DATE', 'value' => $createdLabel, 'mono' => false],
            ['label' => 'VALID UNTIL', 'value' => $validUntilLabel, 'mono' => false],
            ['label' => 'PAYMENT TERMS', 'value' => 'Net '.$termsDays.' Days', 'mono' => false],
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
                $cell['mono'] ? 8.2 : 8.6,
                '0.10 0.12 0.18',
            );
        }

        $y = $stripBottomY - 14.0;

        // 3. Side-by-Side Bento Cards: QUOTED TO / CUSTOMER & QUOTATION DETAILS
        $colGap = 13.28;
        $colWidth = ($stripWidth - $colGap) / 2.0;
        $leftCardX = A4PdfHelper::MARGIN_X;
        $rightCardX = A4PdfHelper::MARGIN_X + $colWidth + $colGap;
        $innerMaxWidth = $colWidth - 24.0;

        $customer = $quotation->customer;
        $customerName = trim(($customer?->name ?? 'Customer').($customer?->code ? ' ['.$customer->code.']' : ''));

        $customerLines = [];
        foreach ($this->pdf->wrapTextByWidth($customerName, A4PdfHelper::FONT_SANS_BOLD, 9.8, $innerMaxWidth) as $chunk) {
            $customerLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS_BOLD, 'size' => 9.8, 'color' => '0.07 0.09 0.15', 'step' => 14.5];
        }
        $customerAddress = ($customer?->address && trim($customer->address) !== '') ? trim($customer->address) : '-';
        foreach ($this->pdf->wrapTextByWidth($customerAddress, A4PdfHelper::FONT_SANS, 8.6, $innerMaxWidth) as $chunk) {
            $customerLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        }
        foreach ($this->pdf->wrapTextByWidth('Email: '.($customer?->contact_email ?: '-'), A4PdfHelper::FONT_SANS, 8.6, $innerMaxWidth) as $chunk) {
            $customerLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        }
        $customerLines[] = ['text' => 'Phone / WA: '.($customer?->phone_number ?: '-'), 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        $customerLines[] = ['text' => 'NPWP: '.($customer?->tax_id_npwp ?: '-'), 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.28 0.32 0.38', 'step' => 13.0];

        $preparedByDisplay = PermissionCatalog::formatUserDisplayWithRole($quotation->creator, 'Sales Staff');
        $sentLabel = $quotation->sent_at
            ? $quotation->sent_at->timezone('Asia/Jakarta')->format('d M Y, H:i').' WIB'
            : 'Not sent yet';

        $quoteInfoLines = [];
        foreach ($this->pdf->wrapTextByWidth('Issued From: '.$branchLabel, A4PdfHelper::FONT_SANS_BOLD, 9.2, $innerMaxWidth) as $chunk) {
            $quoteInfoLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS_BOLD, 'size' => 9.2, 'color' => '0.07 0.09 0.15', 'step' => 14.5];
        }
        foreach ($this->pdf->wrapTextByWidth('Prepared By: '.$preparedByDisplay, A4PdfHelper::FONT_SANS, 8.6, $innerMaxWidth) as $chunk) {
            $quoteInfoLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        }
        $quoteInfoLines[] = ['text' => 'Sent At: '.$sentLabel, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        $quoteInfoLines[] = ['text' => 'Valid Until: '.$validUntilLabel, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];

        $leftContentHeight = array_sum(array_column($customerLines, 'step'));
        $rightContentHeight = array_sum(array_column($quoteInfoLines, 'step'));
        $cardHeaderBand = 22.0;
        $cardHeight = $cardHeaderBand + 14.0 + max($leftContentHeight, $rightContentHeight) + 6.0;
        $cardBottomY = $y - $cardHeight;

        foreach ([[$leftCardX, 'QUOTED TO / CUSTOMER'], [$rightCardX, 'QUOTATION & VALIDITY']] as [$cardX, $cardTitle]) {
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
        foreach ($quoteInfoLines as $lineSpec) {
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
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 34.0, $headerBaseline, 'SKU / ITEM DESCRIPTION', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $this->pdf->textRight(312.0, $headerBaseline, 'QTY', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $this->pdf->textRight(386.0, $headerBaseline, 'UNIT PRICE', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $this->pdf->textRight(440.0, $headerBaseline, 'DISC', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $this->pdf->textRight(474.0, $headerBaseline, 'PPN', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X - 10.0, $headerBaseline, 'LINE TOTAL', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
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
            $wrappedName = $this->pdf->wrapTextByWidth($productName, A4PdfHelper::FONT_SANS_BOLD, 8.8, 172.0);
            $totalItemLines = count($wrappedName) + ($skuBadge !== null ? 1 : 0);
            $rowHeight = max(29.0, ($totalItemLines * 12.5) + 14.0);

            if ($y - $rowHeight < 135.0) {
                $flushPage();
                $startPage();
                $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X, $y, $quotation->quotation_number.' (Continued)', A4PdfHelper::FONT_SANS_BOLD, 9.5, '0.30 0.33 0.38');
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
            foreach ($wrappedName as $nameChunk) {
                $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 34.0, $itemCursorY, $nameChunk, A4PdfHelper::FONT_SANS_BOLD, 8.8, '0.08 0.10 0.16');
                $itemCursorY -= 12.5;
            }
            if ($skuBadge !== null) {
                $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 34.0, $itemCursorY + 0.5, 'SKU: '.$skuBadge, A4PdfHelper::FONT_MONO, 7.2, '0.36 0.32 0.65');
            }

            $stream .= $this->pdf->textRight(312.0, $firstLineBaseline, $this->pdf->formatQty($qty).' '.$line->uom_name, A4PdfHelper::FONT_MONO_BOLD, 7.8, '0.18 0.21 0.27');
            $stream .= $this->pdf->textRight(386.0, $firstLineBaseline, $this->pdf->formatIdr($unitPrice), A4PdfHelper::FONT_MONO, 7.8, '0.18 0.21 0.27');
            $stream .= $this->pdf->textRight(440.0, $firstLineBaseline, $discountAmount > 0 ? $this->pdf->formatIdr($discountAmount) : '-', A4PdfHelper::FONT_MONO, 7.6, '0.35 0.39 0.46');
            $stream .= $this->pdf->textRight(474.0, $firstLineBaseline, number_format($taxRate * 100, 0).'%', A4PdfHelper::FONT_MONO, 7.8, '0.35 0.39 0.46');
            $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X - 10.0, $firstLineBaseline, $this->pdf->formatIdr($lineTotal), A4PdfHelper::FONT_MONO_BOLD, 8.0, '0.07 0.09 0.15');

            $stream .= $this->pdf->vline(A4PdfHelper::MARGIN_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $this->pdf->vline(A4PdfHelper::RIGHT_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $this->pdf->hline(A4PdfHelper::MARGIN_X, A4PdfHelper::RIGHT_X, $rowBottomY, '0.85 0.87 0.91');
            $y = $rowBottomY;
        }

        if ($y < 175.0) {
            $flushPage();
            $startPage();
        }

        $y -= 15.0;
        $totalAmount = (float) $quotation->total_amount;
        $netSubtotal = max(0.0, round($grossSubtotal - $discountTotal, 2));
        $taxAmount = max(0.0, round($totalAmount - $netSubtotal, 2));

        // 5. Notes Card (Left) & Financial Summary Card (Right)
        $noteText = ($quotation->notes && trim($quotation->notes) !== '')
            ? trim($quotation->notes)
            : 'Prices and availability are valid until '.$validUntilLabel.'. Please confirm approval to proceed with Sales Order processing.';
        $wrappedNotes = $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $colWidth - 24.0);
        $summaryRowsCount = $discountTotal > 0 ? 3 : 2;
        $minTotalsHeight = 29.0 + 18.0 + ($summaryRowsCount * 17.5) + 6.0;
        $midBoxHeight = max($minTotalsHeight, 78.0, 32.0 + (count($wrappedNotes) * 12.8) + 12.0);
        $midBoxBottomY = $y - $midBoxHeight;

        $stream .= $this->pdf->fillAndStrokeRoundedRect(
            $leftCardX,
            $midBoxBottomY,
            $colWidth,
            $midBoxHeight,
            5.5,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->fillTopRoundedBand(
            $leftCardX,
            $y - 22.0,
            $colWidth,
            22.0,
            5.5,
            '0.945 0.950 0.968',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->fillRect($leftCardX + 11.0, $y - 14.8, 2.8, 8.0, '0.39 0.33 0.78');
        $stream .= $this->pdf->text($leftCardX + 18.5, $y - 13.8, 'NOTES & QUOTATION TERMS', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.22 0.25 0.34', 0.45);

        $notesCursorY = $y - 36.0;
        foreach ($wrappedNotes as $noteLine) {
            $stream .= $this->pdf->text($leftCardX + 12.0, $notesCursorY, $noteLine, A4PdfHelper::FONT_SANS, 8.5, '0.22 0.25 0.32');
            $notesCursorY -= 12.8;
        }

        $grandBandHeight = 29.0;
        $stream .= $this->pdf->fillAndStrokeRoundedRect(
            $rightCardX,
            $midBoxBottomY,
            $colWidth,
            $midBoxHeight,
            5.5,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->fillBottomRoundedBand(
            $rightCardX,
            $midBoxBottomY,
            $colWidth,
            $grandBandHeight,
            5.5,
            '0.935 0.932 0.985',
            '0.80 0.78 0.92',
        );

        $totalsRightX = A4PdfHelper::RIGHT_X - 12.0;
        $totalsRowY = $y - 17.5;
        $stream .= $this->pdf->text($rightCardX + 12.0, $totalsRowY, 'Subtotal', A4PdfHelper::FONT_SANS, 9.0, '0.32 0.36 0.43');
        $stream .= $this->pdf->textRight($totalsRightX, $totalsRowY, $this->pdf->formatIdr($grossSubtotal), A4PdfHelper::FONT_MONO_BOLD, 8.4, '0.12 0.15 0.20');
        $totalsRowY -= 17.5;

        if ($discountTotal > 0) {
            $stream .= $this->pdf->text($rightCardX + 12.0, $totalsRowY, 'Discount', A4PdfHelper::FONT_SANS, 9.0, '0.32 0.36 0.43');
            $stream .= $this->pdf->textRight($totalsRightX, $totalsRowY, '-'.$this->pdf->formatIdr($discountTotal), A4PdfHelper::FONT_MONO_BOLD, 8.4, '0.60 0.12 0.12');
            $totalsRowY -= 17.5;
        }

        $stream .= $this->pdf->text($rightCardX + 12.0, $totalsRowY, 'PPN / Tax', A4PdfHelper::FONT_SANS, 9.0, '0.32 0.36 0.43');
        $stream .= $this->pdf->textRight($totalsRightX, $totalsRowY, $this->pdf->formatIdr($taxAmount), A4PdfHelper::FONT_MONO_BOLD, 8.4, '0.12 0.15 0.20');

        $grandBaseline = $midBoxBottomY + 10.5;
        $stream .= $this->pdf->text($rightCardX + 12.0, $grandBaseline, 'QUOTED TOTAL', A4PdfHelper::FONT_SANS_BOLD, 9.8, '0.16 0.13 0.36');
        $stream .= $this->pdf->textRight($totalsRightX, $grandBaseline, $this->pdf->formatIdr($totalAmount), A4PdfHelper::FONT_MONO_BOLD, 10.2, '0.16 0.13 0.36');

        // 6. Framed Signature Cards (Prepared By & Customer Acceptance)
        $creatorImage = $this->pdf->encodeImageAsJpeg($quotation->creator?->signature_data_url);
        $sigCardHeight = 104.0;
        $sigTopY = $midBoxBottomY - 15.0;
        if ($sigTopY - $sigCardHeight < 52.0) {
            $flushPage();
            $startPage();
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X, $y, $quotation->quotation_number.' (Authorization & Confirmation)', A4PdfHelper::FONT_SANS_BOLD, 9.5, '0.30 0.33 0.38');
            $sigTopY = $y - 16.0;
        }

        $sigBottomY = $sigTopY - $sigCardHeight;
        $sigLineY = $sigBottomY + 33.0;

        // Left Signature Card (Prepared By)
        $stream .= $this->pdf->fillAndStrokeRoundedRect($leftCardX, $sigBottomY, $colWidth, $sigCardHeight, 5.5, '1.00 1.00 1.00', '0.85 0.87 0.91');
        $stream .= $this->pdf->fillTopRoundedBand($leftCardX, $sigTopY - 22.0, $colWidth, 22.0, 5.5, '0.945 0.950 0.968', '0.85 0.87 0.91');
        $stream .= $this->pdf->textCenter($leftCardX + ($colWidth / 2.0), $sigTopY - 13.8, 'PREPARED BY', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.28 0.32 0.42', 0.45);
        if ($creatorImage !== null) {
            $pageImages['ImCreator'] = $creatorImage;
            $stream .= $this->pdf->drawImageCentered($creatorImage, 'ImCreator', $leftCardX + 24.0, $sigLineY + 3.0, $colWidth - 48.0, 42.0);
        }
        $stream .= $this->pdf->hline($leftCardX + 28.0, $leftCardX + $colWidth - 28.0, $sigLineY, '0.78 0.81 0.86');
        $stream .= $this->pdf->textCenter($leftCardX + ($colWidth / 2.0), $sigLineY - 13.5, $preparedByDisplay, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.08 0.10 0.16');
        $stream .= $this->pdf->textCenter($leftCardX + ($colWidth / 2.0), $sigLineY - 24.5, 'Sales Quotation Representative', A4PdfHelper::FONT_MONO, 6.8, '0.45 0.49 0.56');

        // Right Signature Card (Customer Confirmation)
        $stream .= $this->pdf->fillAndStrokeRoundedRect($rightCardX, $sigBottomY, $colWidth, $sigCardHeight, 5.5, '1.00 1.00 1.00', '0.85 0.87 0.91');
        $stream .= $this->pdf->fillTopRoundedBand($rightCardX, $sigTopY - 22.0, $colWidth, 22.0, 5.5, '0.945 0.950 0.968', '0.85 0.87 0.91');
        $stream .= $this->pdf->textCenter($rightCardX + ($colWidth / 2.0), $sigTopY - 13.8, 'CUSTOMER ACCEPTANCE', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.28 0.32 0.42', 0.45);
        $stream .= $this->pdf->hline($rightCardX + 28.0, $rightCardX + $colWidth - 28.0, $sigLineY, '0.78 0.81 0.86');
        $stream .= $this->pdf->textCenter($rightCardX + ($colWidth / 2.0), $sigLineY - 13.5, $customer?->name ?? 'Customer', A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.08 0.10 0.16');
        $stream .= $this->pdf->textCenter($rightCardX + ($colWidth / 2.0), $sigLineY - 24.5, 'Authorized Signature & Date', A4PdfHelper::FONT_MONO, 6.8, '0.45 0.49 0.56');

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
            'REJECTED' => 'REJECTED',
            'EXPIRED' => 'EXPIRED',
            default => null,
        };
    }
}
