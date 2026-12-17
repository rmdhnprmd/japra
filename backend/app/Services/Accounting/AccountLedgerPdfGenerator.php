<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;
use DateTimeImmutable;

/**
 * Generates self-contained A4 PDF General Ledger Detail (Account Ledger / Buku Besar)
 * with corporate brand header, opening/closing summary strip, and chronological running balance table.
 */
final class AccountLedgerPdfGenerator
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
        $account = is_array($report['account'] ?? null) ? $report['account'] : [];
        $summary = is_array($report['summary'] ?? null) ? $report['summary'] : [];
        $entries = is_array($report['entries'] ?? null) ? $report['entries'] : [];

        $coaCode = (string) ($account['code'] ?? '-');
        $coaName = (string) ($account['name'] ?? '-');
        $accountType = (string) ($account['account_type'] ?? '');
        $normalSide = (string) ($account['normal_side'] ?? 'DEBIT');

        $openingBalance = (float) ($summary['opening_balance'] ?? 0.0);
        $periodDebit = (float) ($summary['period_debit'] ?? 0.0);
        $periodCredit = (float) ($summary['period_credit'] ?? 0.0);
        $closingBalance = (float) ($summary['closing_balance'] ?? 0.0);

        $brand = $this->brandResolver->resolve($tenant, $branch?->businessUnit, $branch);
        $isConsolidated = $branch === null;
        if ($isConsolidated) {
            $brand['branch_name'] = 'All Branches (Consolidated)';
            $brand['branch_code'] = null;
        }
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($branch?->timezone, $tenant->default_timezone);
        $periodLabel = $this->formatRangePeriodLabel($dateFrom, $dateTo);

        $pageImages = [];
        $pages = [];
        $y = 788.0;
        $stream = $this->pdf->beginPageStream();

        $header = $this->pdf->drawBrandHeader($brand, 'GENERAL LEDGER DETAIL', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock(
            documentTitle: 'ACCOUNT LEDGER',
            documentNumber: sprintf('%s · %s', $coaCode, $periodLabel),
            status: $accountType !== '' ? sprintf('%s (%s NORMAL)', $accountType, $normalSide) : null,
            statusTone: 'indigo',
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

        // Account banner
        $stripWidth = A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X;
        $bannerHeight = 22.0;
        $bannerBottom = $y - $bannerHeight;
        $stream .= $this->pdf->fillAndStrokeRoundedRect(
            A4PdfHelper::MARGIN_X,
            $bannerBottom,
            $stripWidth,
            $bannerHeight,
            4.5,
            '0.960 0.965 0.985',
            '0.82 0.85 0.92',
        );
        $accountBannerText = $this->pdf->fitSingleLine(
            sprintf('Account: [%s] %s', $coaCode, $coaName),
            A4PdfHelper::FONT_SANS_BOLD,
            8.8,
            $stripWidth - 20.0,
        );
        $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 10.0, $bannerBottom + 7.5, $accountBannerText, A4PdfHelper::FONT_SANS_BOLD, 8.8, '0.16 0.13 0.36');
        $y = $bannerBottom - 10.0;

        $y = $this->drawSummaryStrip($stream, $y, [
            ['label' => 'OPENING BALANCE', 'value' => $this->formatSignedIdr($openingBalance)],
            ['label' => 'PERIOD DEBIT', 'value' => $this->formatSignedIdr($periodDebit)],
            ['label' => 'PERIOD CREDIT', 'value' => $this->formatSignedIdr($periodCredit)],
            ['label' => 'CLOSING BALANCE', 'value' => $this->formatSignedIdr($closingBalance), 'color' => '0.16 0.13 0.36'],
        ]);

        $flushPage = static function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $stream = '';
                $pageImages = [];
            }
        };

        $columns = [
            ['label' => 'DATE', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 8.0],
            ['label' => 'JOURNAL NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 68.0],
            ['label' => 'DESCRIPTION / MEMO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 148.0],
            ['label' => 'DEBIT', 'align' => 'right', 'x' => 388.0],
            ['label' => 'CREDIT', 'align' => 'right', 'x' => 464.0],
            ['label' => 'BALANCE', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 8.0],
        ];

        $onPageBreak = function () use ($flushPage, &$stream, &$y, $coaCode): void {
            $flushPage();
            $stream = $this->pdf->beginPageStream();
            $y = self::CONTINUATION_TOP_Y;
            $stream .= $this->pdf->text(
                A4PdfHelper::MARGIN_X,
                $y,
                sprintf('ACCOUNT LEDGER · %s (Continued)', $coaCode),
                A4PdfHelper::FONT_SANS_BOLD,
                9.5,
                '0.30 0.33 0.38',
            );
            $y -= 15.0;
        };

        $this->drawSectionHeader($stream, $y, 'LEDGER MOVEMENTS', count($entries).' '.(count($entries) === 1 ? 'entry' : 'entries'), $onPageBreak);
        $this->drawTableHeaderBar($stream, $y, $columns);

        // Opening Balance row
        $this->drawHighlightRowBand(
            stream: $stream,
            y: $y,
            label: 'OPENING BALANCE',
            cells: [
                ['x' => 388.0, 'text' => '-'],
                ['x' => 464.0, 'text' => '-'],
                ['x' => A4PdfHelper::RIGHT_X - 8.0, 'text' => $this->formatSignedIdr($openingBalance)],
            ],
            fillRgb: '0.960 0.965 0.978',
            borderRgb: '0.84 0.86 0.91',
            textRgb: '0.20 0.24 0.32',
            onPageBreak: $onPageBreak,
        );

        if ($entries === []) {
            $this->drawEmptyRow($stream, $y, 'No ledger transactions posted for this account in the selected scope and period.', $onPageBreak, $columns);
        } else {
            foreach ($entries as $idx => $entry) {
                $desc = trim((string) ($entry['description'] ?? ''));
                $memo = trim((string) ($entry['memo'] ?? ''));
                $text = $memo !== '' && $memo !== $desc ? $desc.' · '.$memo : $desc;
                $debit = (float) ($entry['debit'] ?? 0.0);
                $credit = (float) ($entry['credit'] ?? 0.0);
                $running = (float) ($entry['running_balance'] ?? 0.0);

                $this->drawLedgerRow(
                    stream: $stream,
                    y: $y,
                    rowIndex: $idx,
                    date: (string) ($entry['posting_date'] ?? '-'),
                    journalNo: (string) ($entry['journal_number'] ?? '-'),
                    description: $text !== '' ? $text : '-',
                    debit: $debit,
                    credit: $credit,
                    runningBalance: $running,
                    columns: $columns,
                    onPageBreak: $onPageBreak,
                );
            }
        }

        $this->drawHighlightRowBand(
            stream: $stream,
            y: $y,
            label: 'CLOSING BALANCE',
            cells: [
                ['x' => 388.0, 'text' => $this->formatSignedIdr($periodDebit)],
                ['x' => 464.0, 'text' => $this->formatSignedIdr($periodCredit)],
                ['x' => A4PdfHelper::RIGHT_X - 8.0, 'text' => $this->formatSignedIdr($closingBalance)],
            ],
            fillRgb: '0.935 0.932 0.985',
            borderRgb: '0.73 0.76 0.93',
            textRgb: '0.16 0.13 0.36',
            onPageBreak: $onPageBreak,
        );

        $flushPage();
        $branchLabel = (string) ($report['branch_name'] ?? ($branch === null ? 'All Branches (Consolidated)' : 'Main Branch'));
        $this->pdf->stampPageFooters($pages, sprintf('ACCOUNT LEDGER %s | %s', $coaCode, $branchLabel));

        return $this->pdf->compilePdf($pages);
    }

    public function buildFilename(
        string $coaCode,
        ?Branch $branch,
        ?string $dateFrom = null,
        ?string $dateTo = null,
    ): string {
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
            sprintf('account-ledger-%s-%s-%s', trim($coaCode), $scopeSlug, $periodSlug),
            'account-ledger',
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
            $labelText = $this->pdf->fitSingleLine($item['label'], A4PdfHelper::FONT_MONO_BOLD, 6.2, $cellWidth - 16.0);
            $valueText = $this->pdf->fitSingleLine($item['value'], A4PdfHelper::FONT_MONO_BOLD, 8.2, $cellWidth - 16.0);

            $stream .= $this->pdf->text($cellX + 8.5, $stripBottom + 25.5, $labelText, A4PdfHelper::FONT_MONO_BOLD, 6.2, '0.42 0.46 0.54', 0.35);
            $stream .= $this->pdf->text($cellX + 8.5, $stripBottom + 10.5, $valueText, A4PdfHelper::FONT_MONO_BOLD, 8.2, $item['color'] ?? '0.07 0.09 0.15');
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
                ? $this->pdf->text($col['x'], $baseline, $col['label'], A4PdfHelper::FONT_MONO_BOLD, 6.5, '0.96 0.97 1.00', 0.35)
                : $this->pdf->textRight($col['x'], $baseline, $col['label'], A4PdfHelper::FONT_MONO_BOLD, 6.5, '0.96 0.97 1.00', 0.35);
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
     * @param  list<array{label: string, align?: 'left'|'right', x: float}>  $columns
     */
    private function drawLedgerRow(
        string &$stream,
        float &$y,
        int $rowIndex,
        string $date,
        string $journalNo,
        string $description,
        float $debit,
        float $credit,
        float $runningBalance,
        array $columns,
        callable $onPageBreak,
    ): void {
        $wrappedDesc = $this->pdf->wrapTextByWidth($description, A4PdfHelper::FONT_SANS, 7.6, 132.0);
        $lineCount = max(1, min(3, count($wrappedDesc)));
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
        $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 8.0, $baseline, $date, A4PdfHelper::FONT_MONO, 7.0, '0.32 0.36 0.44');
        $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 68.0, $baseline, $this->pdf->fitSingleLine($journalNo, A4PdfHelper::FONT_MONO_BOLD, 7.0, 74.0), A4PdfHelper::FONT_MONO_BOLD, 7.0, '0.24 0.23 0.56');

        $descY = $baseline;
        foreach (array_slice($wrappedDesc, 0, 3) as $chunk) {
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X + 148.0, $descY, $chunk, A4PdfHelper::FONT_SANS, 7.6, '0.10 0.12 0.18');
            $descY -= 10.5;
        }

        $stream .= $this->pdf->textRight(388.0, $baseline, $this->formatSignedIdr($debit), A4PdfHelper::FONT_MONO, 7.2, $debit > 0 ? '0.07 0.09 0.15' : '0.52 0.56 0.62');
        $stream .= $this->pdf->textRight(464.0, $baseline, $this->formatSignedIdr($credit), A4PdfHelper::FONT_MONO, 7.2, $credit > 0 ? '0.07 0.09 0.15' : '0.52 0.56 0.62');
        $stream .= $this->pdf->textRight(A4PdfHelper::RIGHT_X - 8.0, $baseline, $this->formatSignedIdr($runningBalance), A4PdfHelper::FONT_MONO_BOLD, 7.2, $runningBalance < 0 ? '0.60 0.12 0.12' : '0.07 0.09 0.15');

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
            $stream .= $this->pdf->textRight($cell['x'], $baseline, $cell['text'], A4PdfHelper::FONT_MONO_BOLD, 7.4, $textRgb);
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
