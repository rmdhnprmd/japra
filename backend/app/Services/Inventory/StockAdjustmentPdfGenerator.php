<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\ApprovalItem;
use App\Models\StockAdjustment;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates an A4 PDF Stock Adjustment / Write-Off Voucher.
 */
final class StockAdjustmentPdfGenerator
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

    public function generate(Tenant $tenant, StockAdjustment $adjustment): string
    {
        $adjustment->loadMissing([
            'branch.businessUnit',
            'creator',
            'approver',
            'lines.product',
        ]);

        $timezone = A4PdfHelper::resolveWorkspaceTimezone($adjustment->branch?->timezone, $tenant->default_timezone);
        $brand = $this->brandResolver->resolve($tenant, $adjustment->branch?->businessUnit, $adjustment->branch);
        $branchLabel = $this->pdf->formatBranchLabel($brand);
        $watermark = $adjustment->status === 'CANCELLED' ? 'CANCELLED' : null;

        $approverName = $adjustment->approver?->full_name;
        if ($approverName === null && $adjustment->status === 'APPROVED') {
            $decided = ApprovalItem::query()
                ->with('decider:id,full_name')
                ->where('tenant_id', $adjustment->tenant_id)
                ->where('subject_type', 'STOCK_ADJUSTMENT')
                ->where('subject_id', $adjustment->id)
                ->whereNotNull('decided_at')
                ->orderByDesc('decided_at')
                ->first();
            $approverName = $decided?->decider?->full_name;
        }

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

        $header = $this->pdf->drawBrandHeader($brand, 'INVENTORY ADJUSTMENT', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock('STOCK ADJUSTMENT VOUCHER', $adjustment->adjustment_number, null, null, $y);
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'ADJUSTMENT NO', 'value' => $adjustment->adjustment_number, 'mono' => true],
            ['label' => 'DATE', 'value' => $adjustment->adjustment_date?->toDateString() ?? '-'],
            ['label' => 'REASON CODE', 'value' => str_replace('_', ' ', (string) $adjustment->reason_code)],
            ['label' => 'STATUS', 'value' => $this->pdf->formatStatusLabel((string) $adjustment->status)],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colGap = 13.28;
        $colWidth = (A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $rows = [];
        $totalQtyDelta = 0.0;
        $totalValueImpact = 0.0;

        foreach ($adjustment->lines as $line) {
            $qtyDelta = (float) $line->qty_delta;
            $unitCost = (float) $line->unit_cost;
            $valueImpact = (float) $line->value_impact;

            $totalQtyDelta += $qtyDelta;
            $totalValueImpact += $valueImpact;

            $uom = trim((string) ($line->product?->base_uom ?? 'PCS'));
            $prefix = $qtyDelta > 0 ? '+' : '';
            $color = $qtyDelta > 0 ? '0.12 0.45 0.30' : '0.72 0.16 0.16';

            $rows[] = [
                'title' => trim((string) ($line->product?->name ?? 'Product')),
                'sku' => trim((string) ($line->product?->sku ?? '')).' ('.$uom.')',
                'cells' => [
                    ['x' => 350.0, 'text' => $prefix.$this->pdf->formatQty($qtyDelta), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.2, 'color' => $color],
                    ['x' => 448.0, 'text' => $this->pdf->formatIdr($unitCost), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => ($valueImpact > 0 ? '+' : '').$this->pdf->formatIdr($valueImpact), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.2, 'color' => $color],
                ],
            ];
        }

        $branchLines = [];
        $this->pdf->appendWrappedInfoLine($branchLines, $branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 13.0);
        if ($adjustment->branch?->businessUnit?->name) {
            $this->pdf->appendWrappedInfoLine($branchLines, 'Unit: '.$adjustment->branch->businessUnit->name, $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);
        }
        $this->pdf->appendWrappedInfoLine($branchLines, 'Prepared By: '.($adjustment->creator?->full_name ?? 'Warehouse Staff'), $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);

        $approvalLines = [];
        $this->pdf->appendWrappedInfoLine($approvalLines, 'Approved By: '.($approverName ?? 'Pending Approval'), $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.0, '0.07 0.09 0.15', 13.0);
        $this->pdf->appendWrappedInfoLine($approvalLines, 'Reason: '.str_replace('_', ' ', (string) $adjustment->reason_code), $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);
        $this->pdf->appendWrappedInfoLine($approvalLines, 'Total Value Impact: '.$this->pdf->formatIdr($totalValueImpact), $innerMaxWidth, A4PdfHelper::FONT_MONO_BOLD, 8.4, '0.18 0.21 0.27', 12.5);

        $cards = $this->pdf->drawTwoColumnInfoCards($y, 'BRANCH & PREPARER', $branchLines, 'APPROVAL & IMPACT SUMMARY', $approvalLines, $colGap);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $this->pdf->drawLineItemsTable(
            $adjustment->adjustment_number,
            [
                ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
                ['label' => 'SKU / PRODUCT', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
                ['label' => 'QTY DELTA', 'align' => 'right', 'x' => 350.0],
                ['label' => 'UNIT COST', 'align' => 'right', 'x' => 448.0],
                ['label' => 'VALUE IMPACT', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
            ],
            $rows,
            180.0,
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

        $noteText = ($adjustment->notes && trim($adjustment->notes) !== '')
            ? trim($adjustment->notes)
            : 'Perpetual stock adjustment voucher posted through governed maker-checker approval.';

        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: $cards['right_x'],
            summaryWidth: $colWidth,
            notesTitle: 'ADJUSTMENT NOTES',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $innerMaxWidth),
            summaryRows: [
                ['label' => 'Total SKUs', 'value' => (string) $adjustment->lines->count(), 'color' => '0.12 0.15 0.20'],
                ['label' => 'Net Qty Delta', 'value' => ($totalQtyDelta > 0 ? '+' : '').$this->pdf->formatQty($totalQtyDelta), 'color' => $totalQtyDelta < 0 ? '0.72 0.16 0.16' : '0.12 0.45 0.30'],
            ],
            grandLabel: 'NET VALUE IMPACT',
            grandValue: ($totalValueImpact > 0 ? '+' : '').$this->pdf->formatIdr($totalValueImpact),
        );
        $stream .= $midCards['stream'];

        $sigRow = $this->pdf->drawSignatureCardsRow(
            cards: [
                [
                    'title' => 'PREPARED BY',
                    'signer' => $adjustment->creator?->full_name ?? 'Warehouse Staff',
                    'caption' => $adjustment->created_at
                        ? 'Created | '.$this->pdf->formatWorkspaceTimestamp($adjustment->created_at, $timezone)
                        : 'Adjustment Maker',
                    'image' => null,
                    'image_key' => null,
                ],
                [
                    'title' => 'APPROVED BY',
                    'signer' => $approverName ?? 'Pending Approval',
                    'caption' => $adjustment->approved_at
                        ? 'Approved | '.$this->pdf->formatWorkspaceTimestamp($adjustment->approved_at, $timezone)
                        : 'Approval Workflow',
                    'image' => null,
                    'image_key' => null,
                ],
            ],
            desiredTopY: $midCards['bottom_y'] - 15.0,
            y: $y,
            continuationHeader: $adjustment->adjustment_number.' (Signatures)',
            onPageBreak: static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
            pageImages: $pageImages,
        );
        $stream .= $sigRow['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Stock Adjustment '.$adjustment->adjustment_number);

        return $this->pdf->compilePdf($pages);
    }
}
