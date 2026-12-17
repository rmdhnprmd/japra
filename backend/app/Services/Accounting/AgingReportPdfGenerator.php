<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;
use DateTimeImmutable;

/**
 * Generates self-contained A4 PDF AR Aging and AP Aging schedules with
 * corporate brand header, 5-bucket KPI strip, and counterparty aging table.
 */
final class AgingReportPdfGenerator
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
        ?string $asOfDate = null,
    ): string {
        $isAr = ($report['report_type'] ?? 'AR_AGING') === 'AR_AGING';
        $reportTitle = $isAr ? 'AR AGING SCHEDULE' : 'AP AGING SCHEDULE';
        $partyLabel = $isAr ? 'CUSTOMER' : 'SUPPLIER';

        $summary = is_array($report['summary'] ?? null) ? $report['summary'] : [];
        $rows = is_array($report['rows'] ?? null) ? $report['rows'] : [];

        $effectiveCutoff = (string) ($report['as_of_date'] ?? ($asOfDate ?: ''));
        $periodLabel = $effectiveCutoff !== ''
            ? 'As of '.$this->formatDisplayDate($effectiveCutoff)
            : 'As of Current Date';

        $brand = $this->brandResolver->resolve($tenant, $branch?->businessUnit, $branch);
        if ($branch === null) {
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

        $totalOutstanding = (float) ($summary['total_outstanding'] ?? 0.0);
        $currentAmt = (float) ($summary['current'] ?? 0.0);
        $b130 = (float) ($summary['days_1_30'] ?? 0.0);
        $b3160 = (float) ($summary['days_31_60'] ?? 0.0);
        $b6190 = (float) ($summary['days_61_90'] ?? 0.0);
        $bOver90 = (float) ($summary['days_over_90'] ?? 0.0);

        $y = $this->drawSummaryStrip($stream, $y, [
            ['label' => 'TOTAL OUTSTANDING', 'value' => $this->formatSignedIdr($totalOutstanding), 'color' => '0.16 0.13 0.36'],
            ['label' => 'CURRENT', 'value' => $this->formatSignedIdr($currentAmt)],
            ['label' => '1-30 DAYS', 'value' => $this->formatSignedIdr($b130)],
            ['label' => '31-60 DAYS', 'value' => $this->formatSignedIdr($b3160)],
            ['label' => '> 60 DAYS', 'value' => $this->formatSignedIdr($b6190 + $bOver90), 'color' => ($b6190 + $bOver90) > 0 ? '0.60 0.12 0.12' : '0.07 0.09 0.15'],
        ]);

        $flushPage = static function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $stream = '';
                $pageImages = [];
            }
        };

        $columns = [
            ['label' => $partyLabel, 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 8.0],
            ['label' => 'CURRENT', 'align' => 'right', 'x' => 270.0],
            ['label' => '1-30D', 'align' => 'right', 'x' => 332.0],
            ['label' => '31-60D', 'align' => 'right', 'x' => 390.0],
            ['label' => '61-90D', 'align' => 'right', 'x' => 444.0],
            ['label' => '>90D', 'align' => 'right', 'x' => 494.0],
            ['label' => 'TOTAL', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 8.0],
        ];

        $onPageBreak = function () use ($flushPage, &$stream, &$y, $reportTitle): void {
            $flushPage();
            $stream = $this->pdf->beginPageStream();
            $y = self::CONTINUATION_TOP_Y;
            $stream .= $this->pdf->text(
                A4PdfHelper::MARGIN_X,
                $y,
                $reportTitle.' (Continued)',
                A4PdfHelper::FONT_SANS_BOLD,
                9.5,
                '0.30 0.33 0.38',
            );
            $y -= 15.0;
        };

        $metaText = sprintf(
            '%d %s · %d %s',
            count($rows),
            $isAr ? (count($rows) === 1 ? 'customer' : 'customers') : (count($rows) === 1 ? 'supplier' : 'suppliers'),
            (int) ($summary['document_count'] ?? 0),
            (int) ($summary['document_count'] ?? 0) === 1 ? 'doc' : 'docs',
        );
        $this->drawSectionHeader($stream, $y, 'COUNTERPARTY AGING BREAKDOWN', $metaText, $onPageBreak);
        $this->drawTableHeaderBar($stream, $y, $columns);

        if ($rows === []) {
            $this->drawEmptyRow($stream, $y, 'No open outstanding balances as of this date.', $onPageBreak, $columns);
        } else {
            foreach ($rows as $idx => $row) {
                $this->drawAgingRow($stream, $y, $idx, $row, $columns, $onPageBreak);
            }
        }

        $this->drawHighlightRowBand(
            stream: $stream,
            y: $y,
            label: 'TOTALS',
            cells: [
                ['x' => 270.0, 'text' => $this->formatCompactIdr($currentAmt)],
                ['x' => 332.0, 'text' => $this->formatCompactIdr($b130)],
                ['x' => 390.0, 'text' => $this->formatCompactIdr($b3160)],
                ['x' => 444.0, 'text' => $this->formatCompactIdr($b6190)],
                ['x' => 494.0, 'text' => $this->formatCompactIdr($bOver90)],
                ['x' => A4PdfHelper::RIGHT_X - 8.0, 'text' => $this->formatCompactIdr($totalOutstanding)],
            ],
            fillRgb: '0.935 0.932 0.985',
            borderRgb: '0.73 0.76 0.93',
            textRgb: '0.16 0.13 0.36',
            onPageBreak: $onPageBreak,
        );

        $flushPage();
        $branchLabel = (string) ($report['branch_name'] ?? ($branch === null ? 'All Branches (Consolidated)' : 'Main Branch'));
        $this->pdf->stampPageFooters($pages, sprintf('%s | %s', $reportTitle, $branchLabel));

        return $this->pdf->compilePdf($pages);
    }

    public function buildFilename(string $reportSlug, ?Branch $branch, ?string $asOfDate = null): string
    {
        $scopeSlug = $branch !== null
            ? (trim((string) ($branch->code ?? '')) !== '' ? trim((string) $branch->code) : trim((string) $branch->name))
            : 'consolidated';

        $periodSlug = ($asOfDate !== null && trim($asOfDate) !== '')
            ? 'as-of-'.trim($asOfDate)
            : 'as-of-current';

        return A4PdfHelper::sanitizePdfFilename(
            sprintf('%s-%s-%s', $reportSlug, $scopeSlug, $periodSlug),
            $reportSlug,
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
            $labelText = $this->pdf->fitSingleLine($item['label'], A4PdfHelper::FONT_MONO_BOLD, 6.0, $cellWidth - 14.0);
            $valueText = $this->pdf->fitSingleLine($item['value'], A4PdfHelper::FONT_MONO_BOLD, 7.8, $cellWidth - 14.0);

            $stream .= $this->pdf->text($cellX + 7.5, $stripBottom + 25.5, $labelText, A4PdfHelper::FONT_MONO_BOLD, 6.0, '0.42 0.46 0.54', 0.3);
            $stream .= $this->pdf->text($cellX + 7.5, $stripBottom + 10.5, $valueText, A4PdfHelper::FONT_MONO_BOLD, 7.8, $item['color'] ?? '0.07 0.09 0.15');
        }

        return $stripBottom - 14.0;
    }

    private function drawSectionHeader(string &$stream, float &$y, string $title, string $meta, callable $onPageBreak): void
    {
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
                ? $this->pdf->text($col['x'], $baseline, $col['label'], A4PdfHelper::FONT_MONO_BOLD, 6.2, '0.96 0.97 1.00', 0.3)
                : $this->pdf->textRight($col['x'], $baseline, $col['label'], A4PdfHelper::FONT_MONO_BOLD, 6.2, '0.96 0.97 1.00', 0.3);
        }

        $y = $barBottom;
    }

    /**
     * @param  list<array{label: string, align?: 'left'|'right', x: float}>  $columns
     */
    private function drawEmptyRow(string &$stream, float &$y, string $message, callable $onPageBreak, array $columns): void
    {
        $rowHeight = 26.0;
        if ($y - $rowHeight < self::MIN_ROW_BOTTOM_Y) {
            $onPageBreak();
            $this->drawTableHeaderBar($stream, $y, $columns);
        }

        $rowBottom = $y - $rowHeight;
        $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 10.0, $rowBottom + 9.5, $message, A4PdfHelper::FONT_SANS, 8.0, '0.45 0.49 0.56');
        $stream .= $this->pdf->vline(A4PdfHelper::MARGIN_X, $rowBottom, $y, '0.85 0.87 0.91');
        $stream .= $this->pdf->vline(A4PdfHelper::RIGHT_X, $rowBottom, $y, '0.85 0.87 0.91');
        $stream .= $this->pdf->hline(A4PdfHelper::MARGIN_X, A4PdfHelper::RIGHT_X, $rowBottom, '0.85 0.87 0.91');
        $y = $rowBottom;
    }

    /**
     * @param  array<string, mixed>  $row
     * @param  list<array{label: string, align?: 'left'|'right', x: float}>  $columns
     */
    private function drawAgingRow(
        string &$stream,
        float &$y,
        int $rowIndex,
        array $row,
        array $columns,
        callable $onPageBreak,
    ): void {
        $name = sprintf('%s (%d)', (string) ($row['counterparty_name'] ?? '-'), (int) ($row['document_count'] ?? 0));
        $wrapped = $this->pdf->wrapTextByWidth($name, A4PdfHelper::FONT_SANS, 7.8, 165.0);
        $lineCount = max(1, min(2, count($wrapped)));
        $rowHeight = max(21.0, ($lineCount * 10.5) + 10.0);

        if ($y - $rowHeight < self::MIN_ROW_BOTTOM_Y) {
            $onPageBreak();
            $this->drawTableHeaderBar($stream, $y, $columns);
        }

        $rowBottom = $y - $rowHeight;
        if ($rowIndex % 2 === 1) {
            $stream .= $this->pdf->fillRect(A4PdfHelper::MARGIN_X, $rowBottom, A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X, $rowHeight, '0.976 0.980 0.988');
        }

        $baseline = $y - 13.0;
        $nameY = $baseline;
        foreach (array_slice($wrapped, 0, 2) as $chunk) {
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 8.0, $nameY, $chunk, A4PdfHelper::FONT_SANS, 7.8, '0.10 0.12 0.18');
            $nameY -= 10.5;
        }

        $cells = [
            [270.0, (float) ($row['current'] ?? 0.0), false],
            [332.0, (float) ($row['days_1_30'] ?? 0.0), false],
            [390.0, (float) ($row['days_31_60'] ?? 0.0), false],
            [444.0, (float) ($row['days_61_90'] ?? 0.0), true],
            [494.0, (float) ($row['days_over_90'] ?? 0.0), true],
            [A4PdfHelper::RIGHT_X - 8.0, (float) ($row['total_outstanding'] ?? 0.0), false],
        ];

        foreach ($cells as $idx => [$x, $val, $dangerIfPositive]) {
            $color = abs($val) < 0.005
                ? '0.52 0.56 0.62'
                : ($dangerIfPositive ? '0.60 0.12 0.12' : '0.07 0.09 0.15');
            $font = $idx === 5 ? A4PdfHelper::FONT_MONO_BOLD : A4PdfHelper::FONT_MONO;
            $stream .= $this->pdf->textRight($x, $baseline, $this->formatCompactIdr($val), $font, 6.8, $color);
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
        $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 8.0, $baseline, $label, A4PdfHelper::FONT_SANS_BOLD, 8.2, $textRgb);
        foreach ($cells as $cell) {
            $stream .= $this->pdf->textRight($cell['x'], $baseline, $cell['text'], A4PdfHelper::FONT_MONO_BOLD, 6.8, $textRgb);
        }

        $y = $bandBottom;
    }

    private function formatSignedIdr(float $amount): string
    {
        if (abs($amount) < 0.005) {
            return 'Rp 0';
        }

        return ($amount < 0 ? '-Rp ' : 'Rp ').number_format(abs($amount), 0, ',', '.');
    }

    private function formatCompactIdr(float $amount): string
    {
        if (abs($amount) < 0.005) {
            return '0';
        }

        return ($amount < 0 ? '-' : '').number_format(abs($amount), 0, ',', '.');
    }

    private function formatDisplayDate(string $isoDate): string
    {
        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $isoDate);

        return $parsed instanceof DateTimeImmutable ? $parsed->format('d M Y') : $isoDate;
    }
}
