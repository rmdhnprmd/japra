<?php

declare(strict_types=1);

namespace App\Services\Finance\Pdf;

use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use Illuminate\Database\Eloquent\Model;

/**
 * Renders an A4 PDF Voucher for a General Ledger Journal Entry.
 */
final class JournalVoucherPdfBuilder
{
    public function __construct(
        private readonly FinancePdfSupport $support,
    ) {}

    public function generate(Tenant $tenant, JournalEntry $entry): string
    {
        if ($entry->exists) {
            $entry->loadMissing([
                'branch.businessUnit',
                'creator:id,full_name',
                'lines.account:id,code,name,account_type',
                'reversalEntry:id,journal_number,posting_date',
                'parentEntry:id,journal_number,posting_date',
            ]);
        }

        $pdf = $this->support->pdf();
        $branch = $this->support->related($entry, 'branch');
        $brand = $this->support->brandResolver()->resolve(
            $tenant,
            $branch instanceof Model ? $this->support->related($branch, 'businessUnit') : null,
            $branch,
        );
        $branchLabel = $pdf->formatBranchLabel($brand);
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($branch?->timezone, $tenant->default_timezone);
        $reversalEntry = $this->support->related($entry, 'reversalEntry');
        $parentEntry = $this->support->related($entry, 'parentEntry');
        $creator = $this->support->related($entry, 'creator');
        $isReversed = $reversalEntry !== null || strtoupper((string) $entry->status) === 'REVERSED';
        $watermark = $isReversed ? 'REVERSED' : (strtoupper((string) $entry->status) === 'DRAFT' ? 'DRAFT' : null);

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = FinancePdfSupport::CONTINUATION_TOP_Y;

        $startPage = function () use (&$stream, &$pageImages, &$y, $watermark, $pdf): void {
            $pageImages = [];
            $y = FinancePdfSupport::CONTINUATION_TOP_Y;
            $stream = $pdf->beginPageStream($watermark);
        };

        $flushPage = function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $stream = '';
                $pageImages = [];
            }
        };

        $startPage();

        $docNo = (string) ($entry->journal_number ?: $entry->id);
        $status = (string) ($entry->status ?: 'POSTED');
        $header = $pdf->drawBrandHeader($brand, 'JOURNAL VOUCHER', $y, $pageImages);
        $titleBlock = $pdf->drawDocumentTitleBlock(
            'JOURNAL VOUCHER',
            $docNo,
            $status,
            $this->support->resolveStatusTone($status),
            $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $strip = $pdf->drawMetadataStrip($y, [
            ['label' => 'JOURNAL NO', 'value' => $this->support->fitMeta($docNo, true), 'mono' => true],
            ['label' => 'POSTING DATE', 'value' => $entry->posting_date?->toDateString() ?? '-'],
            ['label' => 'SOURCE TYPE', 'value' => $this->support->fitMeta((string) ($entry->source_type ?: 'MANUAL'), true), 'mono' => true],
            ['label' => 'STATUS', 'value' => $pdf->formatStatusLabel($status)],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colWidth = ((A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X) - 13.28) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $leftLines = [];
        $pdf->appendWrappedInfoLine($leftLines, 'Branch: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 14.5);
        $pdf->appendWrappedInfoLine($leftLines, 'Description: '.($entry->description ?: '-'), $innerMaxWidth);
        if (! empty($entry->currency_code)) {
            $leftLines[] = [
                'text' => sprintf('Currency: %s (Rate %s)', $entry->currency_code, number_format((float) ($entry->exchange_rate ?? 1), 2, '.', ',')),
                'font' => A4PdfHelper::FONT_MONO,
                'size' => 7.8,
                'color' => '0.28 0.32 0.38',
                'step' => 13.0,
            ];
        }

        $rightLines = [];
        $pdf->appendWrappedInfoLine($rightLines, 'Prepared By: '.($creator?->full_name ?: 'System'), $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.0, '0.07 0.09 0.15', 14.0);
        $pdf->appendWrappedInfoLine($rightLines, 'Created At: '.$pdf->formatWorkspaceTimestamp($entry->created_at, $timezone), $innerMaxWidth);
        if ($reversalEntry !== null) {
            $pdf->appendWrappedInfoLine($rightLines, 'Reversed By: '.$reversalEntry->journal_number, $innerMaxWidth, A4PdfHelper::FONT_MONO_BOLD, 8.0, '0.60 0.12 0.12', 13.0);
        }
        if ($parentEntry !== null) {
            $pdf->appendWrappedInfoLine($rightLines, 'Reversal Of: '.$parentEntry->journal_number, $innerMaxWidth, A4PdfHelper::FONT_MONO_BOLD, 8.0, '0.24 0.23 0.56', 13.0);
        }

        $cards = $pdf->drawTwoColumnInfoCards($y, 'ENTRY DETAILS', $leftLines, 'AUTHORIZATION & TRACE', $rightLines);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $totalDebit = 0.0;
        $totalCredit = 0.0;
        $rows = [];
        foreach ($entry->lines as $line) {
            $debit = (float) $line->debit;
            $credit = (float) $line->credit;
            $totalDebit += $debit;
            $totalCredit += $credit;

            $accCode = (string) ($line->account?->code ?? '-');
            $accName = (string) ($line->account?->name ?? 'Account');
            $memo = trim((string) ($line->memo ?? ''));
            $title = '['.$accCode.'] '.$accName.($memo !== '' ? ' — '.$memo : '');

            $rows[] = [
                'title' => $title,
                'cells' => [
                    [
                        'x' => 452.0,
                        'text' => $debit > 0.0001 ? $pdf->formatIdr($debit) : '-',
                        'font' => $debit > 0.0001 ? A4PdfHelper::FONT_MONO_BOLD : A4PdfHelper::FONT_MONO,
                        'color' => $debit > 0.0001 ? '0.07 0.09 0.15' : '0.50 0.54 0.60',
                    ],
                    [
                        'x' => A4PdfHelper::RIGHT_X - 10.0,
                        'text' => $credit > 0.0001 ? $pdf->formatIdr($credit) : '-',
                        'font' => $credit > 0.0001 ? A4PdfHelper::FONT_MONO_BOLD : A4PdfHelper::FONT_MONO,
                        'color' => $credit > 0.0001 ? '0.07 0.09 0.15' : '0.50 0.54 0.60',
                    ],
                ],
            ];
        }

        if ($rows === []) {
            $rows[] = [
                'title' => 'No journal lines recorded.',
                'cells' => [
                    ['x' => 452.0, 'text' => '-', 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => '-', 'font' => A4PdfHelper::FONT_MONO],
                ],
            ];
        }

        $columns = [
            ['label' => '#', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
            ['label' => 'ACCOUNT & MEMO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
            ['label' => 'DEBIT (IDR)', 'align' => 'right', 'x' => 452.0],
            ['label' => 'CREDIT (IDR)', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
        ];

        $pdf->drawLineItemsTable(
            $docNo,
            $columns,
            $rows,
            290.0,
            FinancePdfSupport::MIN_ROW_BOTTOM_Y,
            $stream,
            $y,
            static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
        );

        $y -= 14.0;
        $this->support->ensureSpace($y, 96.0, $flushPage, $startPage, $stream, $docNo);

        $stripWidth = A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X;
        $notesWidth = ($stripWidth - 13.28) * 0.54;
        $summaryX = A4PdfHelper::MARGIN_X + $notesWidth + 13.28;
        $summaryWidth = $stripWidth - $notesWidth - 13.28;
        $isBalanced = abs($totalDebit - $totalCredit) < 0.01;
        $wrappedNotes = $pdf->wrapMultilineTextByWidth(
            $entry->description ?: 'Double-entry general ledger posting.',
            A4PdfHelper::FONT_SANS,
            8.5,
            $notesWidth - 24.0,
        );

        $totals = $pdf->drawNotesAndFinancialCards(
            $y,
            $notesWidth,
            $summaryX,
            $summaryWidth,
            'VOUCHER NARRATION',
            $wrappedNotes,
            [
                ['label' => 'Total Debit', 'value' => $pdf->formatIdr($totalDebit)],
                ['label' => 'Total Credit', 'value' => $pdf->formatIdr($totalCredit)],
                [
                    'label' => 'Balance Check',
                    'value' => $isBalanced ? 'Balanced' : 'Unbalanced',
                    'color' => $isBalanced ? '0.07 0.42 0.23' : '0.60 0.12 0.12',
                ],
            ],
            'VOUCHER TOTAL',
            $pdf->formatIdr(max($totalDebit, $totalCredit)),
        );
        $stream .= $totals['stream'];

        $flushPage();
        $pdf->stampPageFooters($pages, sprintf('JOURNAL VOUCHER | %s | %s', $docNo, $branchLabel));

        return $pdf->compilePdf($pages);
    }
}
