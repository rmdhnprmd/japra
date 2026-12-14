<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;
use DateTimeImmutable;

/**
 * Generates self-contained A4 PDF Direct Cash Flow Statements with corporate brand header,
 * summary strip, Operating / Investing / Financing activity sections, and closing cash reconciliation.
 */
final class CashFlowReportPdfGenerator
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
    public function generate(
        Tenant $tenant,
        ?Branch $branch,
        array $report,
        ?string $dateFrom = null,
        ?string $dateTo = null,
    ): string {
        $periodLabel = $this->formatRangePeriodLabel($dateFrom, $dateTo);
        $sections = is_array($report['sections'] ?? null) ? $report['sections'] : [];
        $summary = is_array($report['summary'] ?? null) ? $report['summary'] : [];

        $openingCash = (float) ($summary['opening_cash'] ?? 0.0);
        $operatingNet = (float) ($summary['operating_net'] ?? 0.0);
        $investingNet = (float) ($summary['investing_net'] ?? 0.0);
        $financingNet = (float) ($summary['financing_net'] ?? 0.0);
        $netCashChange = (float) ($summary['net_cash_change'] ?? ($operatingNet + $investingNet + $financingNet));
        $closingCash = (float) ($summary['closing_cash'] ?? ($openingCash + $netCashChange));
        $isReconciled = (bool) ($summary['is_reconciled'] ?? true);

        $brand = $this->brandResolver->resolve($tenant, $branch?->businessUnit, $branch);
        $isConsolidated = $branch === null;
        if ($isConsolidated) {
            $brand['branch_name'] = 'All Branches (Consolidated)';
            $brand['branch_code'] = null;
        }
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($branch?->timezone, $tenant->default_timezone);

        $pageImages = [];
        $pages = [];
        $y = 788.0;
        $stream = $this->pdf->beginPageStream();

        $header = $this->pdf->drawBrandHeader($brand, 'FINANCIAL STATEMENT', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock(
            documentTitle: 'CASH FLOW STATEMENT',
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

        $y = $this->drawSummaryStrip($stream, $y, [
            ['label' => 'OPENING CASH', 'value' => $this->formatSignedIdr($openingCash)],
            ['label' => 'OPERATING', 'value' => $this->formatSignedIdr($operatingNet), 'color' => $operatingNet < 0 ? '0.60 0.12 0.12' : '0.07 0.42 0.23'],
            ['label' => 'INVESTING', 'value' => $this->formatSignedIdr($investingNet)],
            ['label' => 'FINANCING', 'value' => $this->formatSignedIdr($financingNet)],
            ['label' => 'CLOSING CASH', 'value' => $this->formatSignedIdr($closingCash), 'color' => '0.16 0.13 0.36'],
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
                'CASH FLOW STATEMENT (Continued)',
                A4PdfHelper::FONT_SANS_BOLD,
                9.5,
                '0.30 0.33 0.38',
            );
            $y -= 15.0;
        };

        $columns = [
            ['label' => 'CODE', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
            ['label' => 'COUNTERPART ACCOUNT', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 76.0],
            ['label' => 'NET CASH FLOW', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
        ];

        $this->drawActivitySection(
            $stream,
            $y,
            'OPERATING ACTIVITIES',
            is_array($sections['operating'] ?? null) ? $sections['operating'] : [],
            'No operating cash movements recorded in this period.',
            'Net Cash from Operating Activities',
            $operatingNet,
            $columns,
            $onPageBreak,
        );
        $y -= 14.0;

        $this->drawActivitySection(
            $stream,
            $y,
            'INVESTING ACTIVITIES',
            is_array($sections['investing'] ?? null) ? $sections['investing'] : [],
            'No investing cash movements recorded in this period.',
            'Net Cash from Investing Activities',
            $investingNet,
            $columns,
            $onPageBreak,
        );
        $y -= 14.0;

        $this->drawActivitySection(
            $stream,
            $y,
            'FINANCING ACTIVITIES',
            is_array($sections['financing'] ?? null) ? $sections['financing'] : [],
            'No financing cash movements recorded in this period.',
            'Net Cash from Financing Activities',
            $financingNet,
            $columns,
            $onPageBreak,
        );
        $y -= 14.0;

        $this->drawHighlightRowBand(
            stream: $stream,
            y: $y,
            label: 'NET INCREASE / (DECREASE) IN CASH',
            cells: [['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->formatSignedIdr($netCashChange)]],
            fillRgb: '0.945 0.950 0.985',
            borderRgb: '0.78 0.80 0.90',
            textRgb: '0.16 0.13 0.36',
            onPageBreak: $onPageBreak,
        );

        $this->drawHighlightRowBand(
            stream: $stream,
            y: $y,
            label: sprintf('CLOSING CASH BALANCE (%s)', $isReconciled ? 'RECONCILED' : 'CHECK VARIANCE'),
            cells: [['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->formatSignedIdr($closingCash)]],
            fillRgb: $isReconciled ? '0.929 0.973 0.949' : '0.992 0.937 0.937',
            borderRgb: $isReconciled ? '0.67 0.86 0.75' : '0.90 0.65 0.65',
            textRgb: $isReconciled ? '0.07 0.42 0.23' : '0.60 0.12 0.12',
            onPageBreak: $onPageBreak,
        );

        $flushPage();
        $scopeFooter = $isConsolidated ? 'All Branches (Consolidated)' : $this->pdf->formatBranchLabel($brand);
        $this->pdf->stampPageFooters($pages, sprintf('CASH FLOW STATEMENT | %s | %s', $scopeFooter, $periodLabel));

        return $this->pdf->compilePdf($pages);
    }

    public function buildFilename(?Branch $branch, ?string $dateFrom = null, ?string $dateTo = null): string
    {
        $scopeSlug = $branch !== null
            ? (trim((string) ($branch->code ?? '')) !== '' ? trim((string) $branch->code) : trim((string) $branch->name))
            : 'consolidated';

        $periodSlug = 'all-periods';
        if ($dateFrom !== null && trim($dateFrom) !== '' && $dateTo !== null && trim($dateTo) !== '') {
            $periodSlug = trim($dateFrom).'-to-'.trim($dateTo);
        } elseif ($dateFrom !== null && trim($dateFrom) !== '') {
            $periodSlug = 'from-'.trim($dateFrom);
        } elseif ($dateTo !== null && trim($dateTo) !== '') {
            $periodSlug = 'up-to-'.trim($dateTo);
        }

        return A4PdfHelper::sanitizePdfFilename(
            sprintf('cash-flow-%s-%s', $scopeSlug, $periodSlug),
            'cash-flow',
        );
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
        foreach ($items as $idx => $item) {
            $cellX = A4PdfHelper::MARGIN_X + ($idx * $cellWidth);
            if ($idx > 0) {
                $stream .= $this->pdf->vline($cellX, $stripBottom + 6.0, $stripBottom + $stripHeight - 6.0, '0.88 0.90 0.93');
            }
            $labelText = $this->pdf->fitSingleLine($item['label'], A4PdfHelper::FONT_MONO_BOLD, 6.2, $cellWidth - 14.0);
            $valueText = $this->pdf->fitSingleLine($item['value'], A4PdfHelper::FONT_MONO_BOLD, 7.6, $cellWidth - 14.0);
            $stream .= $this->pdf->text($cellX + 7.5, $stripBottom + 25.5, $labelText, A4PdfHelper::FONT_MONO_BOLD, 6.2, '0.42 0.46 0.54', 0.35);
            $stream .= $this->pdf->text($cellX + 7.5, $stripBottom + 10.5, $valueText, A4PdfHelper::FONT_MONO_BOLD, 7.6, $item['color'] ?? '0.07 0.09 0.15');
        }

        return $stripBottom - 14.0;
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @param  list<array{label: string, align?: 'left'|'right', x: float}>  $columns
     */
    private function drawActivitySection(
        string &$stream,
        float &$y,
        string $title,
        array $rows,
        string $emptyMessage,
        string $totalLabel,
        float $totalAmount,
        array $columns,
        callable $onPageBreak,
    ): void {
        if ($y - 68.0 < self::MIN_ROW_BOTTOM_Y) {
            $onPageBreak();
        }

        $meta = count($rows).' '.(count($rows) === 1 ? 'account' : 'accounts');
        $stream .= $this->pdf->fillRect(A4PdfHelper::MARGIN_X, $y - 10.5, 3.0, 9.5, '0.39 0.33 0.78');
        $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 8.0, $y - 9.0, $title, A4PdfHelper::FONT_SANS_BOLD, 10.0, '0.07 0.09 0.15');
        $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X, $y - 9.0, $meta, A4PdfHelper::FONT_MONO, 7.6, '0.42 0.46 0.54');
        $y -= 16.0;

        $this->drawTableHeaderBar($stream, $y, $columns);

        if ($rows === []) {
            $rowHeight = 26.0;
            if ($y - $rowHeight < self::MIN_ROW_BOTTOM_Y) {
                $onPageBreak();
                $this->drawTableHeaderBar($stream, $y, $columns);
            }
            $rowBottom = $y - $rowHeight;
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 10.0, $rowBottom + 9.5, $emptyMessage, A4PdfHelper::FONT_SANS, 8.2, '0.45 0.49 0.56');
            $stream .= $this->pdf->vline(A4PdfHelper::MARGIN_X, $rowBottom, $y, '0.85 0.87 0.91');
            $stream .= $this->pdf->vline(A4PdfHelper::RIGHT_X, $rowBottom, $y, '0.85 0.87 0.91');
            $stream .= $this->pdf->hline(A4PdfHelper::MARGIN_X, A4PdfHelper::RIGHT_X, $rowBottom, '0.85 0.87 0.91');
            $y = $rowBottom;
        } else {
            foreach ($rows as $idx => $row) {
                $code = (string) ($row['code'] ?? '-');
                $name = (string) ($row['name'] ?? '-');
                $amount = (float) ($row['amount'] ?? 0.0);
                $wrappedName = $this->pdf->wrapTextByWidth($name, A4PdfHelper::FONT_SANS, 8.4, 320.0);
                $rowHeight = max(22.0, (max(1, count($wrappedName)) * 11.5) + 10.5);

                if ($y - $rowHeight < self::MIN_ROW_BOTTOM_Y) {
                    $onPageBreak();
                    $this->drawTableHeaderBar($stream, $y, $columns);
                }

                $rowBottom = $y - $rowHeight;
                if ($idx % 2 === 1) {
                    $stream .= $this->pdf->fillRect(
                        A4PdfHelper::MARGIN_X,
                        $rowBottom,
                        A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X,
                        $rowHeight,
                        '0.976 0.980 0.988',
                    );
                }

                $firstBaseline = $y - 13.8;
                $stream .= $this->pdf->text(
                    A4PdfHelper::MARGIN_X + 10.0,
                    $firstBaseline,
                    $this->pdf->fitSingleLine($code, A4PdfHelper::FONT_MONO_BOLD, 7.6, 58.0),
                    A4PdfHelper::FONT_MONO_BOLD,
                    7.6,
                    '0.24 0.23 0.56',
                );

                $nameY = $firstBaseline;
                foreach ($wrappedName as $chunk) {
                    $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 76.0, $nameY, $chunk, A4PdfHelper::FONT_SANS, 8.4, '0.10 0.12 0.18');
                    $nameY -= 11.5;
                }

                $amountColor = $amount < 0 ? '0.60 0.12 0.12' : ($amount > 0 ? '0.07 0.42 0.23' : '0.48 0.52 0.58');
                $stream .= $this->pdf->textRight(
                    A4PdfHelper::RIGHT_X - 10.0,
                    $firstBaseline,
                    $this->formatSignedIdr($amount),
                    A4PdfHelper::FONT_MONO,
                    7.8,
                    $amountColor,
                );

                $stream .= $this->pdf->vline(A4PdfHelper::MARGIN_X, $rowBottom, $y, '0.85 0.87 0.91');
                $stream .= $this->pdf->vline(A4PdfHelper::RIGHT_X, $rowBottom, $y, '0.85 0.87 0.91');
                $stream .= $this->pdf->hline(A4PdfHelper::MARGIN_X, A4PdfHelper::RIGHT_X, $rowBottom, '0.88 0.90 0.93');
                $y = $rowBottom;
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

    private function formatDisplayDate(string $isoDate): string
    {
        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $isoDate);

        return $parsed instanceof DateTimeImmutable ? $parsed->format('d M Y') : $isoDate;
    }
}
