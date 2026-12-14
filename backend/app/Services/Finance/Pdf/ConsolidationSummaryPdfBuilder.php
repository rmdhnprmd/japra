<?php

declare(strict_types=1);

namespace App\Services\Finance\Pdf;

use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;

/**
 * Renders an A4 PDF Summary Report for Inter-branch Consolidation.
 */
final class ConsolidationSummaryPdfBuilder
{
    public function __construct(
        private readonly FinancePdfSupport $support,
    ) {}

    /**
     * @param  array<string, mixed>  $report
     */
    public function generate(Tenant $tenant, array $report): string
    {
        $pdf = $this->support->pdf();
        $brand = $this->support->brandResolver()->resolve($tenant, null, null);
        $brand['branch_name'] = 'All Branches (Consolidated)';
        $brand['branch_code'] = null;
        $timezone = A4PdfHelper::resolveWorkspaceTimezone(null, $tenant->default_timezone);

        $currency = strtoupper((string) ($report['presentation_currency'] ?? 'IDR'));
        $rate = (float) ($report['idr_per_presentation_unit'] ?? 1.0);
        $branchCount = (int) ($report['branch_count'] ?? 0);
        $dateFrom = $report['date_from'] ?? null;
        $dateTo = $report['date_to'] ?? null;
        $periodLabel = ($dateFrom && $dateTo)
            ? $dateFrom.' to '.$dateTo
            : ($dateFrom ? 'From '.$dateFrom : ($dateTo ? 'Up to '.$dateTo : 'All Periods'));

        $summary = is_array($report['consolidated_summary'] ?? null) ? $report['consolidated_summary'] : [];
        $branches = is_array($report['branches'] ?? null) ? $report['branches'] : [];
        $eliminated = is_array($report['eliminated_interbranch_accounts'] ?? null)
            ? $report['eliminated_interbranch_accounts']
            : [];

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = FinancePdfSupport::CONTINUATION_TOP_Y;

        $startPage = function () use (&$stream, &$pageImages, &$y, $pdf): void {
            $pageImages = [];
            $y = FinancePdfSupport::CONTINUATION_TOP_Y;
            $stream = $pdf->beginPageStream();
        };

        $flushPage = function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $stream = '';
                $pageImages = [];
            }
        };

        $startPage();

        $header = $pdf->drawBrandHeader($brand, 'INTER-BRANCH CONSOLIDATION', $y, $pageImages);
        $titleBlock = $pdf->drawDocumentTitleBlock(
            'CONSOLIDATION',
            $currency.' · '.$periodLabel,
            ! empty($summary['trial_balance_is_balanced']) ? 'BALANCED' : 'UNBALANCED',
            ! empty($summary['trial_balance_is_balanced']) ? 'mint' : 'danger',
            $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $strip = $pdf->drawMetadataStrip($y, [
            ['label' => 'CURRENCY', 'value' => $currency, 'mono' => true],
            ['label' => 'RATE (IDR/UNIT)', 'value' => number_format($rate, 2, '.', ','), 'mono' => true],
            ['label' => 'BRANCHES', 'value' => (string) $branchCount, 'mono' => true],
            ['label' => 'GENERATED', 'value' => $this->support->fitMeta($pdf->formatWorkspaceTimestamp(now(), $timezone), false)],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colWidth = ((A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X) - 13.28) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $leftLines = [];
        $pdf->appendWrappedInfoLine($leftLines, 'Total Revenue: '.$this->support->formatCurrency((float) ($summary['total_revenue'] ?? 0.0), $currency), $innerMaxWidth, A4PdfHelper::FONT_MONO_BOLD, 8.6, '0.07 0.09 0.15', 13.5);
        $pdf->appendWrappedInfoLine($leftLines, 'Total COGS: '.$this->support->formatCurrency((float) ($summary['total_cogs'] ?? 0.0), $currency), $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.2);
        $pdf->appendWrappedInfoLine($leftLines, 'Gross Profit: '.$this->support->formatCurrency((float) ($summary['gross_profit'] ?? 0.0), $currency), $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.2);
        $pdf->appendWrappedInfoLine($leftLines, 'Operating Expenses: '.$this->support->formatCurrency((float) ($summary['total_expenses'] ?? 0.0), $currency), $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.2);

        $rightLines = [];
        $netProfit = (float) ($summary['net_profit'] ?? 0.0);
        $pdf->appendWrappedInfoLine($rightLines, 'Consolidated Net Profit: '.$this->support->formatCurrency($netProfit, $currency), $innerMaxWidth, A4PdfHelper::FONT_MONO_BOLD, 8.6, $netProfit < 0 ? '0.60 0.12 0.12' : '0.07 0.42 0.23', 13.5);
        $pdf->appendWrappedInfoLine($rightLines, 'Total Assets: '.$this->support->formatCurrency((float) ($summary['total_assets'] ?? 0.0), $currency), $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.2);
        $pdf->appendWrappedInfoLine($rightLines, 'Total Liabilities: '.$this->support->formatCurrency((float) ($summary['total_liabilities'] ?? 0.0), $currency), $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.2);
        $pdf->appendWrappedInfoLine($rightLines, 'Inter-branch Eliminations: '.count($eliminated).' accounts', $innerMaxWidth);

        $cards = $pdf->drawTwoColumnInfoCards($y, 'CONSOLIDATED P&L', $leftLines, 'CONSOLIDATED POSITION', $rightLines);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $branchRows = [];
        foreach ($branches as $branchRow) {
            if (! is_array($branchRow)) {
                continue;
            }
            $branchRows[] = [
                'title' => (string) ($branchRow['branch_name'] ?? 'Branch'),
                'cells' => [
                    ['x' => 274.0, 'text' => $this->support->formatCompactAmount((float) ($branchRow['revenue'] ?? 0.0), $currency), 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => 342.0, 'text' => $this->support->formatCompactAmount((float) ($branchRow['expenses'] ?? 0.0), $currency), 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => 410.0, 'text' => $this->support->formatCompactAmount((float) ($branchRow['net_profit'] ?? 0.0), $currency), 'font' => A4PdfHelper::FONT_MONO_BOLD],
                    ['x' => 478.0, 'text' => $this->support->formatCompactAmount((float) ($branchRow['total_assets'] ?? 0.0), $currency), 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->support->formatCompactAmount((float) ($branchRow['total_liabilities'] ?? 0.0), $currency), 'font' => A4PdfHelper::FONT_MONO],
                ],
            ];
        }

        if ($branchRows === []) {
            $branchRows[] = [
                'title' => 'No branch breakdown records.',
                'cells' => [
                    ['x' => 274.0, 'text' => '-', 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => 342.0, 'text' => '-', 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => 410.0, 'text' => '-', 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => 478.0, 'text' => '-', 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => '-', 'font' => A4PdfHelper::FONT_MONO],
                ],
            ];
        }

        $branchColumns = [
            ['label' => '#', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
            ['label' => 'BRANCH', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
            ['label' => 'REVENUE', 'align' => 'right', 'x' => 274.0],
            ['label' => 'OPEX', 'align' => 'right', 'x' => 342.0],
            ['label' => 'NET', 'align' => 'right', 'x' => 410.0],
            ['label' => 'ASSETS', 'align' => 'right', 'x' => 478.0],
            ['label' => 'LIAB', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
        ];

        $pdf->drawLineItemsTable(
            'CONSOLIDATION',
            $branchColumns,
            $branchRows,
            135.0,
            FinancePdfSupport::MIN_ROW_BOTTOM_Y,
            $stream,
            $y,
            static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
        );

        if ($eliminated !== []) {
            $y -= 16.0;
            $this->support->ensureSpace($y, 90.0, $flushPage, $startPage, $stream, 'CONSOLIDATION');

            $elimRows = [];
            foreach ($eliminated as $item) {
                if (! is_array($item)) {
                    continue;
                }
                $elimRows[] = [
                    'title' => sprintf('[%s] %s', (string) ($item['coa_code'] ?? '-'), (string) ($item['coa_name'] ?? 'Clearing Account')),
                    'cells' => [
                        ['x' => 452.0, 'text' => $this->support->formatCurrency((float) ($item['debit'] ?? 0.0), $currency), 'font' => A4PdfHelper::FONT_MONO],
                        ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->support->formatCurrency((float) ($item['credit'] ?? 0.0), $currency), 'font' => A4PdfHelper::FONT_MONO],
                    ],
                ];
            }

            $elimColumns = [
                ['label' => '#', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
                ['label' => 'ELIMINATED CLEARING ACCOUNT', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
                ['label' => 'DEBIT', 'align' => 'right', 'x' => 452.0],
                ['label' => 'CREDIT', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
            ];

            $pdf->drawLineItemsTable(
                'CONSOLIDATION',
                $elimColumns,
                $elimRows,
                290.0,
                FinancePdfSupport::MIN_ROW_BOTTOM_Y,
                $stream,
                $y,
                static function () use ($flushPage, $startPage): void {
                    $flushPage();
                    $startPage();
                },
            );
        }

        $flushPage();
        $pdf->stampPageFooters($pages, sprintf('INTER-BRANCH CONSOLIDATION | %s | %s', $currency, $periodLabel));

        return $pdf->compilePdf($pages);
    }
}
