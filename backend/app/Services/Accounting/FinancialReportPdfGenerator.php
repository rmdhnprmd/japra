<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;
use DateTimeImmutable;

/**
 * Generates self-contained A4 PDF financial statements (Trial Balance, Profit & Loss,
 * and Balance Sheet) with corporate brand header, scope/period metadata, KPI summary,
 * and multi-page account tables.
 */
final class FinancialReportPdfGenerator
{
    private const MIN_ROW_BOTTOM_Y = 58.0;

    private const CONTINUATION_TOP_Y = 788.0;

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
    public function generateTrialBalance(
        Tenant $tenant,
        ?Branch $branch,
        array $report,
        ?string $dateFrom = null,
        ?string $dateTo = null,
    ): string {
        $periodLabel = $this->formatRangePeriodLabel($dateFrom, $dateTo);
        $totals = is_array($report['totals'] ?? null) ? $report['totals'] : [];
        $debitTotal = (float) ($totals['debit'] ?? 0.0);
        $creditTotal = (float) ($totals['credit'] ?? 0.0);
        $variance = $debitTotal - $creditTotal;
        $isBalanced = (bool) ($totals['is_balanced'] ?? (abs($variance) < 0.01));
        $rows = is_array($report['rows'] ?? null) ? $report['rows'] : [];
        $eliminated = is_array($report['eliminated_interbranch_accounts'] ?? null)
            ? $report['eliminated_interbranch_accounts']
            : [];

        $ctx = $this->initializeDocument(
            tenant: $tenant,
            branch: $branch,
            report: $report,
            reportTitle: 'TRIAL BALANCE',
            periodLabel: $periodLabel,
            eliminatedCount: count($eliminated),
        );

        $stream = $ctx['stream'];
        $pages = $ctx['pages'];
        $y = $ctx['y'];
        $pageImages = $ctx['page_images'];

        $y = $this->drawSummaryStrip($stream, $y, [
            ['label' => 'TOTAL DEBITS', 'value' => $this->formatSignedIdr($debitTotal), 'color' => '0.07 0.09 0.15'],
            ['label' => 'TOTAL CREDITS', 'value' => $this->formatSignedIdr($creditTotal), 'color' => '0.07 0.09 0.15'],
            [
                'label' => 'NET VARIANCE',
                'value' => $this->formatSignedIdr($variance),
                'color' => $isBalanced ? '0.07 0.42 0.23' : '0.60 0.12 0.12',
            ],
            ['label' => 'POSTED ACCOUNTS', 'value' => (string) count($rows), 'color' => '0.16 0.13 0.36'],
        ]);

        $flushPage = static function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $stream = '';
                $pageImages = [];
            }
        };

        $onPageBreak = function () use ($flushPage, &$stream, &$y): void {
            $flushPage();
            $stream = $this->pdf->beginPageStream();
            $y = self::CONTINUATION_TOP_Y;
            $stream .= $this->pdf->text(
                A4PdfHelper::MARGIN_X,
                $y,
                'TRIAL BALANCE (Continued)',
                A4PdfHelper::FONT_SANS_BOLD,
                9.5,
                '0.30 0.33 0.38',
            );
            $y -= 15.0;
        };

        $columns = [
            ['label' => 'CODE', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
            ['label' => 'ACCOUNT NAME', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 76.0],
            ['label' => 'DEBIT', 'align' => 'right', 'x' => 440.0],
            ['label' => 'CREDIT', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
        ];

        $this->drawStatementSectionHeader($stream, $y, 'ACCOUNT BALANCES', count($rows).' '.(count($rows) === 1 ? 'account' : 'accounts'), $onPageBreak);
        $this->drawTableHeaderBar($stream, $y, $columns);

        if ($rows === []) {
            $this->drawEmptyTableRow(
                $stream,
                $y,
                'No posted trial balance entries for the selected scope and period.',
                $onPageBreak,
                $columns,
            );
        } else {
            foreach ($rows as $idx => $row) {
                $code = (string) ($row['code'] ?? '-');
                $name = (string) ($row['name'] ?? '-');
                $debit = (float) ($row['debit'] ?? 0.0);
                $credit = (float) ($row['credit'] ?? 0.0);

                $this->drawAccountTableRow(
                    stream: $stream,
                    y: $y,
                    rowIndex: $idx,
                    code: $code,
                    name: $name,
                    nameX: A4PdfHelper::MARGIN_X + 76.0,
                    nameWrapWidth: 220.0,
                    cells: [
                        [
                            'x' => 440.0,
                            'text' => $this->formatSignedIdr($debit),
                            'color' => abs($debit) > 0.0001 ? '0.07 0.09 0.15' : '0.48 0.52 0.58',
                        ],
                        [
                            'x' => A4PdfHelper::RIGHT_X - 10.0,
                            'text' => $this->formatSignedIdr($credit),
                            'color' => abs($credit) > 0.0001 ? '0.07 0.09 0.15' : '0.48 0.52 0.58',
                        ],
                    ],
                    onPageBreak: $onPageBreak,
                    columns: $columns,
                );
            }
        }

        $this->drawHighlightRowBand(
            stream: $stream,
            y: $y,
            label: 'TOTALS',
            cells: [
                ['x' => 440.0, 'text' => $this->formatSignedIdr($debitTotal)],
                ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->formatSignedIdr($creditTotal)],
            ],
            fillRgb: '0.935 0.932 0.985',
            borderRgb: '0.73 0.76 0.93',
            textRgb: '0.16 0.13 0.36',
            onPageBreak: $onPageBreak,
        );

        $flushPage();
        $branchLabel = (string) ($report['branch_name'] ?? ($branch === null ? 'All Branches (Consolidated)' : 'Main Branch'));
        $this->pdf->stampPageFooters($pages, sprintf('TRIAL BALANCE | %s', $branchLabel));

        return $this->pdf->compilePdf($pages);
    }

    /**
     * @param  array<string, mixed>  $report
     */
    public function generateProfitAndLoss(
        Tenant $tenant,
        ?Branch $branch,
        array $report,
        ?string $dateFrom = null,
        ?string $dateTo = null,
    ): string {
        $periodLabel = $this->formatRangePeriodLabel($dateFrom, $dateTo);
        $sections = is_array($report['sections'] ?? null) ? $report['sections'] : [];
        $summary = is_array($report['summary'] ?? null) ? $report['summary'] : [];

        $revenueRows = is_array($sections['revenue'] ?? null) ? $sections['revenue'] : [];
        $cogsRows = is_array($sections['cogs'] ?? null) ? $sections['cogs'] : [];
        $expenseRows = is_array($sections['expenses'] ?? null) ? $sections['expenses'] : [];

        $totalRevenue = (float) ($summary['total_revenue'] ?? 0.0);
        $totalCogs = (float) ($summary['total_cogs'] ?? 0.0);
        $grossProfit = (float) ($summary['gross_profit'] ?? 0.0);
        $totalExpenses = (float) ($summary['total_expenses'] ?? 0.0);
        $netProfit = (float) ($summary['net_profit'] ?? 0.0);

        $ctx = $this->initializeDocument(
            tenant: $tenant,
            branch: $branch,
            report: $report,
            reportTitle: 'PROFIT & LOSS',
            periodLabel: $periodLabel,
            eliminatedCount: 0,
        );

        $stream = $ctx['stream'];
        $pages = $ctx['pages'];
        $y = $ctx['y'];
        $pageImages = $ctx['page_images'];

        $y = $this->drawSummaryStrip($stream, $y, [
            ['label' => 'REVENUE', 'value' => $this->formatSignedIdr($totalRevenue), 'color' => '0.07 0.09 0.15'],
            ['label' => 'COGS', 'value' => $this->formatSignedIdr($totalCogs), 'color' => '0.28 0.32 0.38'],
            ['label' => 'GROSS PROFIT', 'value' => $this->formatSignedIdr($grossProfit), 'color' => $grossProfit < 0 ? '0.60 0.12 0.12' : '0.07 0.09 0.15'],
            ['label' => 'OPEX', 'value' => $this->formatSignedIdr($totalExpenses), 'color' => '0.28 0.32 0.38'],
            [
                'label' => $netProfit < 0 ? 'NET LOSS' : 'NET PROFIT',
                'value' => $this->formatSignedIdr($netProfit),
                'color' => $netProfit < 0 ? '0.60 0.12 0.12' : ($netProfit > 0 ? '0.07 0.42 0.23' : '0.07 0.09 0.15'),
            ],
        ]);

        $flushPage = static function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $stream = '';
                $pageImages = [];
            }
        };

        $onPageBreak = function () use ($flushPage, &$stream, &$y): void {
            $flushPage();
            $stream = $this->pdf->beginPageStream();
            $y = self::CONTINUATION_TOP_Y;
            $stream .= $this->pdf->text(
                A4PdfHelper::MARGIN_X,
                $y,
                'PROFIT & LOSS (Continued)',
                A4PdfHelper::FONT_SANS_BOLD,
                9.5,
                '0.30 0.33 0.38',
            );
            $y -= 15.0;
        };

        $columns = [
            ['label' => 'CODE', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
            ['label' => 'ACCOUNT NAME', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 76.0],
            ['label' => 'AMOUNT', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
        ];

        $this->drawSingleAmountSection(
            stream: $stream,
            y: $y,
            title: 'REVENUE',
            rows: $revenueRows,
            amountKey: 'amount',
            emptyMessage: 'No revenue accounts posted in this period.',
            totalLabel: 'Total Revenue',
            totalAmount: $totalRevenue,
            columns: $columns,
            onPageBreak: $onPageBreak,
        );

        $y -= 12.0;

        $this->drawSingleAmountSection(
            stream: $stream,
            y: $y,
            title: 'COST OF GOODS SOLD',
            rows: $cogsRows,
            amountKey: 'amount',
            emptyMessage: 'No COGS accounts posted in this period.',
            totalLabel: 'Total Cost of Goods Sold',
            totalAmount: $totalCogs,
            columns: $columns,
            onPageBreak: $onPageBreak,
        );

        $y -= 4.0;
        $this->drawHighlightRowBand(
            stream: $stream,
            y: $y,
            label: 'GROSS PROFIT',
            cells: [['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->formatSignedIdr($grossProfit)]],
            fillRgb: '0.960 0.965 0.978',
            borderRgb: '0.84 0.86 0.91',
            textRgb: $grossProfit < 0 ? '0.60 0.12 0.12' : '0.10 0.12 0.18',
            onPageBreak: $onPageBreak,
        );

        $y -= 12.0;

        $this->drawSingleAmountSection(
            stream: $stream,
            y: $y,
            title: 'OPERATING EXPENSES',
            rows: $expenseRows,
            amountKey: 'amount',
            emptyMessage: 'No operating expense accounts posted in this period.',
            totalLabel: 'Total Operating Expenses',
            totalAmount: $totalExpenses,
            columns: $columns,
            onPageBreak: $onPageBreak,
        );

        $y -= 4.0;
        $this->drawHighlightRowBand(
            stream: $stream,
            y: $y,
            label: 'NET PROFIT / (LOSS)',
            cells: [['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->formatSignedIdr($netProfit)]],
            fillRgb: $netProfit < 0 ? '0.99 0.92 0.92' : '0.935 0.932 0.985',
            borderRgb: $netProfit < 0 ? '0.93 0.70 0.70' : '0.73 0.76 0.93',
            textRgb: $netProfit < 0 ? '0.60 0.12 0.12' : ($netProfit > 0 ? '0.07 0.42 0.23' : '0.16 0.13 0.36'),
            onPageBreak: $onPageBreak,
        );

        $flushPage();
        $branchLabel = (string) ($report['branch_name'] ?? ($branch === null ? 'All Branches (Consolidated)' : 'Main Branch'));
        $this->pdf->stampPageFooters($pages, sprintf('PROFIT & LOSS | %s', $branchLabel));

        return $this->pdf->compilePdf($pages);
    }

    /**
     * @param  array<string, mixed>  $report
     */
    public function generateBalanceSheet(
        Tenant $tenant,
        ?Branch $branch,
        array $report,
        ?string $asOfDate = null,
    ): string {
        $periodLabel = $this->formatAsOfPeriodLabel($asOfDate);
        $sections = is_array($report['sections'] ?? null) ? $report['sections'] : [];
        $summary = is_array($report['summary'] ?? null) ? $report['summary'] : [];
        $eliminated = is_array($report['eliminated_interbranch_accounts'] ?? null)
            ? $report['eliminated_interbranch_accounts']
            : [];

        $assetsRows = is_array($sections['assets'] ?? null) ? $sections['assets'] : [];
        $liabilitiesRows = is_array($sections['liabilities'] ?? null) ? $sections['liabilities'] : [];
        $equityRows = is_array($sections['equity'] ?? null) ? $sections['equity'] : [];

        $totalAssets = (float) ($summary['total_assets'] ?? 0.0);
        $totalLiabilities = (float) ($summary['total_liabilities'] ?? 0.0);
        $totalEquity = (float) ($summary['total_equity'] ?? 0.0);
        $currentNetProfit = (float) ($summary['current_period_net_profit'] ?? 0.0);
        $totalLiabAndEquity = (float) ($summary['total_liabilities_and_equity'] ?? 0.0);

        $ctx = $this->initializeDocument(
            tenant: $tenant,
            branch: $branch,
            report: $report,
            reportTitle: 'BALANCE SHEET',
            periodLabel: $periodLabel,
            eliminatedCount: count($eliminated),
        );

        $stream = $ctx['stream'];
        $pages = $ctx['pages'];
        $y = $ctx['y'];
        $pageImages = $ctx['page_images'];

        $y = $this->drawSummaryStrip($stream, $y, [
            ['label' => 'TOTAL ASSETS', 'value' => $this->formatSignedIdr($totalAssets), 'color' => '0.07 0.09 0.15'],
            ['label' => 'LIABILITIES', 'value' => $this->formatSignedIdr($totalLiabilities), 'color' => '0.28 0.32 0.38'],
            ['label' => 'EQUITY', 'value' => $this->formatSignedIdr($totalEquity), 'color' => '0.28 0.32 0.38'],
            [
                'label' => 'CURRENT PROFIT',
                'value' => $this->formatSignedIdr($currentNetProfit),
                'color' => $currentNetProfit < 0 ? '0.60 0.12 0.12' : ($currentNetProfit > 0 ? '0.07 0.42 0.23' : '0.07 0.09 0.15'),
            ],
            ['label' => 'LIAB. & EQUITY', 'value' => $this->formatSignedIdr($totalLiabAndEquity), 'color' => '0.16 0.13 0.36'],
        ]);

        $flushPage = static function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $stream = '';
                $pageImages = [];
            }
        };

        $onPageBreak = function () use ($flushPage, &$stream, &$y): void {
            $flushPage();
            $stream = $this->pdf->beginPageStream();
            $y = self::CONTINUATION_TOP_Y;
            $stream .= $this->pdf->text(
                A4PdfHelper::MARGIN_X,
                $y,
                'BALANCE SHEET (Continued)',
                A4PdfHelper::FONT_SANS_BOLD,
                9.5,
                '0.30 0.33 0.38',
            );
            $y -= 15.0;
        };

        $columns = [
            ['label' => 'CODE', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
            ['label' => 'ACCOUNT NAME', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 76.0],
            ['label' => 'BALANCE', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
        ];

        $this->drawSingleAmountSection(
            stream: $stream,
            y: $y,
            title: 'ASSETS',
            rows: $assetsRows,
            amountKey: 'balance',
            emptyMessage: 'No asset accounts posted as of this date.',
            totalLabel: 'Total Assets',
            totalAmount: $totalAssets,
            columns: $columns,
            onPageBreak: $onPageBreak,
        );

        $y -= 12.0;

        $this->drawSingleAmountSection(
            stream: $stream,
            y: $y,
            title: 'LIABILITIES',
            rows: $liabilitiesRows,
            amountKey: 'balance',
            emptyMessage: 'No liability accounts posted as of this date.',
            totalLabel: 'Total Liabilities',
            totalAmount: $totalLiabilities,
            columns: $columns,
            onPageBreak: $onPageBreak,
        );

        $y -= 12.0;

        $this->drawSingleAmountSection(
            stream: $stream,
            y: $y,
            title: 'EQUITY',
            rows: $equityRows,
            amountKey: 'balance',
            emptyMessage: 'No equity accounts posted as of this date.',
            totalLabel: 'Total Equity',
            totalAmount: $totalEquity,
            columns: $columns,
            onPageBreak: $onPageBreak,
        );

        $y -= 4.0;
        $this->drawHighlightRowBand(
            stream: $stream,
            y: $y,
            label: 'Current Period Net Profit / (Loss)',
            cells: [['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->formatSignedIdr($currentNetProfit)]],
            fillRgb: '0.976 0.980 0.988',
            borderRgb: '0.85 0.87 0.91',
            textRgb: $currentNetProfit < 0 ? '0.60 0.12 0.12' : ($currentNetProfit > 0 ? '0.07 0.42 0.23' : '0.18 0.21 0.27'),
            onPageBreak: $onPageBreak,
        );

        $y -= 4.0;
        $this->drawHighlightRowBand(
            stream: $stream,
            y: $y,
            label: 'TOTAL LIABILITIES & EQUITY',
            cells: [['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->formatSignedIdr($totalLiabAndEquity)]],
            fillRgb: '0.935 0.932 0.985',
            borderRgb: '0.73 0.76 0.93',
            textRgb: '0.16 0.13 0.36',
            onPageBreak: $onPageBreak,
        );

        $flushPage();
        $branchLabel = (string) ($report['branch_name'] ?? ($branch === null ? 'All Branches (Consolidated)' : 'Main Branch'));
        $this->pdf->stampPageFooters($pages, sprintf('BALANCE SHEET | %s', $branchLabel));

        return $this->pdf->compilePdf($pages);
    }

    public function buildFilename(
        string $reportSlug,
        ?Branch $branch,
        ?string $dateFrom = null,
        ?string $dateTo = null,
        ?string $asOfDate = null,
    ): string {
        $scopeSlug = $branch !== null
            ? (trim((string) ($branch->code ?? '')) !== '' ? trim((string) $branch->code) : trim((string) $branch->name))
            : 'consolidated';

        $periodSlug = 'all-periods';
        if ($asOfDate !== null && trim($asOfDate) !== '') {
            $periodSlug = 'as-of-'.trim($asOfDate);
        } elseif ($dateFrom !== null && trim($dateFrom) !== '' && $dateTo !== null && trim($dateTo) !== '') {
            $periodSlug = trim($dateFrom).'-to-'.trim($dateTo);
        } elseif ($dateFrom !== null && trim($dateFrom) !== '') {
            $periodSlug = 'from-'.trim($dateFrom);
        } elseif ($dateTo !== null && trim($dateTo) !== '') {
            $periodSlug = 'up-to-'.trim($dateTo);
        }

        return A4PdfHelper::sanitizePdfFilename(
            sprintf('%s-%s-%s', $reportSlug, $scopeSlug, $periodSlug),
            $reportSlug,
        );
    }

    /**
     * @param  array<string, mixed>  $report
     * @return array{
     *   stream: string,
     *   pages: list<array{stream: string, images: array<string, array{width: int, height: int, data: string}>}>,
     *   y: float,
     *   page_images: array<string, array{width: int, height: int, data: string}>
     * }
     */
    private function initializeDocument(
        Tenant $tenant,
        ?Branch $branch,
        array $report,
        string $reportTitle,
        string $periodLabel,
        int $eliminatedCount,
    ): array {
        $brand = $this->brandResolver->resolve($tenant, $branch?->businessUnit, $branch);
        $isConsolidated = $branch === null;
        if ($isConsolidated) {
            $brand['branch_name'] = 'All Branches (Consolidated)';
            $brand['branch_code'] = null;
        }

        $timezone = A4PdfHelper::resolveWorkspaceTimezone($branch?->timezone, $tenant->default_timezone);
        $eliminationApplied = (bool) ($report['elimination_applied'] ?? $isConsolidated);

        $pageImages = [];
        $y = 788.0;
        $stream = $this->pdf->beginPageStream();

        $header = $this->pdf->drawBrandHeader($brand, 'FINANCIAL STATEMENT', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock(
            documentTitle: $reportTitle,
            documentNumber: $periodLabel,
            status: null,
            statusTone: null,
            topY: $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];

        $generatedAt = $this->pdf->formatWorkspaceTimestamp(now(), $timezone);
        $generatedY = $titleBlock['bottom_y'] - 5.0;
        $stream .= $this->pdf->textRight(
            A4PdfHelper::RIGHT_X,
            $generatedY,
            'Generated: '.$generatedAt,
            A4PdfHelper::FONT_MONO,
            7.4,
            '0.42 0.46 0.54',
        );
        $y = min($header['bottom_y'], $generatedY - 8.0) - 12.0;

        $stripWidth = A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X;

        if ($eliminationApplied) {
            $noticeText = $eliminatedCount > 0
                ? sprintf(
                    'Consolidation: Automatic inter-branch clearing elimination applied (%d %s eliminated; net in-transit retained if non-zero).',
                    $eliminatedCount,
                    $eliminatedCount === 1 ? 'account' : 'accounts',
                )
                : 'Consolidation: Automatic inter-branch clearing elimination active across all branches.';

            $noticeHeight = 20.0;
            $noticeBottom = $y - $noticeHeight;
            $stream .= $this->pdf->fillAndStrokeRoundedRect(
                A4PdfHelper::MARGIN_X,
                $noticeBottom,
                $stripWidth,
                $noticeHeight,
                4.5,
                '0.945 0.950 0.985',
                '0.78 0.80 0.90',
            );
            $fittedNotice = $this->pdf->fitSingleLine($noticeText, A4PdfHelper::FONT_SANS, 7.8, $stripWidth - 20.0);
            $stream .= $this->pdf->text(
                A4PdfHelper::MARGIN_X + 10.0,
                $noticeBottom + 7.2,
                $fittedNotice,
                A4PdfHelper::FONT_SANS,
                7.8,
                '0.24 0.23 0.56',
            );
            $y = $noticeBottom - 10.0;
        }

        return [
            'stream' => $stream,
            'pages' => [],
            'y' => $y,
            'page_images' => $pageImages,
        ];
    }

    /**
     * @param  list<array{label: string, value: string, color?: string}>  $items
     */
    private function drawSummaryStrip(string &$stream, float $topY, array $items): float
    {
        $stripHeight = 40.0;
        $stripBottom = $topY - $stripHeight;
        $stripWidth = A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X;

        $stream .= $this->pdf->fillAndStrokeRoundedRect(
            A4PdfHelper::MARGIN_X,
            $stripBottom,
            $stripWidth,
            $stripHeight,
            5.5,
            '1.00 1.00 1.00',
            '0.85 0.87 0.91',
        );

        $count = max(1, count($items));
        $cellWidth = $stripWidth / $count;
        $valueFontSize = $count >= 5 ? 7.8 : 8.4;

        foreach ($items as $idx => $item) {
            $cellX = A4PdfHelper::MARGIN_X + ($idx * $cellWidth);
            if ($idx > 0) {
                $stream .= $this->pdf->vline($cellX, $stripBottom + 6.0, $stripBottom + $stripHeight - 6.0, '0.88 0.90 0.93');
            }
            $labelText = $this->pdf->fitSingleLine($item['label'], A4PdfHelper::FONT_MONO_BOLD, 6.2, $cellWidth - 16.0);
            $valueText = $this->pdf->fitSingleLine($item['value'], A4PdfHelper::FONT_MONO_BOLD, $valueFontSize, $cellWidth - 16.0);

            $stream .= $this->pdf->text($cellX + 8.5, $stripBottom + 25.5, $labelText, A4PdfHelper::FONT_MONO_BOLD, 6.2, '0.42 0.46 0.54', 0.35);
            $stream .= $this->pdf->text($cellX + 8.5, $stripBottom + 10.5, $valueText, A4PdfHelper::FONT_MONO_BOLD, $valueFontSize, $item['color'] ?? '0.07 0.09 0.15');
        }

        return $stripBottom - 14.0;
    }

    /**
     * @param  list<array{label: string, align?: 'left'|'right', x: float}>  $columns
     */
    private function drawStatementSectionHeader(
        string &$stream,
        float &$y,
        string $title,
        string $meta,
        callable $onPageBreak,
    ): void {
        if ($y - 68.0 < self::MIN_ROW_BOTTOM_Y) {
            $onPageBreak();
        }

        $stream .= $this->pdf->fillRect(A4PdfHelper::MARGIN_X, $y - 10.5, 3.0, 9.5, '0.39 0.33 0.78');
        $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 8.0, $y - 9.0, $title, A4PdfHelper::FONT_SANS_BOLD, 10.0, '0.07 0.09 0.15');
        $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X, $y - 9.0, $meta, A4PdfHelper::FONT_MONO, 7.6, '0.42 0.46 0.54');
        $y -= 16.0;
    }

    /**
     * @param  list<array{label: string, align?: 'left'|'right', x: float}>  $columns
     */
    private function drawTableHeaderBar(string &$stream, float &$y, array $columns): void
    {
        $barHeight = 23.0;
        $barBottom = $y - $barHeight;
        $stream .= $this->pdf->fillTopRoundedBand(
            A4PdfHelper::MARGIN_X,
            $barBottom,
            A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X,
            $barHeight,
            5.0,
            '0.15 0.14 0.28',
            '0.15 0.14 0.28',
        );

        $baseline = $barBottom + 8.2;
        foreach ($columns as $col) {
            $stream .= ($col['align'] ?? 'right') === 'left'
                ? $this->pdf->text($col['x'], $baseline, $col['label'], A4PdfHelper::FONT_MONO_BOLD, 6.8, '0.96 0.97 1.00', 0.4)
                : $this->pdf->textRight($col['x'], $baseline, $col['label'], A4PdfHelper::FONT_MONO_BOLD, 6.8, '0.96 0.97 1.00', 0.4);
        }

        $y = $barBottom;
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @param  list<array{label: string, align?: 'left'|'right', x: float}>  $columns
     */
    private function drawSingleAmountSection(
        string &$stream,
        float &$y,
        string $title,
        array $rows,
        string $amountKey,
        string $emptyMessage,
        string $totalLabel,
        float $totalAmount,
        array $columns,
        callable $onPageBreak,
    ): void {
        $meta = count($rows).' '.(count($rows) === 1 ? 'account' : 'accounts');
        $this->drawStatementSectionHeader($stream, $y, $title, $meta, $onPageBreak);
        $this->drawTableHeaderBar($stream, $y, $columns);

        if ($rows === []) {
            $this->drawEmptyTableRow($stream, $y, $emptyMessage, $onPageBreak, $columns);
        } else {
            foreach ($rows as $idx => $row) {
                $code = (string) ($row['code'] ?? '-');
                $name = (string) ($row['name'] ?? '-');
                $amount = (float) ($row[$amountKey] ?? 0.0);

                $this->drawAccountTableRow(
                    stream: $stream,
                    y: $y,
                    rowIndex: $idx,
                    code: $code,
                    name: $name,
                    nameX: A4PdfHelper::MARGIN_X + 76.0,
                    nameWrapWidth: 320.0,
                    cells: [
                        [
                            'x' => A4PdfHelper::RIGHT_X - 10.0,
                            'text' => $this->formatSignedIdr($amount),
                            'color' => $amount < 0 ? '0.60 0.12 0.12' : ($amount > 0 ? '0.07 0.09 0.15' : '0.48 0.52 0.58'),
                        ],
                    ],
                    onPageBreak: $onPageBreak,
                    columns: $columns,
                );
            }
        }

        $this->drawHighlightRowBand(
            stream: $stream,
            y: $y,
            label: $totalLabel,
            cells: [['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->formatSignedIdr($totalAmount)]],
            fillRgb: '0.960 0.965 0.978',
            borderRgb: '0.84 0.86 0.91',
            textRgb: '0.10 0.12 0.18',
            onPageBreak: $onPageBreak,
        );
    }

    /**
     * @param  list<array{label: string, align?: 'left'|'right', x: float}>  $columns
     */
    private function drawEmptyTableRow(
        string &$stream,
        float &$y,
        string $message,
        callable $onPageBreak,
        array $columns,
    ): void {
        $rowHeight = 26.0;
        if ($y - $rowHeight < self::MIN_ROW_BOTTOM_Y) {
            $onPageBreak();
            $this->drawTableHeaderBar($stream, $y, $columns);
        }

        $rowBottom = $y - $rowHeight;
        $stream .= $this->pdf->text(
            A4PdfHelper::MARGIN_X + 10.0,
            $rowBottom + 9.5,
            $message,
            A4PdfHelper::FONT_SANS,
            8.2,
            '0.45 0.49 0.56',
        );
        $stream .= $this->pdf->vline(A4PdfHelper::MARGIN_X, $rowBottom, $y, '0.85 0.87 0.91');
        $stream .= $this->pdf->vline(A4PdfHelper::RIGHT_X, $rowBottom, $y, '0.85 0.87 0.91');
        $stream .= $this->pdf->hline(A4PdfHelper::MARGIN_X, A4PdfHelper::RIGHT_X, $rowBottom, '0.85 0.87 0.91');
        $y = $rowBottom;
    }

    /**
     * @param  list<array{x: float, text: string, color?: string}>  $cells
     * @param  list<array{label: string, align?: 'left'|'right', x: float}>  $columns
     */
    private function drawAccountTableRow(
        string &$stream,
        float &$y,
        int $rowIndex,
        string $code,
        string $name,
        float $nameX,
        float $nameWrapWidth,
        array $cells,
        callable $onPageBreak,
        array $columns,
    ): void {
        $wrappedName = $this->pdf->wrapTextByWidth($name, A4PdfHelper::FONT_SANS, 8.4, $nameWrapWidth);
        $lineCount = max(1, count($wrappedName));
        $rowHeight = max(22.0, ($lineCount * 11.5) + 10.5);

        if ($y - $rowHeight < self::MIN_ROW_BOTTOM_Y) {
            $onPageBreak();
            $this->drawTableHeaderBar($stream, $y, $columns);
        }

        $rowBottom = $y - $rowHeight;
        if ($rowIndex % 2 === 1) {
            $stream .= $this->pdf->fillRect(
                A4PdfHelper::MARGIN_X,
                $rowBottom,
                A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X,
                $rowHeight,
                '0.976 0.980 0.988',
            );
        }

        $firstBaseline = $y - 13.8;
        $fittedCode = $this->pdf->fitSingleLine($code, A4PdfHelper::FONT_MONO_BOLD, 7.6, 58.0);
        $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 10.0, $firstBaseline, $fittedCode, A4PdfHelper::FONT_MONO_BOLD, 7.6, '0.24 0.23 0.56');

        $nameY = $firstBaseline;
        foreach ($wrappedName as $chunk) {
            $stream .= $this->pdf->text($nameX, $nameY, $chunk, A4PdfHelper::FONT_SANS, 8.4, '0.10 0.12 0.18');
            $nameY -= 11.5;
        }

        foreach ($cells as $cell) {
            $stream .= $this->pdf->textRight(
                $cell['x'],
                $firstBaseline,
                $cell['text'],
                A4PdfHelper::FONT_MONO,
                7.8,
                $cell['color'] ?? '0.10 0.12 0.18',
            );
        }

        $stream .= $this->pdf->vline(A4PdfHelper::MARGIN_X, $rowBottom, $y, '0.85 0.87 0.91');
        $stream .= $this->pdf->vline(A4PdfHelper::RIGHT_X, $rowBottom, $y, '0.85 0.87 0.91');
        $stream .= $this->pdf->hline(A4PdfHelper::MARGIN_X, A4PdfHelper::RIGHT_X, $rowBottom, '0.88 0.90 0.93');
        $y = $rowBottom;
    }

    /**
     * @param  list<array{x: float, text: string}>  $cells
     */
    private function drawHighlightRowBand(
        string &$stream,
        float &$y,
        string $label,
        array $cells,
        string $fillRgb,
        string $borderRgb,
        string $textRgb,
        callable $onPageBreak,
    ): void {
        $bandHeight = 24.0;
        if ($y - $bandHeight < self::MIN_ROW_BOTTOM_Y) {
            $onPageBreak();
        }

        $bandBottom = $y - $bandHeight;
        $stream .= $this->pdf->fillAndStrokeRect(
            A4PdfHelper::MARGIN_X,
            $bandBottom,
            A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X,
            $bandHeight,
            $fillRgb,
            $borderRgb,
        );

        $baseline = $bandBottom + 8.5;
        $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 10.0, $baseline, $label, A4PdfHelper::FONT_SANS_BOLD, 8.8, $textRgb);
        foreach ($cells as $cell) {
            $stream .= $this->pdf->textRight($cell['x'], $baseline, $cell['text'], A4PdfHelper::FONT_MONO_BOLD, 8.2, $textRgb);
        }

        $y = $bandBottom;
    }

    private function formatSignedIdr(float $amount): string
    {
        if (abs($amount) < 0.005) {
            return 'Rp 0';
        }

        $prefix = $amount < 0 ? '-Rp ' : 'Rp ';

        return $prefix.number_format(abs($amount), 0, ',', '.');
    }

    private function formatRangePeriodLabel(?string $dateFrom, ?string $dateTo): string
    {
        $from = $dateFrom !== null ? trim($dateFrom) : '';
        $to = $dateTo !== null ? trim($dateTo) : '';

        if ($from !== '' && $to !== '') {
            return $this->formatDisplayDate($from).' - '.$this->formatDisplayDate($to);
        }
        if ($from !== '') {
            return 'From '.$this->formatDisplayDate($from);
        }
        if ($to !== '') {
            return 'Up to '.$this->formatDisplayDate($to);
        }

        return 'All Posted Periods';
    }

    private function formatAsOfPeriodLabel(?string $asOfDate): string
    {
        $date = $asOfDate !== null ? trim($asOfDate) : '';

        return $date !== ''
            ? 'As of '.$this->formatDisplayDate($date)
            : 'As of Current Ledger';
    }

    private function formatDisplayDate(string $isoDate): string
    {
        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $isoDate);

        return $parsed instanceof DateTimeImmutable ? $parsed->format('d M Y') : $isoDate;
    }
}
