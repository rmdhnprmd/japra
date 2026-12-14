<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\PurchaseRfq;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates an A4 PDF Request for Quotation (RFQ) document with vendor comparison summary.
 */
final class PurchaseRfqPdfGenerator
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

    public function generate(Tenant $tenant, PurchaseRfq $rfq): string
    {
        $rfq->loadMissing(['branch.businessUnit', 'purchaseRequisition', 'creator', 'awardedSupplier', 'lines.product', 'vendors.supplier']);
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($rfq->branch?->timezone, $tenant->default_timezone);
        $brand = $this->brandResolver->resolve($tenant, $rfq->branch?->businessUnit, $rfq->branch);
        $branchLabel = $this->pdf->formatBranchLabel($brand);
        $watermark = match ($rfq->status) {
            'DRAFT' => 'DRAFT',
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

        $header = $this->pdf->drawBrandHeader($brand, 'STRATEGIC SOURCING', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock('REQUEST FOR QUOTATION', $rfq->rfq_number, null, null, $y);
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'RFQ NUMBER', 'value' => $rfq->rfq_number, 'mono' => true],
            ['label' => 'CREATED AT', 'value' => $this->pdf->formatWorkspaceTimestamp($rfq->created_at, $timezone)],
            ['label' => 'DEADLINE', 'value' => $rfq->submission_deadline?->toDateString() ?? '-'],
            ['label' => 'STATUS', 'value' => $this->pdf->formatStatusLabel($rfq->status)],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colGap = 13.28;
        $colWidth = (A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $rfqMetaLines = [];
        $this->pdf->appendWrappedInfoLine($rfqMetaLines, 'Title: '.$rfq->title, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 13.0);
        $this->pdf->appendWrappedInfoLine($rfqMetaLines, 'Branch: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);
        if ($rfq->purchaseRequisition?->pr_number) {
            $this->pdf->appendWrappedInfoLine($rfqMetaLines, 'PR Ref: '.$rfq->purchaseRequisition->pr_number, $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.2, '0.28 0.32 0.38', 12.5);
        }
        $this->pdf->appendWrappedInfoLine($rfqMetaLines, 'Prepared By: '.($rfq->creator?->full_name ?? 'Purchasing Staff'), $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);

        $vendorSummaryLines = [];
        foreach ($rfq->vendors as $v) {
            $totalText = $v->quoted_total !== null ? $this->pdf->formatIdr((float) $v->quoted_total) : 'Pending';
            $leadText = $v->lead_time_days !== null ? " ({$v->lead_time_days}d)" : '';
            $line = ($v->supplier?->name ?? 'Supplier').' - '.$v->quote_status.': '.$totalText.$leadText;
            $color = $v->quote_status === 'AWARDED' ? '0.12 0.45 0.30' : '0.28 0.32 0.38';
            $this->pdf->appendWrappedInfoLine($vendorSummaryLines, $line, $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.2, $color, 12.2);
        }

        $cards = $this->pdf->drawTwoColumnInfoCards($y, 'RFQ OVERVIEW', $rfqMetaLines, 'INVITED VENDORS & QUOTES', $vendorSummaryLines, $colGap);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $rows = [];
        foreach ($rfq->lines as $line) {
            $qty = (float) $line->qty_requested;
            $uom = (string) ($line->product?->base_uom ?? 'PCS');
            $target = $line->target_unit_price !== null ? $this->pdf->formatIdr((float) $line->target_unit_price) : '-';

            $rows[] = [
                'title' => $line->product?->name ?? 'Requested Item',
                'sku' => $line->product?->sku,
                'cells' => [
                    ['x' => 410.0, 'text' => $this->pdf->formatQty($qty).' '.$uom, 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $target, 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                ],
            ];
        }

        $this->pdf->drawLineItemsTable(
            $rfq->rfq_number,
            [
                ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
                ['label' => 'PRODUCT / SPECIFICATION', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
                ['label' => 'QTY', 'align' => 'right', 'x' => 410.0],
                ['label' => 'TARGET UNIT PRICE', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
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

        $noteText = ($rfq->notes && trim($rfq->notes) !== '') ? trim($rfq->notes) : 'Request for competitive supplier quotation.';
        $awardValue = $rfq->awardedSupplier?->name ?? 'Pending Award';
        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: $cards['right_x'],
            summaryWidth: $colWidth,
            notesTitle: 'RFQ TERMS & NOTES',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $innerMaxWidth),
            summaryRows: [
                ['label' => 'Vendors Invited', 'value' => (string) $rfq->vendors->count(), 'color' => '0.12 0.15 0.20'],
                ['label' => 'Awarded To', 'value' => $awardValue, 'color' => '0.12 0.45 0.30'],
            ],
            grandLabel: 'STATUS',
            grandValue: $this->pdf->formatStatusLabel($rfq->status),
        );
        $stream .= $midCards['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | RFQ '.$rfq->rfq_number);

        return $this->pdf->compilePdf($pages);
    }
}
