<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\PurchaseOrder;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates a self-contained A4 PDF Purchase Order document with embedded
 * Urbanist and JetBrains Mono TrueType fonts.
 */
final class PurchaseOrderPdfGenerator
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
     * Generates raw %PDF-1.4 bytes for the given PurchaseOrder.
     */
    public function generate(Tenant $tenant, PurchaseOrder $po): string
    {
        if ($po->exists) {
            $po->loadMissing([
                'branch.businessUnit',
                'supplier',
                'creator.roles:id,code,name,base_built_in_code',
                'approver.roles:id,code,name,base_built_in_code',
                'lines.product',
            ]);
        } else {
            $po->loadMissing(['branch.businessUnit', 'supplier', 'creator', 'approver', 'lines.product']);
        }

        $brand = $this->brandResolver->resolve($tenant, $po->branch?->businessUnit, $po->branch);

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 782.0;

        $branchLabel = trim(($brand['branch_name'] ?? 'Main Branch').(! empty($brand['branch_code']) ? ' ('.$brand['branch_code'].')' : ''));

        $startPage = function () use (&$stream, &$pageImages, &$y, $po): void {
            $stream = '';
            $pageImages = [];
            $stream .= $this->pdf->fillRect(0.0, A4PdfHelper::PAGE_HEIGHT - 8.0, A4PdfHelper::PAGE_WIDTH, 8.0, '0.16 0.13 0.36');
            $stream .= $this->pdf->fillRect(0.0, A4PdfHelper::PAGE_HEIGHT - 10.5, A4PdfHelper::PAGE_WIDTH, 2.5, '0.39 0.33 0.78');
            $y = 788.0;
            $watermark = $this->resolveWatermarkText($po->status);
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

        // 1. Executive Header: Brand Logo / Monogram + Company Info (Left) & Document Title + Status Pill (Right)
        $header = $this->pdf->drawBrandHeader($brand, 'COMMERCIAL PROCUREMENT', $y, $pageImages);
        $stream .= $header['stream'];

        $metaY = $y;
        $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X, $metaY, 'PURCHASE ORDER', A4PdfHelper::FONT_SANS_BOLD, 16.5, '0.16 0.13 0.36');
        $metaY -= 16.5;
        $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X, $metaY, $po->po_number, A4PdfHelper::FONT_MONO_BOLD, 10.5, '0.07 0.09 0.15');
        $metaY -= 22.0;

        $stream .= $this->drawStatusBadge(A4PdfHelper::RIGHT_X, $metaY, $po->status);
        $metaY -= 8.0;

        $y = min($header['bottom_y'], $metaY) - 12.0;

        // 2. 4-Column Quick Metadata Strip (Rounded)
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

        $createdLabel = $po->created_at?->timezone('Asia/Jakarta')->format('d M Y, H:i').' WIB' ?? '-';
        $deliveryLabel = $po->expected_delivery_date
            ? $po->expected_delivery_date->format('d M Y')
            : 'As Scheduled';
        $termsDays = $po->supplier?->payment_terms_days ?? 30;
        $metaCells = [
            ['label' => 'PO NUMBER', 'value' => $po->po_number, 'mono' => true],
            ['label' => 'ISSUE DATE', 'value' => $createdLabel, 'mono' => false],
            ['label' => 'TARGET DELIVERY', 'value' => $deliveryLabel, 'mono' => false],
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

        // 3. Side-by-Side Bento Cards: VENDOR / SUPPLIER (Left) & TERMS & AUTHORIZATION (Right)
        $colGap = 13.28;
        $colWidth = ($stripWidth - $colGap) / 2.0;
        $leftCardX = A4PdfHelper::MARGIN_X;
        $rightCardX = A4PdfHelper::MARGIN_X + $colWidth + $colGap;
        $innerMaxWidth = $colWidth - 24.0;

        $supplier = $po->supplier;
        $supplierName = trim(($supplier?->name ?? 'Supplier').($supplier?->code ? ' ['.$supplier->code.']' : ''));

        $supplierLines = [];
        foreach ($this->pdf->wrapTextByWidth($supplierName, A4PdfHelper::FONT_SANS_BOLD, 9.8, $innerMaxWidth) as $chunk) {
            $supplierLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS_BOLD, 'size' => 9.8, 'color' => '0.07 0.09 0.15', 'step' => 14.5];
        }
        $supplierEmail = $supplier?->contact_email ?: '-';
        foreach ($this->pdf->wrapTextByWidth('Email: '.$supplierEmail, A4PdfHelper::FONT_SANS, 8.6, $innerMaxWidth) as $chunk) {
            $supplierLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        }
        $supplierPhone = $supplier?->phone_number ?: '-';
        $supplierLines[] = ['text' => 'Phone / WA: '.$supplierPhone, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        $supplierNpwp = $supplier?->tax_id_npwp ?: '-';
        $supplierLines[] = ['text' => 'NPWP: '.$supplierNpwp, 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.28 0.32 0.38', 'step' => 13.0];

        $preparedByDisplay = PermissionCatalog::formatUserDisplayWithRole($po->creator, 'Staff');
        $approverFallback = ($po->status === 'DRAFT' || $po->status === 'PENDING_APPROVAL') ? 'Pending Approval' : '-';
        $approverLabel = PermissionCatalog::formatUserDisplayWithRole($po->approver, $approverFallback);
        $authLines = [];
        foreach ($this->pdf->wrapTextByWidth('Ship To: '.$branchLabel, A4PdfHelper::FONT_SANS_BOLD, 9.2, $innerMaxWidth) as $chunk) {
            $authLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS_BOLD, 'size' => 9.2, 'color' => '0.07 0.09 0.15', 'step' => 14.5];
        }
        $authLines[] = ['text' => 'Payment Terms: Net '.$termsDays.' days', 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        foreach ($this->pdf->wrapTextByWidth('Prepared By: '.$preparedByDisplay, A4PdfHelper::FONT_SANS, 8.6, $innerMaxWidth) as $chunk) {
            $authLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        }
        foreach ($this->pdf->wrapTextByWidth('Approved By: '.$approverLabel, A4PdfHelper::FONT_SANS, 8.6, $innerMaxWidth) as $chunk) {
            $authLines[] = ['text' => $chunk, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        }

        $leftContentHeight = array_sum(array_column($supplierLines, 'step'));
        $rightContentHeight = array_sum(array_column($authLines, 'step'));
        $cardHeaderBand = 22.0;
        $cardHeight = $cardHeaderBand + 14.0 + max($leftContentHeight, $rightContentHeight) + 6.0;
        $cardBottomY = $y - $cardHeight;

        foreach ([[$leftCardX, 'VENDOR / SUPPLIER'], [$rightCardX, 'TERMS & AUTHORIZATION']] as [$cardX, $cardTitle]) {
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
        foreach ($supplierLines as $lineSpec) {
            $stream .= $this->pdf->text($leftCardX + 12.0, $cursorLeftY, $lineSpec['text'], $lineSpec['font'], $lineSpec['size'], $lineSpec['color']);
            $cursorLeftY -= $lineSpec['step'];
        }

        $cursorRightY = $y - $cardHeaderBand - 15.0;
        foreach ($authLines as $lineSpec) {
            $stream .= $this->pdf->text($rightCardX + 12.0, $cursorRightY, $lineSpec['text'], $lineSpec['font'], $lineSpec['size'], $lineSpec['color']);
            $cursorRightY -= $lineSpec['step'];
        }

        $y = $cardBottomY - 15.0;

        // 4. Line Items Table with Deep Slate-Indigo Header & Zebra Striping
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
            $stream .= $this->pdf->textRight(338.0, $headerBaseline, 'QTY', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $this->pdf->textRight(422.0, $headerBaseline, 'UNIT PRICE', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $this->pdf->textRight(464.0, $headerBaseline, 'PPN', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X - 10.0, $headerBaseline, 'LINE TOTAL', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.96 0.97 1.00', 0.4);
            $y = $barBottom;
        };

        $drawTableHeader();

        $subtotal = 0.0;
        foreach ($po->lines as $idx => $line) {
            $qty = (float) $line->ordered_qty;
            $unitPrice = (float) $line->unit_price;
            $taxRate = (float) $line->tax_rate;
            $lineTotal = (float) $line->line_total;
            $subtotal += $qty * $unitPrice;

            $productName = trim($line->product?->name ?? 'Product');
            $skuBadge = $line->product?->sku ? '['.$line->product->sku.']' : null;
            $wrappedName = $this->pdf->wrapTextByWidth($productName, A4PdfHelper::FONT_SANS_BOLD, 8.8, 198.0);
            $totalItemLines = count($wrappedName) + ($skuBadge !== null ? 1 : 0);
            $rowHeight = max(29.0, ($totalItemLines * 12.5) + 14.0);

            if ($y - $rowHeight < 135.0) {
                $flushPage();
                $startPage();
                $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X, $y, $po->po_number.' (Continued)', A4PdfHelper::FONT_SANS_BOLD, 9.5, '0.30 0.33 0.38');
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

            $stream .= $this->pdf->textRight(338.0, $firstLineBaseline, $this->pdf->formatQty($qty).' '.$line->uom_name, A4PdfHelper::FONT_MONO_BOLD, 8.0, '0.18 0.21 0.27');
            $stream .= $this->pdf->textRight(422.0, $firstLineBaseline, $this->pdf->formatIdr($unitPrice), A4PdfHelper::FONT_MONO, 8.0, '0.18 0.21 0.27');
            $stream .= $this->pdf->textRight(464.0, $firstLineBaseline, number_format($taxRate * 100, 0).'%', A4PdfHelper::FONT_MONO, 8.0, '0.35 0.39 0.46');
            $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X - 10.0, $firstLineBaseline, $this->pdf->formatIdr($lineTotal), A4PdfHelper::FONT_MONO_BOLD, 8.2, '0.07 0.09 0.15');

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
        $totalAmount = (float) $po->total_amount;
        $taxAmount = max(0.0, round($totalAmount - $subtotal, 2));

        // 5. Notes Callout Box (Left) & Financial Summary Card (Right) aligned to exact 2-column grid & equal height
        $noteText = ($po->notes && trim($po->notes) !== '')
            ? trim($po->notes)
            : 'No additional notes. Please attach original invoice and delivery order upon goods receipt.';
        $wrappedNotes = $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $colWidth - 24.0);
        $midBoxHeight = max(78.0, 32.0 + (count($wrappedNotes) * 12.8) + 12.0);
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
        $stream .= $this->pdf->text($leftCardX + 18.5, $y - 13.8, 'NOTES & DELIVERY INSTRUCTIONS', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.22 0.25 0.34', 0.45);

        $notesCursorY = $y - 36.0;
        foreach ($wrappedNotes as $noteLine) {
            $stream .= $this->pdf->text($leftCardX + 12.0, $notesCursorY, $noteLine, A4PdfHelper::FONT_SANS, 8.5, '0.22 0.25 0.32');
            $notesCursorY -= 12.8;
        }

        // Financial Summary Card on the Right (exact same width & height as Notes card)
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
        $stream .= $this->pdf->text($rightCardX + 12.0, $y - 17.5, 'Subtotal', A4PdfHelper::FONT_SANS, 9.0, '0.32 0.36 0.43');
        $stream .= $this->pdf->textRight($totalsRightX, $y - 17.5, $this->pdf->formatIdr($subtotal), A4PdfHelper::FONT_MONO_BOLD, 8.4, '0.12 0.15 0.20');

        $stream .= $this->pdf->text($rightCardX + 12.0, $y - 35.0, 'PPN / Tax', A4PdfHelper::FONT_SANS, 9.0, '0.32 0.36 0.43');
        $stream .= $this->pdf->textRight($totalsRightX, $y - 35.0, $this->pdf->formatIdr($taxAmount), A4PdfHelper::FONT_MONO_BOLD, 8.4, '0.12 0.15 0.20');

        $grandBaseline = $midBoxBottomY + 10.5;
        $stream .= $this->pdf->text($rightCardX + 12.0, $grandBaseline, 'GRAND TOTAL', A4PdfHelper::FONT_SANS_BOLD, 9.8, '0.16 0.13 0.36');
        $stream .= $this->pdf->textRight($totalsRightX, $grandBaseline, $this->pdf->formatIdr($totalAmount), A4PdfHelper::FONT_MONO_BOLD, 10.2, '0.16 0.13 0.36');

        // 6. Framed Signature & Authorization Cards (Pure white body so JPEG signatures blend seamlessly)
        $creatorSigDataUrl = $po->creator_signature ?: ($po->status === 'DRAFT' ? $po->creator?->signature_data_url : null);
        $approverSigDataUrl = $po->approver_signature ?: (! in_array($po->status, ['DRAFT', 'PENDING_APPROVAL', 'CANCELLED'], true) ? $po->approver?->signature_data_url : null);
        $creatorImage = $this->pdf->encodeImageAsJpeg($creatorSigDataUrl);
        $approverImage = $this->pdf->encodeImageAsJpeg($approverSigDataUrl);

        $sigCardHeight = 108.0;
        $sigTopY = $midBoxBottomY - 15.0;
        if ($sigTopY - $sigCardHeight < 52.0) {
            $flushPage();
            $startPage();
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X, $y, $po->po_number.' (Authorization & Signatures)', A4PdfHelper::FONT_SANS_BOLD, 9.5, '0.30 0.33 0.38');
            $sigTopY = $y - 16.0;
        }

        $sigBottomY = $sigTopY - $sigCardHeight;
        $sigLineY = $sigBottomY + 34.0;

        // Left Signature Card (Prepared By)
        $stream .= $this->pdf->fillAndStrokeRoundedRect(
            $leftCardX,
            $sigBottomY,
            $colWidth,
            $sigCardHeight,
            5.5,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->fillTopRoundedBand(
            $leftCardX,
            $sigTopY - 22.0,
            $colWidth,
            22.0,
            5.5,
            '0.945 0.950 0.968',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->textCenter($leftCardX + ($colWidth / 2.0), $sigTopY - 13.8, 'PREPARED BY', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.28 0.32 0.42', 0.45);
        if ($creatorImage !== null) {
            $pageImages['ImCreator'] = $creatorImage;
            $stream .= $this->pdf->drawImageCentered($creatorImage, 'ImCreator', $leftCardX + 24.0, $sigLineY + 3.0, $colWidth - 48.0, 44.0);
        }
        $stream .= $this->pdf->hline($leftCardX + 28.0, $leftCardX + $colWidth - 28.0, $sigLineY, '0.78 0.81 0.86');
        $creatorName = PermissionCatalog::formatUserDisplayWithRole($po->creator, 'Purchasing Staff');
        $stream .= $this->pdf->textCenter($leftCardX + ($colWidth / 2.0), $sigLineY - 13.5, $creatorName, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.08 0.10 0.16');
        $creatorMeta = $po->creator_signed_at
            ? 'Digitally Signed | '.$po->creator_signed_at->timezone('Asia/Jakarta')->format('d M Y, H:i').' WIB'
            : 'Purchasing Authorization';
        $stream .= $this->pdf->textCenter($leftCardX + ($colWidth / 2.0), $sigLineY - 24.5, $creatorMeta, A4PdfHelper::FONT_MONO, 6.8, '0.45 0.49 0.56');

        // Right Signature Card (Approved By)
        $stream .= $this->pdf->fillAndStrokeRoundedRect(
            $rightCardX,
            $sigBottomY,
            $colWidth,
            $sigCardHeight,
            5.5,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->fillTopRoundedBand(
            $rightCardX,
            $sigTopY - 22.0,
            $colWidth,
            22.0,
            5.5,
            '0.945 0.950 0.968',
            '0.85 0.87 0.91',
        );
        $stream .= $this->pdf->textCenter($rightCardX + ($colWidth / 2.0), $sigTopY - 13.8, 'AUTHORIZED & APPROVED BY', A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.28 0.32 0.42', 0.45);
        if ($approverImage !== null) {
            $pageImages['ImApprover'] = $approverImage;
            $stream .= $this->pdf->drawImageCentered($approverImage, 'ImApprover', $rightCardX + 24.0, $sigLineY + 3.0, $colWidth - 48.0, 44.0);
        }
        $stream .= $this->pdf->hline($rightCardX + 28.0, $rightCardX + $colWidth - 28.0, $sigLineY, '0.78 0.81 0.86');
        $stream .= $this->pdf->textCenter($rightCardX + ($colWidth / 2.0), $sigLineY - 13.5, $approverLabel, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.08 0.10 0.16');
        $approverMeta = $po->approved_at
            ? 'Approved | '.$po->approved_at->timezone('Asia/Jakarta')->format('d M Y, H:i').' WIB'
            : 'Management Approval';
        $stream .= $this->pdf->textCenter($rightCardX + ($colWidth / 2.0), $sigLineY - 24.5, $approverMeta, A4PdfHelper::FONT_MONO, 6.8, '0.45 0.49 0.56');

        $flushPage();

        // Stamp page footer with total page count on every page
        $totalPages = count($pages);
        $footerLeft = $brand['brand_name'].' | Official Purchase Order '.$po->po_number;
        foreach ($pages as $pageIdx => &$pageData) {
            $pageData['stream'] .= $this->pdf->drawPageFooter($footerLeft, $pageIdx + 1, $totalPages);
        }
        unset($pageData);

        return $this->pdf->compilePdf($pages);
    }

    private function drawStatusBadge(float $rightX, float $bottomY, string $status): string
    {
        [$fillRgb, $borderRgb, $textRgb] = match ($status) {
            'APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CLOSED' => ['0.91 0.97 0.93', '0.62 0.86 0.71', '0.07 0.42 0.23'],
            'PENDING_APPROVAL' => ['0.99 0.95 0.87', '0.94 0.79 0.48', '0.56 0.31 0.04'],
            'CANCELLED' => ['0.99 0.92 0.92', '0.93 0.70 0.70', '0.60 0.12 0.12'],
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
            'PENDING_APPROVAL' => 'PENDING APPROVAL',
            'CANCELLED' => 'CANCELLED',
            default => null,
        };
    }
}
