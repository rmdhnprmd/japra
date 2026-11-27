<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\PurchaseOrder;
use App\Models\Tenant;
use App\Services\Rbac\PermissionCatalog;

/**
 * Generates a self-contained A4 PDF Purchase Order document without third-party binaries.
 */
final class PurchaseOrderPdfGenerator
{
    private const PAGE_WIDTH = 595.28;

    private const PAGE_HEIGHT = 841.89;

    private const MARGIN_X = 42.0;

    private const RIGHT_X = 553.28;

    /**
     * Standard Adobe Type1 Helvetica (F1) glyph widths in 1/1000 em units (ASCII 32..126).
     *
     * @var array<int, int>
     */
    private const HELVETICA_WIDTHS = [
        32 => 278, 33 => 278, 34 => 355, 35 => 556, 36 => 556, 37 => 889, 38 => 667, 39 => 191,
        40 => 333, 41 => 333, 42 => 389, 43 => 584, 44 => 278, 45 => 333, 46 => 278, 47 => 278,
        48 => 556, 49 => 556, 50 => 556, 51 => 556, 52 => 556, 53 => 556, 54 => 556, 55 => 556,
        56 => 556, 57 => 556, 58 => 278, 59 => 278, 60 => 584, 61 => 584, 62 => 584, 63 => 556,
        64 => 1015, 65 => 667, 66 => 667, 67 => 722, 68 => 722, 69 => 667, 70 => 611, 71 => 778,
        72 => 722, 73 => 278, 74 => 500, 75 => 667, 76 => 556, 77 => 833, 78 => 722, 79 => 778,
        80 => 667, 81 => 778, 82 => 722, 83 => 667, 84 => 611, 85 => 722, 86 => 667, 87 => 944,
        88 => 667, 89 => 667, 90 => 611, 91 => 278, 92 => 278, 93 => 278, 94 => 469, 95 => 556,
        96 => 333, 97 => 556, 98 => 556, 99 => 500, 100 => 556, 101 => 556, 102 => 278, 103 => 556,
        104 => 556, 105 => 222, 106 => 222, 107 => 500, 108 => 222, 109 => 833, 110 => 556, 111 => 556,
        112 => 556, 113 => 556, 114 => 333, 115 => 500, 116 => 278, 117 => 556, 118 => 500, 119 => 722,
        120 => 500, 121 => 500, 122 => 500, 123 => 334, 124 => 260, 125 => 334, 126 => 584,
    ];

    /**
     * Standard Adobe Type1 Helvetica-Bold (F2) glyph widths in 1/1000 em units (ASCII 32..126).
     *
     * @var array<int, int>
     */
    private const HELVETICA_BOLD_WIDTHS = [
        32 => 278, 33 => 333, 34 => 474, 35 => 556, 36 => 556, 37 => 889, 38 => 722, 39 => 238,
        40 => 333, 41 => 333, 42 => 389, 43 => 584, 44 => 278, 45 => 333, 46 => 278, 47 => 278,
        48 => 556, 49 => 556, 50 => 556, 51 => 556, 52 => 556, 53 => 556, 54 => 556, 55 => 556,
        56 => 556, 57 => 556, 58 => 333, 59 => 333, 60 => 584, 61 => 584, 62 => 584, 63 => 611,
        64 => 975, 65 => 722, 66 => 722, 67 => 722, 68 => 722, 69 => 667, 70 => 611, 71 => 778,
        72 => 722, 73 => 278, 74 => 556, 75 => 722, 76 => 611, 77 => 833, 78 => 722, 79 => 778,
        80 => 667, 81 => 778, 82 => 722, 83 => 667, 84 => 611, 85 => 722, 86 => 667, 87 => 944,
        88 => 667, 89 => 667, 90 => 611, 91 => 333, 92 => 278, 93 => 333, 94 => 584, 95 => 556,
        96 => 333, 97 => 556, 98 => 611, 99 => 556, 100 => 611, 101 => 556, 102 => 333, 103 => 611,
        104 => 611, 105 => 278, 106 => 278, 107 => 556, 108 => 278, 109 => 889, 110 => 611, 111 => 611,
        112 => 611, 113 => 611, 114 => 389, 115 => 556, 116 => 333, 117 => 611, 118 => 556, 119 => 778,
        120 => 556, 121 => 556, 122 => 500, 123 => 389, 124 => 280, 125 => 389, 126 => 584,
    ];

    /**
     * Generates raw %PDF-1.4 bytes for the given PurchaseOrder.
     */
    public function generate(Tenant $tenant, PurchaseOrder $po): string
    {
        if ($po->exists) {
            $po->loadMissing([
                'branch',
                'supplier',
                'creator.roles:id,code,name,base_built_in_code',
                'approver.roles:id,code,name,base_built_in_code',
                'lines.product',
            ]);
        } else {
            $po->loadMissing(['branch', 'supplier', 'creator', 'approver', 'lines.product']);
        }

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 782.0;

        $companyName = $tenant->legal_name ?: $tenant->display_name ?: 'JapraERP';
        $branchLabel = trim(($po->branch?->name ?? 'Main Branch').($po->branch?->code ? ' ('.$po->branch->code.')' : ''));

        $startPage = function () use (&$stream, &$pageImages, &$y, $po): void {
            $stream = '';
            $pageImages = [];
            // Top brand accent strip across A4 header
            $stream .= $this->fillRect(0.0, self::PAGE_HEIGHT - 8.0, self::PAGE_WIDTH, 8.0, '0.16 0.13 0.36');
            $stream .= $this->fillRect(0.0, self::PAGE_HEIGHT - 10.5, self::PAGE_WIDTH, 2.5, '0.39 0.33 0.78');
            $y = 788.0;
            $watermark = $this->resolveWatermarkText($po->status);
            if ($watermark !== null) {
                $stream .= $this->drawWatermark($watermark);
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

        // 1. Executive Header: Monogram Badge + Company Info (Left) & Document Title + Status Pill (Right)
        $monogram = $this->resolveMonogram($companyName);
        $badgeSize = 34.0;
        $badgeBottomY = $y - 22.0;
        $stream .= $this->fillAndStrokeRoundedRect(
            self::MARGIN_X,
            $badgeBottomY,
            $badgeSize,
            $badgeSize,
            6.0,
            '0.16 0.13 0.36',
            '0.26 0.22 0.52',
        );
        $stream .= $this->textCenter(
            self::MARGIN_X + ($badgeSize / 2.0),
            $badgeBottomY + 12.5,
            $monogram,
            'F2',
            12.5,
            '1.00 1.00 1.00',
        );

        $brandX = self::MARGIN_X + $badgeSize + 11.0;
        $leftY = $y + 3.0;
        $stream .= $this->text($brandX, $leftY, 'COMMERCIAL PROCUREMENT', 'F2', 7.0, '0.39 0.33 0.78');
        $leftY -= 13.5;

        foreach ($this->wrapTextByWidth($companyName, 'F2', 13.5, 250.0) as $companyLine) {
            $stream .= $this->text($brandX, $leftY, $companyLine, 'F2', 13.5, '0.07 0.09 0.15');
            $leftY -= 15.0;
        }
        foreach ($this->wrapTextByWidth($branchLabel, 'F2', 9.0, 250.0) as $branchLine) {
            $stream .= $this->text($brandX, $leftY, $branchLine, 'F2', 9.0, '0.25 0.29 0.36');
            $leftY -= 11.5;
        }
        if ($po->branch?->address) {
            foreach ($this->wrapTextByWidth($po->branch->address, 'F1', 8.0, 250.0) as $addrLine) {
                $stream .= $this->text($brandX, $leftY, $addrLine, 'F1', 8.0, '0.40 0.44 0.52');
                $leftY -= 10.5;
            }
        }
        if ($po->branch?->phone_number) {
            $stream .= $this->text($brandX, $leftY, 'Tel: '.$po->branch->phone_number, 'F1', 8.0, '0.40 0.44 0.52');
            $leftY -= 10.5;
        }

        // Right Header: PURCHASE ORDER + PO Number + Rounded Status Pill Badge
        $metaY = $y;
        $stream .= $this->textRight(self::RIGHT_X, $metaY, 'PURCHASE ORDER', 'F2', 16.0, '0.16 0.13 0.36');
        $metaY -= 15.5;
        $stream .= $this->textRight(self::RIGHT_X, $metaY, $po->po_number, 'F2', 11.0, '0.07 0.09 0.15');
        $metaY -= 20.0;

        $stream .= $this->drawStatusBadge(self::RIGHT_X, $metaY, $po->status);
        $metaY -= 6.0;

        $y = min($leftY, $metaY, $badgeBottomY) - 10.0;

        // 2. 4-Column Quick Metadata Strip (Rounded)
        $stripHeight = 34.0;
        $stripBottomY = $y - $stripHeight;
        $stripWidth = self::RIGHT_X - self::MARGIN_X;
        $stream .= $this->fillAndStrokeRoundedRect(
            self::MARGIN_X,
            $stripBottomY,
            $stripWidth,
            $stripHeight,
            5.0,
            '0.960 0.965 0.978',
            '0.84 0.86 0.91',
        );

        $createdLabel = $po->created_at?->timezone('Asia/Jakarta')->format('d M Y, H:i').' WIB' ?? '-';
        $deliveryLabel = $po->expected_delivery_date
            ? $po->expected_delivery_date->format('d M Y')
            : 'As Scheduled';
        $termsDays = $po->supplier?->payment_terms_days ?? 30;
        $metaCells = [
            ['label' => 'PO NUMBER', 'value' => $po->po_number],
            ['label' => 'ISSUE DATE', 'value' => $createdLabel],
            ['label' => 'TARGET DELIVERY', 'value' => $deliveryLabel],
            ['label' => 'PAYMENT TERMS', 'value' => 'Net '.$termsDays.' Days'],
        ];
        $cellWidth = $stripWidth / 4.0;
        foreach ($metaCells as $cellIdx => $cell) {
            $cellX = self::MARGIN_X + ($cellIdx * $cellWidth);
            if ($cellIdx > 0) {
                $stream .= $this->vline($cellX, $stripBottomY + 5.0, $stripBottomY + $stripHeight - 5.0, '0.84 0.86 0.91');
            }
            $stream .= $this->text($cellX + 10.0, $stripBottomY + 21.5, $cell['label'], 'F2', 6.8, '0.42 0.46 0.54');
            $stream .= $this->text($cellX + 10.0, $stripBottomY + 9.0, $cell['value'], 'F2', 8.5, '0.10 0.12 0.18');
        }

        $y = $stripBottomY - 12.0;

        // 3. Side-by-Side Bento Cards: VENDOR / SUPPLIER (Left) & TERMS & AUTHORIZATION (Right)
        $colGap = 13.28;
        $colWidth = ($stripWidth - $colGap) / 2.0; // 249.0pt each
        $leftCardX = self::MARGIN_X;
        $rightCardX = self::MARGIN_X + $colWidth + $colGap;
        $innerMaxWidth = $colWidth - 22.0;

        $supplier = $po->supplier;
        $supplierName = trim(($supplier?->name ?? 'Supplier').($supplier?->code ? ' ['.$supplier->code.']' : ''));

        $supplierLines = [];
        foreach ($this->wrapTextByWidth($supplierName, 'F2', 9.5, $innerMaxWidth) as $chunk) {
            $supplierLines[] = ['text' => $chunk, 'font' => 'F2', 'size' => 9.5, 'color' => '0.07 0.09 0.15', 'step' => 12.5];
        }
        $supplierEmail = $supplier?->contact_email ?: '-';
        foreach ($this->wrapTextByWidth('Email: '.$supplierEmail, 'F1', 8.2, $innerMaxWidth) as $chunk) {
            $supplierLines[] = ['text' => $chunk, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        }
        $supplierPhone = $supplier?->phone_number ?: '-';
        $supplierLines[] = ['text' => 'Phone / WA: '.$supplierPhone, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        $supplierNpwp = $supplier?->tax_id_npwp ?: '-';
        $supplierLines[] = ['text' => 'NPWP: '.$supplierNpwp, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];

        $preparedByDisplay = PermissionCatalog::formatUserDisplayWithRole($po->creator, 'Staff');
        $approverFallback = ($po->status === 'DRAFT' || $po->status === 'PENDING_APPROVAL') ? 'Pending Approval' : '-';
        $approverLabel = PermissionCatalog::formatUserDisplayWithRole($po->approver, $approverFallback);
        $authLines = [];
        foreach ($this->wrapTextByWidth('Ship To: '.$branchLabel, 'F2', 9.0, $innerMaxWidth) as $chunk) {
            $authLines[] = ['text' => $chunk, 'font' => 'F2', 'size' => 9.0, 'color' => '0.07 0.09 0.15', 'step' => 12.5];
        }
        $authLines[] = ['text' => 'Payment Terms: Net '.$termsDays.' days', 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        foreach ($this->wrapTextByWidth('Prepared By: '.$preparedByDisplay, 'F1', 8.2, $innerMaxWidth) as $chunk) {
            $authLines[] = ['text' => $chunk, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        }
        foreach ($this->wrapTextByWidth('Approved By: '.$approverLabel, 'F1', 8.2, $innerMaxWidth) as $chunk) {
            $authLines[] = ['text' => $chunk, 'font' => 'F1', 'size' => 8.2, 'color' => '0.28 0.32 0.38', 'step' => 11.2];
        }

        $leftContentHeight = array_sum(array_column($supplierLines, 'step'));
        $rightContentHeight = array_sum(array_column($authLines, 'step'));
        $cardHeaderBand = 20.0;
        $cardHeight = $cardHeaderBand + 10.0 + max($leftContentHeight, $rightContentHeight) + 6.0;
        $cardBottomY = $y - $cardHeight;

        foreach ([[$leftCardX, 'VENDOR / SUPPLIER'], [$rightCardX, 'TERMS & AUTHORIZATION']] as [$cardX, $cardTitle]) {
            $stream .= $this->fillAndStrokeRoundedRect(
                $cardX,
                $cardBottomY,
                $colWidth,
                $cardHeight,
                5.0,
                '1.00 1.00 1.00',
                '0.85 0.87 0.91',
            );
            $stream .= $this->fillTopRoundedBand(
                $cardX,
                $y - $cardHeaderBand,
                $colWidth,
                $cardHeaderBand,
                5.0,
                '0.945 0.950 0.968',
                '0.85 0.87 0.91',
            );
            $stream .= $this->fillRect($cardX + 10.0, $y - 13.5, 2.8, 7.5, '0.39 0.33 0.78');
            $stream .= $this->text($cardX + 17.0, $y - 12.8, $cardTitle, 'F2', 7.5, '0.22 0.25 0.34');
        }

        $cursorLeftY = $y - $cardHeaderBand - 12.0;
        foreach ($supplierLines as $lineSpec) {
            $stream .= $this->text($leftCardX + 11.0, $cursorLeftY, $lineSpec['text'], $lineSpec['font'], $lineSpec['size'], $lineSpec['color']);
            $cursorLeftY -= $lineSpec['step'];
        }

        $cursorRightY = $y - $cardHeaderBand - 12.0;
        foreach ($authLines as $lineSpec) {
            $stream .= $this->text($rightCardX + 11.0, $cursorRightY, $lineSpec['text'], $lineSpec['font'], $lineSpec['size'], $lineSpec['color']);
            $cursorRightY -= $lineSpec['step'];
        }

        $y = $cardBottomY - 14.0;

        // 4. Line Items Table with Deep Slate-Indigo Header & Zebra Striping
        $drawTableHeader = function () use (&$stream, &$y): void {
            $barHeight = 22.0;
            $barBottom = $y - $barHeight;
            $stream .= $this->fillTopRoundedBand(
                self::MARGIN_X,
                $barBottom,
                self::RIGHT_X - self::MARGIN_X,
                $barHeight,
                5.0,
                '0.15 0.14 0.28',
                '0.15 0.14 0.28',
            );
            $headerBaseline = $barBottom + 7.5;
            $stream .= $this->text(self::MARGIN_X + 8.0, $headerBaseline, 'NO', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->text(self::MARGIN_X + 30.0, $headerBaseline, 'SKU / ITEM DESCRIPTION', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->textRight(342.0, $headerBaseline, 'QTY', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->textRight(424.0, $headerBaseline, 'UNIT PRICE', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->textRight(466.0, $headerBaseline, 'PPN', 'F2', 7.5, '0.96 0.97 1.00');
            $stream .= $this->textRight(self::RIGHT_X - 8.0, $headerBaseline, 'LINE TOTAL', 'F2', 7.5, '0.96 0.97 1.00');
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
            $wrappedName = $this->wrapTextByWidth($productName, 'F2', 8.5, 202.0);
            $totalItemLines = count($wrappedName) + ($skuBadge !== null ? 1 : 0);
            $rowHeight = max(24.0, ($totalItemLines * 11.0) + 10.0);

            if ($y - $rowHeight < 135.0) {
                $flushPage();
                $startPage();
                $stream .= $this->text(self::MARGIN_X, $y, $po->po_number.' (Continued)', 'F2', 9.5, '0.30 0.33 0.38');
                $y -= 14.0;
                $drawTableHeader();
            }

            $rowBottomY = $y - $rowHeight;
            if ($idx % 2 === 1) {
                $stream .= $this->fillRect(self::MARGIN_X, $rowBottomY, self::RIGHT_X - self::MARGIN_X, $rowHeight, '0.976 0.980 0.988');
            }

            $firstLineBaseline = $y - 13.0;
            $stream .= $this->text(self::MARGIN_X + 8.0, $firstLineBaseline, str_pad((string) ($idx + 1), 2, '0', STR_PAD_LEFT), 'F2', 8.0, '0.42 0.46 0.54');

            $itemCursorY = $firstLineBaseline;
            foreach ($wrappedName as $nameChunk) {
                $stream .= $this->text(self::MARGIN_X + 30.0, $itemCursorY, $nameChunk, 'F2', 8.5, '0.08 0.10 0.16');
                $itemCursorY -= 11.0;
            }
            if ($skuBadge !== null) {
                $stream .= $this->text(self::MARGIN_X + 30.0, $itemCursorY + 1.0, 'SKU: '.$skuBadge, 'F1', 7.5, '0.36 0.32 0.65');
            }

            $stream .= $this->textRight(342.0, $firstLineBaseline, $this->formatQty($qty).' '.$line->uom_name, 'F2', 8.5, '0.18 0.21 0.27');
            $stream .= $this->textRight(424.0, $firstLineBaseline, $this->formatIdr($unitPrice), 'F1', 8.5, '0.18 0.21 0.27');
            $stream .= $this->textRight(466.0, $firstLineBaseline, number_format($taxRate * 100, 0).'%', 'F1', 8.5, '0.35 0.39 0.46');
            $stream .= $this->textRight(self::RIGHT_X - 8.0, $firstLineBaseline, $this->formatIdr($lineTotal), 'F2', 8.5, '0.07 0.09 0.15');

            $stream .= $this->vline(self::MARGIN_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $this->vline(self::RIGHT_X, $rowBottomY, $y, '0.85 0.87 0.91');
            $stream .= $this->hline(self::MARGIN_X, self::RIGHT_X, $rowBottomY, '0.85 0.87 0.91');
            $y = $rowBottomY;
        }

        if ($y < 165.0) {
            $flushPage();
            $startPage();
        }

        $y -= 14.0;
        $totalAmount = (float) $po->total_amount;
        $taxAmount = max(0.0, round($totalAmount - $subtotal, 2));

        // 5. Notes Callout Box (Left) & Financial Summary Card (Right) aligned to exact 2-column grid & equal height
        $noteText = ($po->notes && trim($po->notes) !== '')
            ? trim($po->notes)
            : 'No additional notes. Please attach original invoice and delivery order upon goods receipt.';
        $wrappedNotes = $this->wrapMultilineTextByWidth($noteText, 'F1', 8.2, $colWidth - 24.0);
        $midBoxHeight = max(68.0, 24.0 + (count($wrappedNotes) * 11.2) + 10.0);
        $midBoxBottomY = $y - $midBoxHeight;

        $stream .= $this->fillAndStrokeRoundedRect(
            $leftCardX,
            $midBoxBottomY,
            $colWidth,
            $midBoxHeight,
            5.0,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );
        $stream .= $this->fillTopRoundedBand(
            $leftCardX,
            $y - 19.0,
            $colWidth,
            19.0,
            5.0,
            '0.945 0.950 0.968',
            '0.85 0.87 0.91',
        );
        $stream .= $this->fillRect($leftCardX + 10.0, $y - 13.0, 2.8, 7.5, '0.39 0.33 0.78');
        $stream .= $this->text($leftCardX + 17.0, $y - 12.2, 'NOTES & DELIVERY INSTRUCTIONS', 'F2', 7.5, '0.22 0.25 0.34');

        $notesCursorY = $y - 31.0;
        foreach ($wrappedNotes as $noteLine) {
            $stream .= $this->text($leftCardX + 11.0, $notesCursorY, $noteLine, 'F1', 8.2, '0.22 0.25 0.32');
            $notesCursorY -= 11.2;
        }

        // Financial Summary Card on the Right (exact same width & height as Notes card)
        $grandBandHeight = 25.0;
        $stream .= $this->fillAndStrokeRoundedRect(
            $rightCardX,
            $midBoxBottomY,
            $colWidth,
            $midBoxHeight,
            5.0,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );
        $stream .= $this->fillBottomRoundedBand(
            $rightCardX,
            $midBoxBottomY,
            $colWidth,
            $grandBandHeight,
            5.0,
            '0.935 0.932 0.985',
            '0.80 0.78 0.92',
        );

        $totalsRightX = self::RIGHT_X - 11.0;
        $stream .= $this->text($rightCardX + 11.0, $y - 15.5, 'Subtotal', 'F1', 8.8, '0.32 0.36 0.43');
        $stream .= $this->textRight($totalsRightX, $y - 15.5, $this->formatIdr($subtotal), 'F2', 8.8, '0.12 0.15 0.20');

        $stream .= $this->text($rightCardX + 11.0, $y - 31.5, 'PPN / Tax', 'F1', 8.8, '0.32 0.36 0.43');
        $stream .= $this->textRight($totalsRightX, $y - 31.5, $this->formatIdr($taxAmount), 'F2', 8.8, '0.12 0.15 0.20');

        $grandBaseline = $midBoxBottomY + 8.5;
        $stream .= $this->text($rightCardX + 11.0, $grandBaseline, 'GRAND TOTAL', 'F2', 9.5, '0.16 0.13 0.36');
        $stream .= $this->textRight($totalsRightX, $grandBaseline, $this->formatIdr($totalAmount), 'F2', 10.5, '0.16 0.13 0.36');

        // 6. Framed Signature & Authorization Cards (Pure white body so JPEG signatures blend seamlessly)
        $creatorSigDataUrl = $po->creator_signature ?: ($po->status === 'DRAFT' ? $po->creator?->signature_data_url : null);
        $approverSigDataUrl = $po->approver_signature ?: (! in_array($po->status, ['DRAFT', 'PENDING_APPROVAL', 'CANCELLED'], true) ? $po->approver?->signature_data_url : null);
        $creatorImage = $this->encodeSignatureAsJpeg($creatorSigDataUrl);
        $approverImage = $this->encodeSignatureAsJpeg($approverSigDataUrl);

        $sigCardHeight = 100.0;
        $sigTopY = $midBoxBottomY - 14.0;
        if ($sigTopY - $sigCardHeight < 52.0) {
            $flushPage();
            $startPage();
            $stream .= $this->text(self::MARGIN_X, $y, $po->po_number.' (Authorization & Signatures)', 'F2', 9.5, '0.30 0.33 0.38');
            $sigTopY = $y - 16.0;
        }

        $sigBottomY = $sigTopY - $sigCardHeight;
        $sigLineY = $sigBottomY + 31.0;

        // Left Signature Card (Prepared By)
        $stream .= $this->fillAndStrokeRoundedRect(
            $leftCardX,
            $sigBottomY,
            $colWidth,
            $sigCardHeight,
            5.0,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );
        $stream .= $this->fillTopRoundedBand(
            $leftCardX,
            $sigTopY - 19.0,
            $colWidth,
            19.0,
            5.0,
            '0.945 0.950 0.968',
            '0.85 0.87 0.91',
        );
        $stream .= $this->textCenter($leftCardX + ($colWidth / 2.0), $sigTopY - 12.2, 'PREPARED BY', 'F2', 7.2, '0.28 0.32 0.42');
        if ($creatorImage !== null) {
            $pageImages['ImCreator'] = $creatorImage;
            $stream .= $this->drawImageCentered($creatorImage, 'ImCreator', $leftCardX + 24.0, $sigLineY + 2.5, $colWidth - 48.0, 42.0);
        }
        $stream .= $this->hline($leftCardX + 24.0, $leftCardX + $colWidth - 24.0, $sigLineY, '0.78 0.81 0.86');
        $creatorName = PermissionCatalog::formatUserDisplayWithRole($po->creator, 'Purchasing Staff');
        $stream .= $this->textCenter($leftCardX + ($colWidth / 2.0), $sigLineY - 12.0, $creatorName, 'F2', 8.8, '0.08 0.10 0.16');
        $creatorMeta = $po->creator_signed_at
            ? 'Digitally Signed | '.$po->creator_signed_at->timezone('Asia/Jakarta')->format('d M Y H:i').' WIB'
            : 'Purchasing Authorization';
        $stream .= $this->textCenter($leftCardX + ($colWidth / 2.0), $sigLineY - 22.5, $creatorMeta, 'F1', 7.2, '0.45 0.49 0.56');

        // Right Signature Card (Approved By)
        $stream .= $this->fillAndStrokeRoundedRect(
            $rightCardX,
            $sigBottomY,
            $colWidth,
            $sigCardHeight,
            5.0,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );
        $stream .= $this->fillTopRoundedBand(
            $rightCardX,
            $sigTopY - 19.0,
            $colWidth,
            19.0,
            5.0,
            '0.945 0.950 0.968',
            '0.85 0.87 0.91',
        );
        $stream .= $this->textCenter($rightCardX + ($colWidth / 2.0), $sigTopY - 12.2, 'AUTHORIZED & APPROVED BY', 'F2', 7.2, '0.28 0.32 0.42');
        if ($approverImage !== null) {
            $pageImages['ImApprover'] = $approverImage;
            $stream .= $this->drawImageCentered($approverImage, 'ImApprover', $rightCardX + 24.0, $sigLineY + 2.5, $colWidth - 48.0, 42.0);
        }
        $stream .= $this->hline($rightCardX + 24.0, $rightCardX + $colWidth - 24.0, $sigLineY, '0.78 0.81 0.86');
        $approverName = $approverLabel;
        $stream .= $this->textCenter($rightCardX + ($colWidth / 2.0), $sigLineY - 12.0, $approverName, 'F2', 8.8, '0.08 0.10 0.16');
        $approverMeta = $po->approved_at
            ? 'Approved | '.$po->approved_at->timezone('Asia/Jakarta')->format('d M Y H:i').' WIB'
            : 'Management Approval';
        $stream .= $this->textCenter($rightCardX + ($colWidth / 2.0), $sigLineY - 22.5, $approverMeta, 'F1', 7.2, '0.45 0.49 0.56');

        $flushPage();

        // Stamp page footer with total page count on every page
        $totalPages = count($pages);
        foreach ($pages as $pageIdx => &$pageData) {
            $pageData['stream'] .= $this->drawPageFooter($companyName, $po->po_number, $pageIdx + 1, $totalPages);
        }
        unset($pageData);

        return $this->compilePdf($pages);
    }

    private function resolveMonogram(string $companyName): string
    {
        $clean = preg_replace('/^(PT|CV|UD|PD)\.?\s+/i', '', trim($this->toPdfSafeAscii($companyName))) ?? $companyName;
        $words = preg_split('/\s+/', trim($clean)) ?: [];
        $letters = '';
        foreach ($words as $word) {
            if ($word !== '' && ctype_alpha($word[0])) {
                $letters .= strtoupper($word[0]);
                if (strlen($letters) === 2) {
                    break;
                }
            }
        }

        return $letters !== '' ? $letters : 'JP';
    }

    private function drawStatusBadge(float $rightX, float $bottomY, string $status): string
    {
        [$fillRgb, $borderRgb, $textRgb] = match ($status) {
            'APPROVED', 'COMPLETED', 'PARTIAL_RECEIVED' => ['0.91 0.97 0.93', '0.62 0.86 0.71', '0.07 0.42 0.23'],
            'PENDING_APPROVAL' => ['0.99 0.95 0.87', '0.94 0.79 0.48', '0.56 0.31 0.04'],
            'CANCELLED' => ['0.99 0.92 0.92', '0.93 0.70 0.70', '0.60 0.12 0.12'],
            default => ['0.94 0.95 0.97', '0.79 0.82 0.88', '0.25 0.29 0.36'],
        };

        $label = 'Status: '.$status;
        $textWidth = $this->measureTextWidth($label, 'F2', 8.0);
        $badgeWidth = $textWidth + 20.0;
        $badgeHeight = 16.5;
        $badgeX = $rightX - $badgeWidth;

        $out = $this->fillAndStrokeRoundedRect($badgeX, $bottomY, $badgeWidth, $badgeHeight, 8.0, $fillRgb, $borderRgb);
        $out .= $this->fillCircle($badgeX + 8.5, $bottomY + ($badgeHeight / 2.0), 2.3, $textRgb);
        $out .= $this->text($badgeX + 14.0, $bottomY + 5.4, $label, 'F2', 8.0, $textRgb);

        return $out;
    }

    private function fillAndStrokeRoundedRect(
        float $x,
        float $y,
        float $width,
        float $height,
        float $radius,
        string $fillRgb,
        string $strokeRgb,
    ): string {
        $r = min($radius, $width / 2.0, $height / 2.0);
        $k = 0.55228475 * $r;
        $x2 = $x + $width;
        $y2 = $y + $height;

        return sprintf(
            "q\n%s rg\n%s RG\n0.6 w\n"
            ."%.2F %.2F m\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."h\nB\nQ\n",
            $fillRgb,
            $strokeRgb,
            $x + $r,
            $y,
            $x2 - $r,
            $y,
            $x2 - $r + $k,
            $y,
            $x2,
            $y + $r - $k,
            $x2,
            $y + $r,
            $x2,
            $y2 - $r,
            $x2,
            $y2 - $r + $k,
            $x2 - $r + $k,
            $y2,
            $x2 - $r,
            $y2,
            $x + $r,
            $y2,
            $x + $r - $k,
            $y2,
            $x,
            $y2 - $r + $k,
            $x,
            $y2 - $r,
            $x,
            $y + $r,
            $x,
            $y + $r - $k,
            $x + $r - $k,
            $y,
            $x + $r,
            $y,
        );
    }

    private function fillTopRoundedBand(
        float $x,
        float $y,
        float $width,
        float $height,
        float $radius,
        string $fillRgb,
        string $strokeRgb,
    ): string {
        $r = min($radius, $width / 2.0, $height);
        $k = 0.55228475 * $r;
        $x2 = $x + $width;
        $y2 = $y + $height;

        return sprintf(
            "q\n%s rg\n%s RG\n0.6 w\n"
            ."%.2F %.2F m\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."h\nB\nQ\n",
            $fillRgb,
            $strokeRgb,
            $x,
            $y,
            $x2,
            $y,
            $x2,
            $y2 - $r,
            $x2,
            $y2 - $r + $k,
            $x2 - $r + $k,
            $y2,
            $x2 - $r,
            $y2,
            $x + $r,
            $y2,
            $x + $r - $k,
            $y2,
            $x,
            $y2 - $r + $k,
            $x,
            $y2 - $r,
        );
    }

    private function fillBottomRoundedBand(
        float $x,
        float $y,
        float $width,
        float $height,
        float $radius,
        string $fillRgb,
        string $strokeRgb,
    ): string {
        $r = min($radius, $width / 2.0, $height);
        $k = 0.55228475 * $r;
        $x2 = $x + $width;
        $y2 = $y + $height;

        return sprintf(
            "q\n%s rg\n%s RG\n0.6 w\n"
            ."%.2F %.2F m\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F l\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."h\nB\nQ\n",
            $fillRgb,
            $strokeRgb,
            $x + $r,
            $y,
            $x2 - $r,
            $y,
            $x2 - $r + $k,
            $y,
            $x2,
            $y + $r - $k,
            $x2,
            $y + $r,
            $x2,
            $y2,
            $x,
            $y2,
            $x,
            $y + $r,
            $x,
            $y + $r - $k,
            $x + $r - $k,
            $y,
            $x + $r,
            $y,
        );
    }

    private function fillCircle(float $cx, float $cy, float $r, string $fillRgb): string
    {
        $k = 0.55228475 * $r;

        return sprintf(
            "q\n%s rg\n"
            ."%.2F %.2F m\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."%.2F %.2F %.2F %.2F %.2F %.2F c\n"
            ."f\nQ\n",
            $fillRgb,
            $cx,
            $cy + $r,
            $cx + $k,
            $cy + $r,
            $cx + $r,
            $cy + $k,
            $cx + $r,
            $cy,
            $cx + $r,
            $cy - $k,
            $cx + $k,
            $cy - $r,
            $cx,
            $cy - $r,
            $cx - $k,
            $cy - $r,
            $cx - $r,
            $cy - $k,
            $cx - $r,
            $cy,
            $cx - $r,
            $cy + $k,
            $cx - $k,
            $cy + $r,
            $cx,
            $cy + $r,
        );
    }

    private function drawPageFooter(string $companyName, string $poNumber, int $pageNumber, int $totalPages): string
    {
        $footerY = 28.0;
        $out = $this->hline(self::MARGIN_X, self::RIGHT_X, $footerY + 12.0, '0.86 0.88 0.92');
        $out .= $this->text(
            self::MARGIN_X,
            $footerY,
            $companyName.' | Official Purchase Order '.$poNumber,
            'F1',
            7.5,
            '0.48 0.52 0.58',
        );
        $out .= $this->textRight(
            self::RIGHT_X,
            $footerY,
            sprintf('Page %d of %d | Generated by JapraERP', $pageNumber, $totalPages),
            'F1',
            7.5,
            '0.48 0.52 0.58',
        );

        return $out;
    }

    private function vline(float $x, float $y1, float $y2, string $rgb): string
    {
        return sprintf(
            "q\n%s RG\n0.6 w\n%.2F %.2F m\n%.2F %.2F l\nS\nQ\n",
            $rgb,
            $x,
            $y1,
            $x,
            $y2,
        );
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

    private function drawWatermark(string $label): string
    {
        $escaped = $this->escapePdfText($label);
        $fontSize = strlen($label) > 10 ? 46.0 : 60.0;
        $textWidth = $this->measureTextWidth($label, 'F2', $fontSize);
        $cos = 0.7071;
        $sin = 0.7071;
        $centerX = self::PAGE_WIDTH / 2.0;
        $centerY = self::PAGE_HEIGHT / 2.0;
        $baselineOffset = $fontSize * 0.35;
        $originX = $centerX - ($textWidth * 0.5 * $cos) + ($baselineOffset * $sin);
        $originY = $centerY - ($textWidth * 0.5 * $sin) - ($baselineOffset * $cos);

        return sprintf(
            "q\n0.88 0.89 0.92 rg\nBT\n/F2 %.2F Tf\n%.4F %.4F %.4F %.4F %.2F %.2F Tm\n(%s) Tj\nET\nQ\n",
            $fontSize,
            $cos,
            $sin,
            -$sin,
            $cos,
            $originX,
            $originY,
            $escaped,
        );
    }

    private function text(float $x, float $y, string $text, string $font, float $size, string $rgb): string
    {
        $escaped = $this->escapePdfText($text);
        $xf = number_format($x, 2, '.', '');
        $yf = number_format($y, 2, '.', '');
        $sf = number_format($size, 2, '.', '');

        return "BT\n/{$font} {$sf} Tf\n{$rgb} rg\n1 0 0 1 {$xf} {$yf} Tm\n({$escaped}) Tj\nET\n";
    }

    private function textRight(float $rightX, float $y, string $text, string $font, float $size, string $rgb): string
    {
        $ascii = $this->toPdfSafeAscii($text);
        $width = $this->measureTextWidth($ascii, $font, $size);
        $x = max(self::MARGIN_X, $rightX - $width);

        return $this->text($x, $y, $ascii, $font, $size, $rgb);
    }

    private function textCenter(float $centerX, float $y, string $text, string $font, float $size, string $rgb): string
    {
        $ascii = $this->toPdfSafeAscii($text);
        $width = $this->measureTextWidth($ascii, $font, $size);
        $x = max(self::MARGIN_X, $centerX - ($width / 2.0));

        return $this->text($x, $y, $ascii, $font, $size, $rgb);
    }

    private function measureTextWidth(string $text, string $font, float $size): float
    {
        $ascii = $this->toPdfSafeAscii($text);
        $widths = $font === 'F2' ? self::HELVETICA_BOLD_WIDTHS : self::HELVETICA_WIDTHS;
        $totalUnits = 0;
        $len = strlen($ascii);
        for ($i = 0; $i < $len; $i++) {
            $code = ord($ascii[$i]);
            $totalUnits += $widths[$code] ?? 556;
        }

        return ($totalUnits / 1000.0) * $size;
    }

    private function hline(float $x1, float $x2, float $y, string $rgb): string
    {
        return sprintf(
            "q\n%s RG\n0.6 w\n%.2F %.2F m\n%.2F %.2F l\nS\nQ\n",
            $rgb,
            $x1,
            $y,
            $x2,
            $y,
        );
    }

    private function fillRect(float $x, float $y, float $width, float $height, string $rgb): string
    {
        return sprintf(
            "q\n%s rg\n%.2F %.2F %.2F %.2F re\nf\nQ\n",
            $rgb,
            $x,
            $y,
            $width,
            $height,
        );
    }

    private function fillAndStrokeRect(
        float $x,
        float $y,
        float $width,
        float $height,
        string $fillRgb,
        string $strokeRgb,
    ): string {
        return sprintf(
            "q\n%s rg\n%s RG\n0.6 w\n%.2F %.2F %.2F %.2F re\nB\nQ\n",
            $fillRgb,
            $strokeRgb,
            $x,
            $y,
            $width,
            $height,
        );
    }

    /**
     * @return list<string>
     */
    private function wrapTextByWidth(string $text, string $font, float $size, float $maxWidth): array
    {
        $normalized = preg_replace('/\s+/', ' ', trim($this->toPdfSafeAscii($text))) ?? '';
        if ($normalized === '') {
            return ['-'];
        }

        $words = explode(' ', $normalized);
        $lines = [];
        $current = '';

        foreach ($words as $word) {
            if ($word === '') {
                continue;
            }
            $candidate = $current === '' ? $word : $current.' '.$word;
            if ($this->measureTextWidth($candidate, $font, $size) <= $maxWidth) {
                $current = $candidate;

                continue;
            }

            if ($current !== '') {
                $lines[] = $current;
                $current = '';
            }

            if ($this->measureTextWidth($word, $font, $size) <= $maxWidth) {
                $current = $word;

                continue;
            }

            // Hard-break single word exceeding maxWidth
            $chunk = '';
            $wordLen = strlen($word);
            for ($i = 0; $i < $wordLen; $i++) {
                $nextChunk = $chunk.$word[$i];
                if ($chunk !== '' && $this->measureTextWidth($nextChunk, $font, $size) > $maxWidth) {
                    $lines[] = $chunk;
                    $chunk = $word[$i];
                } else {
                    $chunk = $nextChunk;
                }
            }
            $current = $chunk;
        }

        if ($current !== '') {
            $lines[] = $current;
        }

        return $lines !== [] ? $lines : ['-'];
    }

    /**
     * @return list<string>
     */
    private function wrapMultilineTextByWidth(string $text, string $font, float $size, float $maxWidth): array
    {
        $ascii = str_replace(["\r\n", "\r"], "\n", $this->toPdfSafeAscii($text));
        $paragraphs = explode("\n", trim($ascii));
        $lines = [];

        foreach ($paragraphs as $paragraph) {
            $trimmed = trim($paragraph);
            if ($trimmed === '') {
                $lines[] = '';

                continue;
            }
            foreach ($this->wrapTextByWidth($trimmed, $font, $size, $maxWidth) as $wrappedLine) {
                $lines[] = $wrappedLine;
            }
        }

        return $lines !== [] ? $lines : ['-'];
    }

    private function toPdfSafeAscii(string $text): string
    {
        $converted = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $text);
        $clean = is_string($converted) && $converted !== '' ? $converted : $text;

        return preg_replace('/[^\x20-\x7E]/', ' ', $clean) ?? '';
    }

    private function escapePdfText(string $text): string
    {
        $ascii = $this->toPdfSafeAscii($text);

        return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $ascii);
    }

    private function formatIdr(float $amount): string
    {
        return 'Rp '.number_format($amount, 0, ',', '.');
    }

    private function formatQty(float $qty): string
    {
        if (abs($qty - round($qty)) < 0.0001) {
            return number_format($qty, 0, ',', '.');
        }

        return rtrim(rtrim(number_format($qty, 4, ',', '.'), '0'), ',');
    }

    /**
     * @return array{width: int, height: int, data: string}|null
     */
    private function encodeSignatureAsJpeg(?string $dataUrl): ?array
    {
        if (! is_string($dataUrl) || trim($dataUrl) === '' || ! function_exists('imagecreatefromstring')) {
            return null;
        }

        if (! preg_match('/^data:image\/(?:png|jpeg|jpg|webp);base64,([A-Za-z0-9+\/=]+)$/i', trim($dataUrl), $matches)) {
            return null;
        }

        $binary = base64_decode($matches[1], true);
        if (! is_string($binary) || $binary === '') {
            return null;
        }

        $src = @imagecreatefromstring($binary);
        if ($src === false) {
            return null;
        }

        $w = imagesx($src);
        $h = imagesy($src);
        $rgb = imagecreatetruecolor($w, $h);
        if ($rgb === false) {
            unset($src);

            return null;
        }

        $white = imagecolorallocate($rgb, 255, 255, 255);
        if ($white !== false) {
            imagefilledrectangle($rgb, 0, 0, $w - 1, $h - 1, $white);
        }
        imagealphablending($rgb, true);
        imagecopy($rgb, $src, 0, 0, 0, 0, $w, $h);

        ob_start();
        $ok = imagejpeg($rgb, null, 90);
        $jpegBytes = ob_get_clean();

        unset($rgb, $src);

        if (! $ok || ! is_string($jpegBytes) || $jpegBytes === '') {
            return null;
        }

        return [
            'width' => $w,
            'height' => $h,
            'data' => $jpegBytes,
        ];
    }

    /**
     * @param  array{width: int, height: int, data: string}  $image
     */
    private function drawImageCentered(
        array $image,
        string $name,
        float $boxX,
        float $boxY,
        float $boxWidth,
        float $boxHeight,
    ): string {
        $scale = min($boxWidth / max(1, $image['width']), $boxHeight / max(1, $image['height']));
        $drawW = $image['width'] * $scale;
        $drawH = $image['height'] * $scale;
        $x = $boxX + (($boxWidth - $drawW) / 2.0);
        $y = $boxY;

        return sprintf(
            "q\n%.2F 0 0 %.2F %.2F %.2F cm\n/%s Do\nQ\n",
            $drawW,
            $drawH,
            $x,
            $y,
            $name,
        );
    }

    /**
     * @param  list<array{stream: string, images: array<string, array{width: int, height: int, data: string}>}>  $pages
     */
    private function compilePdf(array $pages): string
    {
        $objects = [];
        $pageObjectIds = [];

        // 1: Catalog, 2: Pages, 3: Helvetica Regular, 4: Helvetica Bold
        $objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
        $objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
        $objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';

        $nextObjId = 5;
        foreach ($pages as $page) {
            $pageObjId = $nextObjId++;
            $contentObjId = $nextObjId++;
            $pageObjectIds[] = $pageObjId;

            $xObjectRefs = [];
            foreach ($page['images'] as $imageName => $image) {
                $imageObjId = $nextObjId++;
                $xObjectRefs[] = sprintf('/%s %d 0 R', $imageName, $imageObjId);
                $objects[$imageObjId] = sprintf(
                    "<< /Type /XObject /Subtype /Image /Width %d /Height %d /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length %d >>\nstream\n%s\nendstream",
                    $image['width'],
                    $image['height'],
                    strlen($image['data']),
                    $image['data'],
                );
            }

            $xObjectDict = $xObjectRefs !== []
                ? ' /XObject << '.implode(' ', $xObjectRefs).' >>'
                : '';

            $objects[$pageObjId] = sprintf(
                '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2F %.2F] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>%s >> /Contents %d 0 R >>',
                self::PAGE_WIDTH,
                self::PAGE_HEIGHT,
                $xObjectDict,
                $contentObjId,
            );
            $stream = $page['stream'];
            $objects[$contentObjId] = '<< /Length '.strlen($stream)." >>\nstream\n{$stream}\nendstream";
        }

        $kids = implode(' ', array_map(static fn (int $id): string => "{$id} 0 R", $pageObjectIds));
        $objects[2] = '<< /Type /Pages /Kids ['.$kids.'] /Count '.count($pageObjectIds).' >>';

        ksort($objects);

        $pdf = "%PDF-1.4\n";
        $offsets = [];
        foreach ($objects as $id => $body) {
            $offsets[$id] = strlen($pdf);
            $pdf .= "{$id} 0 obj\n{$body}\nendobj\n";
        }

        $xrefOffset = strlen($pdf);
        $maxId = max(array_keys($objects));
        $pdf .= "xref\n0 ".($maxId + 1)."\n";
        $pdf .= "0000000000 65535 f \n";
        for ($i = 1; $i <= $maxId; $i++) {
            $pdf .= sprintf("%010d 00000 n \n", $offsets[$i] ?? 0);
        }

        $pdf .= "trailer\n<< /Size ".($maxId + 1)." /Root 1 0 R >>\n";
        $pdf .= "startxref\n{$xrefOffset}\n%%EOF\n";

        return $pdf;
    }
}
