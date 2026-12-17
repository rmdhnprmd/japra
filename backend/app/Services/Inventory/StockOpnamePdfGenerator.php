<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\ApprovalItem;
use App\Models\StockOpname;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates an A4 PDF Stock Opname Report with system snapshot, physical counts, and adjustment variances.
 */
final class StockOpnamePdfGenerator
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

    public function generate(Tenant $tenant, StockOpname $opname): string
    {
        $opname->loadMissing([
            'branch.businessUnit',
            'creator',
            'approver',
            'lines.product',
        ]);

        $timezone = A4PdfHelper::resolveWorkspaceTimezone($opname->branch?->timezone, $tenant->default_timezone);
        $brand = $this->brandResolver->resolve($tenant, $opname->branch?->businessUnit, $opname->branch);
        $branchLabel = $this->pdf->formatBranchLabel($brand);

        $watermark = match ($opname->status) {
            'CANCELLED' => 'CANCELLED',
            'REJECTED' => 'REJECTED',
            default => null,
        };

        $approverName = $opname->approver?->full_name;
        if ($approverName === null && in_array($opname->status, ['APPROVED', 'REJECTED'], true)) {
            $decided = ApprovalItem::query()
                ->with('decider:id,full_name')
                ->where('tenant_id', $opname->tenant_id)
                ->where('subject_type', 'STOCK_OPNAME')
                ->where('subject_id', $opname->id)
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

        $header = $this->pdf->drawBrandHeader($brand, 'INVENTORY AUDIT', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock('STOCK OPNAME REPORT', $opname->opname_number, null, null, $y);
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'OPNAME NO', 'value' => $opname->opname_number, 'mono' => true],
            ['label' => 'STARTED AT', 'value' => $this->pdf->formatWorkspaceTimestamp($opname->started_at ?? $opname->created_at, $timezone)],
            ['label' => 'SUBMITTED AT', 'value' => $this->pdf->formatWorkspaceTimestamp($opname->submitted_at, $timezone)],
            ['label' => 'STATUS', 'value' => $this->pdf->formatStatusLabel((string) $opname->status)],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colGap = 13.28;
        $colWidth = (A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $rows = [];
        $totalSystemQty = 0.0;
        $totalCountedQty = 0.0;
        $totalVarianceQty = 0.0;
        $netVarianceValue = 0.0;

        foreach ($opname->lines as $line) {
            $systemQty = (float) $line->counted_at_snapshot_qty;
            $countedQty = (float) $line->counted_qty;
            $varianceQty = (float) $line->adjustment_variance;
            $unitCost = (float) $line->unit_cost_snapshot;
            $varianceValue = round($varianceQty * $unitCost, 2);

            $totalSystemQty += $systemQty;
            $totalCountedQty += $countedQty;
            $totalVarianceQty += $varianceQty;
            $netVarianceValue += $varianceValue;

            $uom = trim((string) ($line->product?->base_uom ?? 'PCS'));
            $varPrefix = $varianceQty > 0 ? '+' : '';
            $varColor = $varianceQty > 0
                ? '0.12 0.45 0.30'
                : ($varianceQty < 0 ? '0.72 0.16 0.16' : '0.35 0.39 0.46');

            $rows[] = [
                'title' => trim((string) ($line->product?->name ?? 'Product')),
                'sku' => trim((string) ($line->product?->sku ?? '')).' ('.$uom.')',
                'cells' => [
                    ['x' => 300.0, 'text' => $this->pdf->formatQty($systemQty), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => 355.0, 'text' => $this->pdf->formatQty($countedQty), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => '0.07 0.09 0.15'],
                    ['x' => 408.0, 'text' => $varPrefix.$this->pdf->formatQty($varianceQty), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => $varColor],
                    ['x' => 474.0, 'text' => $this->pdf->formatIdr($unitCost), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr($varianceValue), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.2, 'color' => $varColor],
                ],
            ];
        }

        $auditLines = [];
        $this->pdf->appendWrappedInfoLine($auditLines, $branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 13.0);
        if ($opname->branch?->businessUnit?->name) {
            $this->pdf->appendWrappedInfoLine($auditLines, 'Unit: '.$opname->branch->businessUnit->name, $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);
        }
        $this->pdf->appendWrappedInfoLine($auditLines, 'Auditor: '.($opname->creator?->full_name ?? 'Warehouse Staff'), $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);

        $approvalLines = [];
        $this->pdf->appendWrappedInfoLine($approvalLines, 'Approved By: '.($approverName ?? 'Pending Approval'), $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.0, '0.07 0.09 0.15', 13.0);
        $this->pdf->appendWrappedInfoLine($approvalLines, 'Total SKUs Counted: '.$opname->lines->count(), $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);
        $this->pdf->appendWrappedInfoLine($approvalLines, 'Net Variance Value: '.$this->pdf->formatIdr($netVarianceValue), $innerMaxWidth, A4PdfHelper::FONT_MONO_BOLD, 8.4, '0.18 0.21 0.27', 12.5);

        $cards = $this->pdf->drawTwoColumnInfoCards($y, 'BRANCH & AUDIT DETAILS', $auditLines, 'APPROVAL & VARIANCE SUMMARY', $approvalLines, $colGap);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $this->pdf->drawLineItemsTable(
            $opname->opname_number,
            [
                ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
                ['label' => 'SKU / PRODUCT', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
                ['label' => 'SYSTEM', 'align' => 'right', 'x' => 300.0],
                ['label' => 'COUNTED', 'align' => 'right', 'x' => 355.0],
                ['label' => 'VAR', 'align' => 'right', 'x' => 408.0],
                ['label' => 'UNIT COST', 'align' => 'right', 'x' => 474.0],
                ['label' => 'VAR VALUE', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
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

        $noteText = ($opname->notes && trim($opname->notes) !== '')
            ? trim($opname->notes)
            : 'Physical stock count snapshot reconciled against perpetual inventory ledger prior to GL posting.';

        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: $cards['right_x'],
            summaryWidth: $colWidth,
            notesTitle: 'OPNAME NOTES',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $innerMaxWidth),
            summaryRows: [
                ['label' => 'System Snapshot Qty', 'value' => $this->pdf->formatQty($totalSystemQty), 'color' => '0.12 0.15 0.20'],
                ['label' => 'Physical Counted Qty', 'value' => $this->pdf->formatQty($totalCountedQty), 'color' => '0.12 0.15 0.20'],
                ['label' => 'Net Variance Qty', 'value' => ($totalVarianceQty > 0 ? '+' : '').$this->pdf->formatQty($totalVarianceQty), 'color' => $totalVarianceQty < 0 ? '0.72 0.16 0.16' : '0.12 0.45 0.30'],
            ],
            grandLabel: 'NET VARIANCE VALUE',
            grandValue: $this->pdf->formatIdr($netVarianceValue),
        );
        $stream .= $midCards['stream'];

        $sigRow = $this->pdf->drawSignatureCardsRow(
            cards: [
                [
                    'title' => 'AUDITOR / COUNTED BY',
                    'signer' => $opname->creator?->full_name ?? 'Warehouse Staff',
                    'caption' => $opname->started_at
                        ? 'Started | '.$this->pdf->formatWorkspaceTimestamp($opname->started_at, $timezone)
                        : 'Physical Count',
                    'image' => null,
                    'image_key' => null,
                ],
                [
                    'title' => 'APPROVED BY',
                    'signer' => $approverName ?? 'Pending Approval',
                    'caption' => $opname->submitted_at
                        ? 'Submitted | '.$this->pdf->formatWorkspaceTimestamp($opname->submitted_at, $timezone)
                        : 'Approval Workflow',
                    'image' => null,
                    'image_key' => null,
                ],
            ],
            desiredTopY: $midCards['bottom_y'] - 15.0,
            y: $y,
            continuationHeader: $opname->opname_number.' (Signatures)',
            onPageBreak: static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
            pageImages: $pageImages,
        );
        $stream .= $sigRow['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Stock Opname Report '.$opname->opname_number);

        return $this->pdf->compilePdf($pages);
    }
}
