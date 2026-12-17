<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\BranchTransfer;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates an A4 PDF Branch Transfer Slip for inter-branch stock dispatch and receiving verification.
 */
final class BranchTransferPdfGenerator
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

    public function generate(Tenant $tenant, BranchTransfer $transfer): string
    {
        $transfer->loadMissing([
            'originBranch.businessUnit',
            'destinationBranch.businessUnit',
            'creator',
            'dispatcher',
            'receiver',
            'resolver',
            'lines.product',
        ]);

        $timezone = A4PdfHelper::resolveWorkspaceTimezone(
            $transfer->originBranch?->timezone ?? $transfer->destinationBranch?->timezone,
            $tenant->default_timezone,
        );
        $brand = $this->brandResolver->resolve($tenant, $transfer->originBranch?->businessUnit, $transfer->originBranch);
        $watermark = $transfer->status === 'CANCELLED' ? 'CANCELLED' : null;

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

        $header = $this->pdf->drawBrandHeader($brand, 'INTER-BRANCH TRANSFER', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock('BRANCH TRANSFER SLIP', $transfer->transfer_number, null, null, $y);
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'TRANSFER NO', 'value' => $transfer->transfer_number, 'mono' => true],
            ['label' => 'SCOPE', 'value' => $this->pdf->formatStatusLabel((string) $transfer->transfer_scope)],
            ['label' => 'DISPATCHED AT', 'value' => $this->pdf->formatWorkspaceTimestamp($transfer->dispatched_at ?? $transfer->created_at, $timezone)],
            ['label' => 'STATUS', 'value' => $this->pdf->formatStatusLabel((string) $transfer->status)],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colGap = 13.28;
        $colWidth = (A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $originLabel = trim(($transfer->originBranch?->code ? $transfer->originBranch->code.' — ' : '').($transfer->originBranch?->name ?? 'Origin Branch'));
        $destLabel = trim(($transfer->destinationBranch?->code ? $transfer->destinationBranch->code.' — ' : '').($transfer->destinationBranch?->name ?? 'Destination Branch'));

        $originLines = [];
        $this->pdf->appendWrappedInfoLine($originLines, $originLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 13.0);
        if ($transfer->originBranch?->businessUnit?->name) {
            $this->pdf->appendWrappedInfoLine($originLines, 'Unit: '.$transfer->originBranch->businessUnit->name, $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);
        }
        $this->pdf->appendWrappedInfoLine($originLines, 'Created By: '.($transfer->creator?->full_name ?? 'Origin Staff'), $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);
        $this->pdf->appendWrappedInfoLine($originLines, 'Dispatched By: '.($transfer->dispatcher?->full_name ?? 'Pending Dispatch'), $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);

        $destLines = [];
        $this->pdf->appendWrappedInfoLine($destLines, $destLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 13.0);
        if ($transfer->destinationBranch?->businessUnit?->name) {
            $this->pdf->appendWrappedInfoLine($destLines, 'Unit: '.$transfer->destinationBranch->businessUnit->name, $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);
        }
        $this->pdf->appendWrappedInfoLine($destLines, 'Received By: '.($transfer->receiver?->full_name ?? 'Pending Receipt'), $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);
        if ($transfer->received_at) {
            $this->pdf->appendWrappedInfoLine($destLines, 'Received At: '.$this->pdf->formatWorkspaceTimestamp($transfer->received_at, $timezone), $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);
        }
        if ($transfer->bap_attachment_key && trim($transfer->bap_attachment_key) !== '') {
            $this->pdf->appendWrappedInfoLine($destLines, 'BAP Ref: '.trim($transfer->bap_attachment_key), $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.0, '0.28 0.32 0.38', 12.5);
        }

        $cards = $this->pdf->drawTwoColumnInfoCards($y, 'ORIGIN BRANCH', $originLines, 'DESTINATION BRANCH', $destLines, $colGap);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $rows = [];
        $totalRequested = 0.0;
        $totalDispatched = 0.0;
        $totalReceived = 0.0;
        $totalValue = 0.0;

        foreach ($transfer->lines as $line) {
            $requested = (float) $line->requested_qty;
            $dispatched = (float) $line->dispatched_qty;
            $received = (float) $line->received_qty;
            $unitCost = (float) $line->unit_cost_snapshot;
            $qtyForValuation = $dispatched > 0 ? $dispatched : $requested;
            $lineValue = $qtyForValuation * $unitCost;

            $totalRequested += $requested;
            $totalDispatched += $dispatched;
            $totalReceived += $received;
            $totalValue += $lineValue;

            $uom = trim((string) ($line->product?->base_uom ?? 'PCS'));
            $rows[] = [
                'title' => trim((string) ($line->product?->name ?? 'Product')),
                'sku' => trim((string) ($line->product?->sku ?? '')).' ('.$uom.')',
                'cells' => [
                    ['x' => 295.0, 'text' => $this->pdf->formatQty($requested), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => 345.0, 'text' => $this->pdf->formatQty($dispatched), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => 395.0, 'text' => $this->pdf->formatQty($received), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => $received > 0 ? '0.12 0.45 0.30' : '0.35 0.39 0.46'],
                    ['x' => 470.0, 'text' => $this->pdf->formatIdr($unitCost), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr($lineValue), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.2, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        $this->pdf->drawLineItemsTable(
            $transfer->transfer_number,
            [
                ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
                ['label' => 'SKU / PRODUCT', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
                ['label' => 'REQ', 'align' => 'right', 'x' => 295.0],
                ['label' => 'SENT', 'align' => 'right', 'x' => 345.0],
                ['label' => 'RECV', 'align' => 'right', 'x' => 395.0],
                ['label' => 'UNIT COST', 'align' => 'right', 'x' => 470.0],
                ['label' => 'LINE VALUE', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
            ],
            $rows,
            175.0,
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

        $noteParts = [];
        if ($transfer->notes && trim($transfer->notes) !== '') {
            $noteParts[] = trim($transfer->notes);
        }
        if ($transfer->shortage_resolution) {
            $noteParts[] = 'Shortage Rule: '.$this->pdf->formatStatusLabel((string) $transfer->shortage_resolution);
        }
        if ($transfer->over_receive_resolution) {
            $noteParts[] = 'Over-Receive Rule: '.$this->pdf->formatStatusLabel((string) $transfer->over_receive_resolution);
        }
        if ($transfer->resolution_notes && trim($transfer->resolution_notes) !== '') {
            $noteParts[] = 'Resolution: '.trim($transfer->resolution_notes);
        }
        $noteText = $noteParts !== []
            ? implode("\n", $noteParts)
            : 'Inter-branch inventory movement tracked via Due From / Due To inter-branch clearing.';

        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: $cards['right_x'],
            summaryWidth: $colWidth,
            notesTitle: 'TRANSFER NOTES & RESOLUTION',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $innerMaxWidth),
            summaryRows: [
                ['label' => 'Requested Qty', 'value' => $this->pdf->formatQty($totalRequested), 'color' => '0.12 0.15 0.20'],
                ['label' => 'Dispatched Qty', 'value' => $this->pdf->formatQty($totalDispatched), 'color' => '0.12 0.15 0.20'],
                ['label' => 'Received Qty', 'value' => $this->pdf->formatQty($totalReceived), 'color' => '0.12 0.45 0.30'],
            ],
            grandLabel: 'TRANSFER VALUATION',
            grandValue: $this->pdf->formatIdr($totalValue),
        );
        $stream .= $midCards['stream'];

        $sigRow = $this->pdf->drawSignatureCardsRow(
            cards: [
                [
                    'title' => 'DISPATCHED BY (ORIGIN)',
                    'signer' => $transfer->dispatcher?->full_name ?? $transfer->creator?->full_name ?? 'Origin Warehouse',
                    'caption' => $transfer->dispatched_at
                        ? 'Dispatched | '.$this->pdf->formatWorkspaceTimestamp($transfer->dispatched_at, $timezone)
                        : 'Pending Dispatch',
                    'image' => null,
                    'image_key' => null,
                ],
                [
                    'title' => 'RECEIVED BY (DESTINATION)',
                    'signer' => $transfer->receiver?->full_name ?? 'Destination Warehouse',
                    'caption' => $transfer->received_at
                        ? 'Received | '.$this->pdf->formatWorkspaceTimestamp($transfer->received_at, $timezone)
                        : 'Pending Receipt',
                    'image' => null,
                    'image_key' => null,
                ],
            ],
            desiredTopY: $midCards['bottom_y'] - 15.0,
            y: $y,
            continuationHeader: $transfer->transfer_number.' (Signatures)',
            onPageBreak: static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
            pageImages: $pageImages,
        );
        $stream .= $sigRow['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Branch Transfer Slip '.$transfer->transfer_number);

        return $this->pdf->compilePdf($pages);
    }
}
