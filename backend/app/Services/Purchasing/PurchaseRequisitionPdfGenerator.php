<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\PurchaseRequisition;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates an A4 PDF Purchase Requisition document.
 */
final class PurchaseRequisitionPdfGenerator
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

    public function generate(Tenant $tenant, PurchaseRequisition $pr): string
    {
        $pr->loadMissing(['branch.businessUnit', 'requester', 'approver', 'lines.product', 'lines.preferredSupplier']);
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($pr->branch?->timezone, $tenant->default_timezone);
        $brand = $this->brandResolver->resolve($tenant, $pr->branch?->businessUnit, $pr->branch);
        $branchLabel = $this->pdf->formatBranchLabel($brand);
        $watermark = match ($pr->status) {
            'DRAFT' => 'DRAFT',
            'PENDING_APPROVAL' => 'PENDING',
            'CANCELLED' => 'CANCELLED',
            default => null,
        };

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

        $header = $this->pdf->drawBrandHeader($brand, 'INTERNAL PROCUREMENT REQUEST', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock('PURCHASE REQUISITION', $pr->pr_number, null, null, $y);
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'PR NUMBER', 'value' => $pr->pr_number, 'mono' => true],
            ['label' => 'CREATED AT', 'value' => $this->pdf->formatWorkspaceTimestamp($pr->created_at, $timezone)],
            ['label' => 'PRIORITY', 'value' => $this->pdf->formatStatusLabel($pr->priority)],
            ['label' => 'STATUS', 'value' => $this->pdf->formatStatusLabel($pr->status)],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colGap = 13.28;
        $colWidth = (A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $requesterLines = [];
        $this->pdf->appendWrappedInfoLine($requesterLines, 'Requester: '.($pr->requester?->full_name ?? 'Purchasing Staff'), $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 13.0);
        $this->pdf->appendWrappedInfoLine($requesterLines, 'Branch: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);
        if ($pr->department_or_cost_center) {
            $this->pdf->appendWrappedInfoLine($requesterLines, 'Dept / Cost Center: '.$pr->department_or_cost_center, $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);
        }
        if ($pr->needed_by_date) {
            $this->pdf->appendWrappedInfoLine($requesterLines, 'Needed By: '.$pr->needed_by_date->toDateString(), $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.2, '0.28 0.32 0.38', 12.5);
        }

        $justificationLines = [];
        $justText = ($pr->justification && trim($pr->justification) !== '') ? trim($pr->justification) : 'Operational replenishment request.';
        $this->pdf->appendWrappedInfoLine($justificationLines, $justText, $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.18 0.21 0.27', 12.5);
        if ($pr->approver?->full_name) {
            $this->pdf->appendWrappedInfoLine($justificationLines, 'Approved By: '.$pr->approver->full_name, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 8.4, '0.12 0.45 0.30', 12.5);
        }

        $cards = $this->pdf->drawTwoColumnInfoCards($y, 'REQUESTER & BRANCH', $requesterLines, 'BUSINESS JUSTIFICATION', $justificationLines, $colGap);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $rows = [];
        foreach ($pr->lines as $line) {
            $qty = (float) $line->qty_requested;
            $estPrice = (float) $line->estimated_unit_price;
            $estTotal = (float) $line->estimated_line_total;
            $uom = (string) ($line->product?->base_uom ?? 'PCS');

            $rows[] = [
                'title' => $line->product?->name ?? 'Requested Item',
                'sku' => $line->product?->sku,
                'cells' => [
                    ['x' => 338.0, 'text' => $this->pdf->formatQty($qty).' '.$uom, 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => 425.0, 'text' => $this->pdf->formatIdr($estPrice), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr($estTotal), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.2, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        $this->pdf->drawLineItemsTable(
            $pr->pr_number,
            [
                ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
                ['label' => 'PRODUCT / DESCRIPTION', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
                ['label' => 'QTY', 'align' => 'right', 'x' => 338.0],
                ['label' => 'EST. PRICE', 'align' => 'right', 'x' => 425.0],
                ['label' => 'EST. TOTAL', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
            ],
            $rows,
            198.0,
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

        $noteText = ($pr->notes && trim($pr->notes) !== '') ? trim($pr->notes) : 'Internal purchase requisition awaiting sourcing / PO conversion.';
        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: $cards['right_x'],
            summaryWidth: $colWidth,
            notesTitle: 'REQUISITION NOTES',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $innerMaxWidth),
            summaryRows: [
                ['label' => 'Line Count', 'value' => (string) $pr->lines->count(), 'color' => '0.12 0.15 0.20'],
            ],
            grandLabel: 'ESTIMATED TOTAL',
            grandValue: $this->pdf->formatIdr((float) $pr->estimated_total),
        );
        $stream .= $midCards['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Purchase Requisition '.$pr->pr_number);

        return $this->pdf->compilePdf($pages);
    }
}
