<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates an A4 PDF Inventory Valuation & GL Reconciliation Report.
 */
final class InventoryValuationPdfGenerator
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
     * @param  array<string, mixed>  $report
     */
    public function generate(Tenant $tenant, ?Branch $branch, array $report): string
    {
        $brand = $this->brandResolver->resolve($tenant, $branch?->businessUnit, $branch);
        $asOfDate = (string) ($report['as_of_date'] ?? now()->toDateString());
        $summary = is_array($report['summary'] ?? null) ? $report['summary'] : [];
        $items = is_array($report['data'] ?? null) ? $report['data'] : [];

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 788.0;

        $startPage = function () use (&$stream, &$pageImages, &$y): void {
            $pageImages = [];
            $y = 788.0;
            $stream = $this->pdf->beginPageStream();
        };
        $flushPage = function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $stream = '';
                $pageImages = [];
            }
        };

        $startPage();

        $header = $this->pdf->drawBrandHeader($brand, 'INVENTORY VALUATION', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock('VALUATION REPORT', 'AS OF '.$asOfDate, null, null, $y);
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $isReconciled = (bool) ($summary['is_reconciled'] ?? false);
        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'AS-OF DATE', 'value' => $asOfDate, 'mono' => true],
            ['label' => 'BRANCH SCOPE', 'value' => (string) ($report['branch_name'] ?? 'All Branches')],
            ['label' => 'GL (COA 1130)', 'value' => $this->pdf->formatIdr((float) ($summary['gl_inventory_balance'] ?? 0)), 'mono' => true],
            ['label' => 'RECONCILIATION', 'value' => $isReconciled ? 'RECONCILED' : 'VARIANCE DETECTED'],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $rows = [];
        foreach ($items as $item) {
            $uom = trim((string) ($item['base_uom'] ?? 'PCS'));
            $rows[] = [
                'title' => trim((string) ($item['product_name'] ?? 'Product')),
                'sku' => trim((string) ($item['sku'] ?? '')).' · '.($item['branch_name'] ?? 'Branch').' ('.$uom.')',
                'cells' => [
                    ['x' => 365.0, 'text' => $this->pdf->formatQty((float) ($item['qty_on_hand'] ?? 0)), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => 450.0, 'text' => $this->pdf->formatIdr((float) ($item['avg_unit_cost'] ?? 0)), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr((float) ($item['total_value'] ?? 0)), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.2, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        $this->pdf->drawLineItemsTable(
            'VAL-'.$asOfDate,
            [
                ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
                ['label' => 'SKU / PRODUCT / BRANCH', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
                ['label' => 'ON HAND', 'align' => 'right', 'x' => 365.0],
                ['label' => 'AVG COST', 'align' => 'right', 'x' => 450.0],
                ['label' => 'TOTAL VALUE', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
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

        if ($y < 145.0) {
            $flushPage();
            $startPage();
        }
        $y -= 15.0;

        $colGap = 13.28;
        $colWidth = (A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;
        $variance = (float) ($summary['variance'] ?? 0.0);

        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: A4PdfHelper::MARGIN_X + $colWidth + $colGap,
            summaryWidth: $colWidth,
            notesTitle: 'PSAK 202 VALUATION BASIS',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth(
                'Computed using per-branch Moving Average Cost reconciled against posted General Ledger entries on COA 1130 (Inventory).',
                A4PdfHelper::FONT_SANS,
                8.5,
                $innerMaxWidth,
            ),
            summaryRows: [
                ['label' => 'Total On-Hand Qty', 'value' => $this->pdf->formatQty((float) ($summary['total_qty'] ?? 0)), 'color' => '0.12 0.15 0.20'],
                ['label' => 'GL COA 1130 Balance', 'value' => $this->pdf->formatIdr((float) ($summary['gl_inventory_balance'] ?? 0)), 'color' => '0.12 0.15 0.20'],
                ['label' => 'Subledger Variance', 'value' => $this->pdf->formatIdr($variance), 'color' => abs($variance) < 0.01 ? '0.12 0.45 0.30' : '0.72 0.16 0.16'],
            ],
            grandLabel: 'SUBLEDGER VALUATION',
            grandValue: $this->pdf->formatIdr((float) ($summary['subledger_total'] ?? 0)),
        );
        $stream .= $midCards['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Inventory Valuation As of '.$asOfDate);

        return $this->pdf->compilePdf($pages);
    }
}
