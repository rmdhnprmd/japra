<?php

declare(strict_types=1);

namespace App\Services\Finance\Pdf;

use App\Models\TaxAmendmentRecord;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use Illuminate\Database\Eloquent\Model;

/**
 * Renders an A4 PDF worksheet for a Tax Amendment (SPT Pembetulan) record.
 */
final class TaxAmendmentDraftPdfBuilder
{
    public function __construct(
        private readonly FinancePdfSupport $support,
    ) {}

    public function generate(Tenant $tenant, TaxAmendmentRecord $record): string
    {
        if ($record->exists) {
            $record->loadMissing([
                'branch.businessUnit',
                'filer:id,full_name',
            ]);
        }

        $pdf = $this->support->pdf();
        $branch = $this->support->related($record, 'branch');
        $filer = $this->support->related($record, 'filer');
        $brand = $this->support->brandResolver()->resolve(
            $tenant,
            $branch instanceof Model ? $this->support->related($branch, 'businessUnit') : null,
            $branch,
        );
        $branchLabel = $pdf->formatBranchLabel($brand);
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($branch?->timezone, $tenant->default_timezone);
        $status = (string) ($record->status ?: 'DRAFT');
        $watermark = strtoupper($status) !== 'AMENDMENT_FILED' ? 'DRAFT' : null;
        $taxType = (string) ($record->tax_type ?: 'TAX');
        $docNo = $taxType.' · '.$record->original_period_ym;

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

        $header = $pdf->drawBrandHeader($brand, 'TAX AMENDMENT (SPT PEMBETULAN)', $y, $pageImages);
        $titleBlock = $pdf->drawDocumentTitleBlock(
            'SPT PEMBETULAN',
            $docNo,
            $status,
            $this->support->resolveStatusTone($status),
            $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $strip = $pdf->drawMetadataStrip($y, [
            ['label' => 'TAX TYPE', 'value' => $this->support->fitMeta($taxType, true), 'mono' => true],
            ['label' => 'ORIGINAL PERIOD', 'value' => (string) $record->original_period_ym, 'mono' => true],
            ['label' => 'AMENDED PERIOD', 'value' => (string) ($record->amended_period_ym ?: '-'), 'mono' => true],
            ['label' => 'STATUS', 'value' => $pdf->formatStatusLabel($status)],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colWidth = ((A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X) - 13.28) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $leftLines = [];
        $pdf->appendWrappedInfoLine($leftLines, 'Branch: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.0, '0.07 0.09 0.15', 14.0);
        $pdf->appendWrappedInfoLine($leftLines, 'Record ID: '.$record->id, $innerMaxWidth, A4PdfHelper::FONT_MONO, 7.6);
        $pdf->appendWrappedInfoLine($leftLines, 'Created At: '.$pdf->formatWorkspaceTimestamp($record->created_at, $timezone), $innerMaxWidth);

        $rightLines = [];
        $pdf->appendWrappedInfoLine($rightLines, 'BPE Number: '.($record->bpe_number ?: 'Pending Filing'), $innerMaxWidth, A4PdfHelper::FONT_MONO_BOLD, 8.6, '0.07 0.09 0.15', 14.0);
        $pdf->appendWrappedInfoLine($rightLines, 'Filed By: '.($filer?->full_name ?: '-'), $innerMaxWidth);
        $pdf->appendWrappedInfoLine($rightLines, 'Filed At: '.($record->filed_at ? $pdf->formatWorkspaceTimestamp($record->filed_at, $timezone) : '-'), $innerMaxWidth);

        $cards = $pdf->drawTwoColumnInfoCards($y, 'BRANCH & TAX RECORD', $leftLines, 'BPE & FILING STATUS', $rightLines);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $dppAmount = (float) $record->dpp_amount;
        $taxAmount = (float) $record->tax_amount;
        $grossTotal = round($dppAmount + $taxAmount, 4);

        $rows = [
            [
                'title' => 'Dasar Pengenaan Pajak (DPP)',
                'cells' => [
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $pdf->formatIdr($dppAmount), 'font' => A4PdfHelper::FONT_MONO_BOLD],
                ],
            ],
            [
                'title' => sprintf('Tax Amendment Amount (%s)', $taxType),
                'cells' => [
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $pdf->formatIdr($taxAmount), 'font' => A4PdfHelper::FONT_MONO_BOLD],
                ],
            ],
            [
                'title' => 'Total DPP + Tax',
                'cells' => [
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $pdf->formatIdr($grossTotal), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'color' => '0.16 0.13 0.36'],
                ],
            ],
        ];

        $columns = [
            ['label' => '#', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
            ['label' => 'TAX COMPUTATION COMPONENT', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
            ['label' => 'AMOUNT (IDR)', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
        ];

        $pdf->drawLineItemsTable(
            $docNo,
            $columns,
            $rows,
            340.0,
            FinancePdfSupport::MIN_ROW_BOTTOM_Y,
            $stream,
            $y,
            static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
        );

        $y -= 14.0;
        $stripWidth = A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X;
        $notesWidth = ($stripWidth - 13.28) * 0.54;
        $summaryX = A4PdfHelper::MARGIN_X + $notesWidth + 13.28;
        $summaryWidth = $stripWidth - $notesWidth - 13.28;
        $wrappedNotes = $pdf->wrapMultilineTextByWidth(
            $record->notes ?: 'Post-lock tax amendment worksheet (SPT Pembetulan).',
            A4PdfHelper::FONT_SANS,
            8.5,
            $notesWidth - 24.0,
        );

        $totals = $pdf->drawNotesAndFinancialCards(
            $y,
            $notesWidth,
            $summaryX,
            $summaryWidth,
            'AMENDMENT NOTES',
            $wrappedNotes,
            [
                ['label' => 'DPP Amount', 'value' => $pdf->formatIdr($dppAmount)],
                ['label' => 'Tax Amount', 'value' => $pdf->formatIdr($taxAmount)],
            ],
            'TOTAL GROSS',
            $pdf->formatIdr($grossTotal),
        );
        $stream .= $totals['stream'];

        $flushPage();
        $pdf->stampPageFooters($pages, sprintf('SPT PEMBETULAN | %s | %s', $docNo, $branchLabel));

        return $pdf->compilePdf($pages);
    }
}
