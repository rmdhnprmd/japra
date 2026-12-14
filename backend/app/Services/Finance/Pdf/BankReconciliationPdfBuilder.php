<?php

declare(strict_types=1);

namespace App\Services\Finance\Pdf;

use App\Models\BankReconciliation;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use Illuminate\Database\Eloquent\Model;

/**
 * Renders an A4 PDF Summary & Statement Matching Report for a Bank Reconciliation.
 */
final class BankReconciliationPdfBuilder
{
    public function __construct(
        private readonly FinancePdfSupport $support,
    ) {}

    public function generate(Tenant $tenant, BankReconciliation $rec): string
    {
        if ($rec->exists) {
            $rec->loadMissing([
                'branch.businessUnit',
                'cashBankAccount.account:id,code,name',
                'reconciler:id,full_name',
                'approver:id,full_name',
                'lines.matchedJournalEntry:id,journal_number',
            ]);
        }

        $pdf = $this->support->pdf();
        $branch = $this->support->related($rec, 'branch');
        $brand = $this->support->brandResolver()->resolve(
            $tenant,
            $branch instanceof Model ? $this->support->related($branch, 'businessUnit') : null,
            $branch,
        );
        $branchLabel = $pdf->formatBranchLabel($brand);
        $status = (string) ($rec->status ?: 'DRAFT');
        $watermark = strtoupper($status) === 'DRAFT' ? 'DRAFT' : null;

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

        $docNo = (string) ($rec->reconciliation_number ?: $rec->id);
        $cashBankAccount = $this->support->related($rec, 'cashBankAccount');
        $reconciler = $this->support->related($rec, 'reconciler');
        $accountName = (string) ($cashBankAccount?->name ?? 'Cash & Bank Account');
        $header = $pdf->drawBrandHeader($brand, 'BANK RECONCILIATION', $y, $pageImages);
        $titleBlock = $pdf->drawDocumentTitleBlock(
            'RECONCILIATION',
            $docNo,
            $status,
            $this->support->resolveStatusTone($status),
            $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $strip = $pdf->drawMetadataStrip($y, [
            ['label' => 'REC NUMBER', 'value' => $this->support->fitMeta($docNo, true), 'mono' => true],
            ['label' => 'STATEMENT DATE', 'value' => $rec->statement_date?->toDateString() ?? '-'],
            ['label' => 'ACCOUNT', 'value' => $this->support->fitMeta($accountName, false)],
            ['label' => 'STATUS', 'value' => $pdf->formatStatusLabel($status)],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colWidth = ((A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X) - 13.28) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $matchedCount = $rec->lines->where('is_matched', true)->count();
        $unmatchedCount = $rec->lines->where('is_matched', false)->count();
        $glAccount = $cashBankAccount instanceof Model ? $this->support->related($cashBankAccount, 'account') : null;
        $coaLabel = $glAccount
            ? $glAccount->code.' — '.$glAccount->name
            : '-';

        $leftLines = [];
        $pdf->appendWrappedInfoLine($leftLines, 'Branch: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.0, '0.07 0.09 0.15', 14.0);
        $pdf->appendWrappedInfoLine($leftLines, 'Cash/Bank: '.$accountName, $innerMaxWidth);
        $pdf->appendWrappedInfoLine($leftLines, 'GL Account: '.$coaLabel, $innerMaxWidth);
        $pdf->appendWrappedInfoLine($leftLines, 'Bank / No: '.trim(($cashBankAccount?->bank_name ?? '-').' '.($cashBankAccount?->account_number ?? '')), $innerMaxWidth);

        $rightLines = [];
        $pdf->appendWrappedInfoLine($rightLines, 'Statement Ending: '.$pdf->formatIdr((float) $rec->statement_ending_balance), $innerMaxWidth, A4PdfHelper::FONT_MONO_BOLD, 8.6, '0.07 0.09 0.15', 14.0);
        $pdf->appendWrappedInfoLine($rightLines, 'Book Snapshot: '.$pdf->formatIdr((float) $rec->book_balance_snapshot), $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.4);
        $diff = (float) $rec->difference_amount;
        $pdf->appendWrappedInfoLine(
            $rightLines,
            'Variance / Diff: '.$this->support->formatSignedIdr($diff),
            $innerMaxWidth,
            A4PdfHelper::FONT_MONO_BOLD,
            8.4,
            abs($diff) < 0.01 ? '0.07 0.42 0.23' : '0.60 0.12 0.12',
        );
        $pdf->appendWrappedInfoLine($rightLines, sprintf('Lines: %d matched, %d unmatched', $matchedCount, $unmatchedCount), $innerMaxWidth);
        $pdf->appendWrappedInfoLine($rightLines, 'Reconciled By: '.($reconciler?->full_name ?: '-'), $innerMaxWidth);

        $cards = $pdf->drawTwoColumnInfoCards($y, 'ACCOUNT & SCOPE', $leftLines, 'BALANCE & MATCHING SUMMARY', $rightLines);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $rows = [];
        foreach ($rec->lines as $line) {
            $date = $line->line_date?->toDateString() ?? '-';
            $ref = trim((string) ($line->reference_no ?? ''));
            $desc = (string) ($line->description ?: 'Statement line');
            $title = $date.' · '.($ref !== '' ? '['.$ref.'] ' : '').$desc;
            $matchedJournal = $this->support->related($line, 'matchedJournalEntry');
            $matchLabel = $line->is_matched
                ? ($matchedJournal?->journal_number ?: 'Matched')
                : 'Unmatched';

            $rows[] = [
                'title' => $title,
                'cells' => [
                    ['x' => 388.0, 'text' => strtoupper((string) $line->direction), 'font' => A4PdfHelper::FONT_MONO_BOLD],
                    ['x' => 472.0, 'text' => $pdf->formatIdr((float) $line->amount), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'color' => '0.07 0.09 0.15'],
                    [
                        'x' => A4PdfHelper::RIGHT_X - 10.0,
                        'text' => $pdf->fitSingleLine($matchLabel, A4PdfHelper::FONT_MONO, 7.4, 78.0),
                        'font' => A4PdfHelper::FONT_MONO,
                        'color' => $line->is_matched ? '0.07 0.42 0.23' : '0.56 0.31 0.04',
                    ],
                ],
            ];
        }

        if ($rows === []) {
            $rows[] = [
                'title' => 'No bank statement lines recorded.',
                'cells' => [
                    ['x' => 388.0, 'text' => '-', 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => 472.0, 'text' => '-', 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => '-', 'font' => A4PdfHelper::FONT_MONO],
                ],
            ];
        }

        $columns = [
            ['label' => '#', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
            ['label' => 'DATE / REF / DESCRIPTION', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
            ['label' => 'DIR', 'align' => 'right', 'x' => 388.0],
            ['label' => 'AMOUNT (IDR)', 'align' => 'right', 'x' => 472.0],
            ['label' => 'MATCH STATUS', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
        ];

        $pdf->drawLineItemsTable(
            $docNo,
            $columns,
            $rows,
            250.0,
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
        $wrappedNotes = $pdf->wrapMultilineTextByWidth(
            $rec->notes ?: 'Bank statement reconciliation & variance review.',
            A4PdfHelper::FONT_SANS,
            8.5,
            $notesWidth - 24.0,
        );

        $totals = $pdf->drawNotesAndFinancialCards(
            $y,
            $notesWidth,
            $summaryX,
            $summaryWidth,
            'RECONCILIATION NOTES',
            $wrappedNotes,
            [
                ['label' => 'Statement Ending', 'value' => $pdf->formatIdr((float) $rec->statement_ending_balance)],
                ['label' => 'Book Balance Snapshot', 'value' => $pdf->formatIdr((float) $rec->book_balance_snapshot)],
            ],
            'DIFFERENCE',
            $this->support->formatSignedIdr($diff),
        );
        $stream .= $totals['stream'];

        $flushPage();
        $pdf->stampPageFooters($pages, sprintf('BANK RECONCILIATION | %s | %s', $docNo, $branchLabel));

        return $pdf->compilePdf($pages);
    }
}
