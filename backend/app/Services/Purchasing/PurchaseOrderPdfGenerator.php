<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\PurchaseOrder;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates a self-contained A4 PDF Purchase Order document with embedded
 * Urbanist and JetBrains Mono TrueType fonts.
 */
final class PurchaseOrderPdfGenerator
{
    private readonly A4PdfHelper $pdf;

    private readonly PurchaseOrderPdfDataBuilder $dataBuilder;

    public function __construct(
        ?A4PdfHelper $pdf = null,
        ?BrandIdentityResolver $brandResolver = null,
        ?PurchaseOrderPdfDataBuilder $dataBuilder = null,
    ) {
        $this->pdf = $pdf ?? new A4PdfHelper;
        $brandResolver ??= new BrandIdentityResolver;
        $this->dataBuilder = $dataBuilder ?? new PurchaseOrderPdfDataBuilder($this->pdf, $brandResolver);
    }

    /**
     * Generates raw %PDF-1.4 bytes for the given PurchaseOrder.
     */
    public function generate(Tenant $tenant, PurchaseOrder $po): string
    {
        $context = $this->dataBuilder->prepareContext($tenant, $po);
        $brand = $context['brand'];
        $timezone = $context['timezone'];
        $watermark = $context['watermark'];

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 788.0;

        $startPage = function () use (&$stream, &$pageImages, &$y, $watermark): void {
            $pageImages = [];
            $y = 788.0;
            $stream = $this->pdf->beginPageStream($watermark);
        };

        $flushPage = function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $stream = '';
                $pageImages = [];
            }
        };

        $startPage();

        // 1. Executive Header
        $header = $this->pdf->drawBrandHeader($brand, 'COMMERCIAL PROCUREMENT', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock(
            'PURCHASE ORDER',
            $po->po_number,
            null,
            null,
            $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        // 2. Quick Metadata Strip
        $strip = $this->pdf->drawMetadataStrip($y, $context['metadata_items']);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        // 3. Side-by-Side Bento Cards: Vendor & Terms/Authorization
        $colGap = 13.28;
        $colWidth = (A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;
        $infoCards = $this->dataBuilder->buildInfoCardsData(
            $po,
            $brand,
            $context['branch_label'],
            $context['terms_days'],
            $innerMaxWidth,
        );

        $cards = $this->pdf->drawTwoColumnInfoCards(
            $y,
            'VENDOR / SUPPLIER',
            $infoCards['supplier_lines'],
            'TERMS & AUTHORIZATION',
            $infoCards['auth_lines'],
            $colGap,
        );
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        // 4. Line Items Table
        $lineData = $this->dataBuilder->buildLineRowsAndTotals($po);

        $this->pdf->drawLineItemsTable(
            $po->po_number,
            [
                ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
                ['label' => 'SKU / ITEM DESCRIPTION', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
                ['label' => 'QTY', 'align' => 'right', 'x' => 338.0],
                ['label' => 'UNIT PRICE', 'align' => 'right', 'x' => 422.0],
                ['label' => 'PPN', 'align' => 'right', 'x' => 464.0],
                ['label' => 'LINE TOTAL', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
            ],
            $lineData['rows'],
            198.0,
            135.0,
            $stream,
            $y,
            static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
        );

        if ($y < 175.0) {
            $flushPage();
            $startPage();
        }
        $y -= 15.0;

        // 5. Notes & Financial Summary
        $noteText = ($po->notes && trim($po->notes) !== '')
            ? trim($po->notes)
            : 'No additional notes. Please attach original invoice and delivery order upon goods receipt.';

        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: $cards['right_x'],
            summaryWidth: $colWidth,
            notesTitle: 'NOTES & DELIVERY INSTRUCTIONS',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $innerMaxWidth),
            summaryRows: [
                ['label' => 'Subtotal', 'value' => $this->pdf->formatIdr($lineData['subtotal']), 'color' => '0.12 0.15 0.20'],
                ['label' => 'PPN / Tax', 'value' => $this->pdf->formatIdr($lineData['tax_amount']), 'color' => '0.12 0.15 0.20'],
            ],
            grandLabel: 'GRAND TOTAL',
            grandValue: $this->pdf->formatIdr($lineData['total_amount']),
        );
        $stream .= $midCards['stream'];

        // 6. Framed Signature Cards
        $sigRow = $this->pdf->drawSignatureCardsRow(
            cards: $this->dataBuilder->buildSignatureCards($po, $infoCards['approver_label'], $timezone),
            desiredTopY: $midCards['bottom_y'] - 15.0,
            y: $y,
            continuationHeader: $po->po_number.' (Authorization & Signatures)',
            onPageBreak: static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
            pageImages: $pageImages,
        );
        $stream .= $sigRow['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Official Purchase Order '.$po->po_number);

        return $this->pdf->compilePdf($pages);
    }
}
