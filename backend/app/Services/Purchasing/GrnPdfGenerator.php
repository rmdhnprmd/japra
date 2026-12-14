<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\GoodsReceivedNote;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates an A4 PDF Goods Received Note (GRN) inspection & receiving slip.
 */
final class GrnPdfGenerator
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

    public function generate(Tenant $tenant, GoodsReceivedNote $grn): string
    {
        $grn->loadMissing(['branch.businessUnit', 'purchaseOrder.supplier', 'receiver', 'reverser', 'lines.product']);
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($grn->branch?->timezone, $tenant->default_timezone);
        $brand = $this->brandResolver->resolve($tenant, $grn->branch?->businessUnit, $grn->branch);
        $branchLabel = $this->pdf->formatBranchLabel($brand);
        $watermark = $grn->status === 'REVERSED' ? 'REVERSED' : null;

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

        $header = $this->pdf->drawBrandHeader($brand, 'WAREHOUSE RECEIVING', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock('GOODS RECEIVED NOTE', $grn->grn_number, null, null, $y);
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'GRN NUMBER', 'value' => $grn->grn_number, 'mono' => true],
            ['label' => 'RECEIVED AT', 'value' => $this->pdf->formatWorkspaceTimestamp($grn->received_at, $timezone)],
            ['label' => 'PO REFERENCE', 'value' => $grn->purchaseOrder?->po_number ?? '-', 'mono' => true],
            ['label' => 'STATUS', 'value' => $this->pdf->formatStatusLabel($grn->status)],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colGap = 13.28;
        $colWidth = (A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;
        $supplier = $grn->purchaseOrder?->supplier;

        $supplierLines = $this->pdf->buildPartyContactLines(
            name: $supplier?->name,
            code: $supplier?->code,
            address: null,
            email: $supplier?->contact_email,
            phone: $supplier?->phone_number,
            npwp: $supplier?->tax_id_npwp,
            maxWidth: $innerMaxWidth,
            fallbackName: 'Supplier',
            includeAddress: false,
            picName: $supplier?->pic_name,
        );

        $receivingLines = [];
        $this->pdf->appendWrappedInfoLine($receivingLines, 'Warehouse: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 13.0);
        if ($grn->vendor_delivery_no) {
            $this->pdf->appendWrappedInfoLine($receivingLines, 'Surat Jalan / DO: '.$grn->vendor_delivery_no, $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.2, '0.28 0.32 0.38', 12.5);
        }
        $this->pdf->appendWrappedInfoLine($receivingLines, 'Received By: '.($grn->receiver?->full_name ?? 'Warehouse Staff'), $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.6, '0.28 0.32 0.38', 12.5);
        if ($grn->status === 'REVERSED' && $grn->reversal_reason) {
            $this->pdf->appendWrappedInfoLine($receivingLines, 'Reversed: '.$grn->reversal_reason, $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.2, '0.72 0.16 0.16', 12.5);
        }

        $cards = $this->pdf->drawTwoColumnInfoCards($y, 'SUPPLIER', $supplierLines, 'RECEIVING DETAILS', $receivingLines, $colGap);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $rows = [];
        $totalAccepted = 0.0;
        $totalDamaged = 0.0;
        $totalValue = 0.0;

        foreach ($grn->lines as $line) {
            $accepted = (float) $line->received_qty;
            $damaged = (float) $line->damaged_qty;
            $unitCost = (float) $line->unit_cost;
            $lineTotal = (float) $line->line_total;
            $totalAccepted += $accepted;
            $totalDamaged += $damaged;
            $totalValue += $lineTotal;

            $rows[] = [
                'title' => trim((string) ($line->product?->name ?? 'Product')),
                'sku' => $line->product?->sku,
                'cells' => [
                    ['x' => 332.0, 'text' => $this->pdf->formatQty($accepted).' '.$line->uom_name, 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => '0.12 0.45 0.30'],
                    ['x' => 395.0, 'text' => $this->pdf->formatQty($damaged), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => $damaged > 0 ? '0.72 0.35 0.10' : '0.35 0.39 0.46'],
                    ['x' => 468.0, 'text' => $this->pdf->formatIdr($unitCost), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr($lineTotal), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.2, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        $this->pdf->drawLineItemsTable(
            $grn->grn_number,
            [
                ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
                ['label' => 'SKU / ITEM DESCRIPTION', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
                ['label' => 'ACCEPTED', 'align' => 'right', 'x' => 332.0],
                ['label' => 'DMG', 'align' => 'right', 'x' => 395.0],
                ['label' => 'UNIT COST', 'align' => 'right', 'x' => 468.0],
                ['label' => 'LINE VALUE', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
            ],
            $rows,
            195.0,
            135.0,
            $stream,
            $y,
            static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
        );

        if ($y < 165.0) {
            $flushPage();
            $startPage();
        }
        $y -= 15.0;

        $noteText = ($grn->notes && trim($grn->notes) !== '')
            ? trim($grn->notes)
            : 'Physical stock quantities verified against Purchase Order receiving tolerance.';

        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: $cards['right_x'],
            summaryWidth: $colWidth,
            notesTitle: 'INSPECTION NOTES',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $innerMaxWidth),
            summaryRows: [
                ['label' => 'Accepted Qty', 'value' => $this->pdf->formatQty($totalAccepted), 'color' => '0.12 0.15 0.20'],
                ['label' => 'Damaged Qty', 'value' => $this->pdf->formatQty($totalDamaged), 'color' => '0.35 0.39 0.46'],
            ],
            grandLabel: 'RECEIPT VALUE',
            grandValue: $this->pdf->formatIdr($totalValue),
        );
        $stream .= $midCards['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Goods Received Note '.$grn->grn_number);

        return $this->pdf->compilePdf($pages);
    }
}
