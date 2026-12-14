<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\ArAllocation;
use App\Models\ArReceipt;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates an official A4 PDF Customer Receipt / Kwitansi Pembayaran covering multi-invoice
 * AR settlements and Customer Deposits (DP).
 */
final class CustomerReceiptPdfGenerator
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

    public function generate(Tenant $tenant, ArReceipt $receipt): string
    {
        $relations = [
            'branch.businessUnit',
            'customer',
            'cashBankAccount:id,name',
            'salesOrder:id,so_number',
            'journalEntry:id,journal_number',
            'allocations.salesInvoice:id,invoice_number,due_date,total_amount',
        ];
        $relations[] = $receipt->exists ? 'verifier.roles:id,code,name,base_built_in_code' : 'verifier';
        $receipt->loadMissing($relations);

        $brand = $this->brandResolver->resolve($tenant, $receipt->branch?->businessUnit, $receipt->branch);
        $branchLabel = $this->pdf->formatBranchLabel($brand);
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($receipt->branch?->timezone, $tenant->default_timezone);

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 788.0;

        $startPage = function () use (&$stream, &$pageImages, &$y, $receipt): void {
            $pageImages = [];
            $y = 788.0;
            $watermark = $receipt->status === 'VOIDED' ? 'VOIDED' : null;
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

        $typeLabel = match ($receipt->receipt_type) {
            'CUSTOMER_DEPOSIT' => 'CUSTOMER DEPOSIT RECEIPT (DP)',
            'MULTI_INVOICE' => 'OFFICIAL AR PAYMENT RECEIPT',
            default => 'OFFICIAL CUSTOMER RECEIPT',
        };

        $header = $this->pdf->drawBrandHeader($brand, $typeLabel, $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock(
            'KWITANSI / RECEIPT',
            $receipt->receipt_number,
            null,
            null,
            $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'RECEIPT NO', 'value' => $receipt->receipt_number, 'mono' => true],
            ['label' => 'PAYMENT DATE', 'value' => $receipt->payment_date?->format('d M Y') ?? '-'],
            ['label' => 'TRANSFER REF', 'value' => $receipt->transfer_reference ?: '-', 'mono' => true],
            ['label' => 'ACCOUNT', 'value' => $receipt->cashBankAccount?->name ?? '-'],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colGap = 13.28;
        $colWidth = (A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $customer = $receipt->customer;
        $customerLines = $this->pdf->buildPartyContactLines(
            name: $customer?->name,
            code: $customer?->code,
            address: $customer?->address,
            email: $customer?->contact_email,
            phone: $customer?->phone_number,
            npwp: $customer?->tax_id_npwp,
            maxWidth: $innerMaxWidth,
            picName: $customer?->pic_name,
        );

        $verifierDisplay = PermissionCatalog::formatUserDisplayWithRole($receipt->verifier, 'Finance Verifier');
        $detailLines = [];
        $this->pdf->appendWrappedInfoLine($detailLines, 'Branch: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.0, '0.07 0.09 0.15', 14.0);
        $this->pdf->appendWrappedInfoLine($detailLines, 'Type: '.$typeLabel, $innerMaxWidth);
        if ($receipt->salesOrder) {
            $this->pdf->appendWrappedInfoLine($detailLines, 'Sales Order: '.$receipt->salesOrder->so_number, $innerMaxWidth);
        }
        if ($receipt->journalEntry) {
            $this->pdf->appendWrappedInfoLine($detailLines, 'GL Journal: '.$receipt->journalEntry->journal_number, $innerMaxWidth);
        }
        $this->pdf->appendWrappedInfoLine($detailLines, 'Verified By: '.$verifierDisplay, $innerMaxWidth);

        $cards = $this->pdf->drawTwoColumnInfoCards(
            $y,
            'RECEIVED FROM',
            $customerLines,
            'PAYMENT METADATA',
            $detailLines,
            $colGap,
        );
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $columns = [
            ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
            ['label' => 'REFERENCE / ALLOCATION', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
            ['label' => 'DUE DATE', 'align' => 'right', 'x' => 380.0],
            ['label' => 'DOC TOTAL', 'align' => 'right', 'x' => 465.0],
            ['label' => 'ALLOCATED', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
        ];

        $tableRows = [];
        foreach ($receipt->allocations as $alloc) {
            /** @var ArAllocation $alloc */
            $inv = $alloc->salesInvoice;
            $tableRows[] = [
                'title' => 'Sales Invoice Settlement',
                'sku' => $inv?->invoice_number ?? '-',
                'cells' => [
                    ['x' => 380.0, 'text' => $inv?->due_date?->format('d M Y') ?? '-', 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.35 0.39 0.46'],
                    ['x' => 465.0, 'text' => $this->pdf->formatIdr((float) ($inv?->total_amount ?? $alloc->allocated_amount)), 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.18 0.21 0.27'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr((float) $alloc->allocated_amount), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        if ($tableRows === []) {
            $tableRows[] = [
                'title' => 'Customer Deposit / Unallocated Credit Liability (2115)',
                'sku' => $receipt->salesOrder?->so_number ?? '2115-DEPOSIT',
                'cells' => [
                    ['x' => 380.0, 'text' => '-', 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.35 0.39 0.46'],
                    ['x' => 465.0, 'text' => $this->pdf->formatIdr((float) $receipt->received_amount), 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.18 0.21 0.27'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr((float) $receipt->received_amount), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        $this->pdf->drawLineItemsTable(
            $receipt->receipt_number,
            $columns,
            $tableRows,
            172.0,
            135.0,
            $stream,
            $y,
            static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
        );

        if ($y < 175.0) {
            $flushPage();
            $startPage();
        }
        $y -= 15.0;

        $noteText = ($receipt->notes && trim($receipt->notes) !== '')
            ? trim($receipt->notes)
            : 'This receipt serves as official confirmation of funds received into the designated company bank account.';

        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: $cards['right_x'],
            summaryWidth: $colWidth,
            notesTitle: 'REMARKS & VERIFICATION',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $innerMaxWidth),
            summaryRows: [
                ['label' => 'Allocated to Invoices', 'value' => $this->pdf->formatIdr((float) $receipt->allocated_amount)],
                ['label' => 'Unallocated Credit (2115)', 'value' => $this->pdf->formatIdr((float) $receipt->unallocated_amount)],
            ],
            grandLabel: 'TOTAL RECEIVED',
            grandValue: $this->pdf->formatIdr((float) $receipt->received_amount),
        );
        $stream .= $midCards['stream'];

        $verifierSig = $this->pdf->encodeSignatureAsJpeg(
            DigitalSignaturePolicy::resolveCreatorSignature(null, 'ISSUED', $receipt->verifier),
        );

        $sigRow = $this->pdf->drawSignatureCardsRow(
            cards: [
                [
                    'title' => 'VERIFIED & RECEIVED BY',
                    'signer' => $verifierDisplay,
                    'caption' => $receipt->verified_at
                        ? 'Verified | '.$this->pdf->formatWorkspaceTimestamp($receipt->verified_at, $timezone, '')
                        : 'Finance Department',
                    'image' => $verifierSig,
                    'image_key' => $verifierSig !== null ? 'ImVerifier' : null,
                    'stamp' => [
                        'label' => 'PAYMENT VERIFIED',
                        'sublabel' => $receipt->receipt_number,
                        'tone' => 'mint',
                    ],
                ],
                SalesDocumentPdfSupport::resolveCustomerAcceptanceCard($customer),
            ],
            desiredTopY: $midCards['bottom_y'] - 15.0,
            y: $y,
            continuationHeader: $receipt->receipt_number.' (Signatures)',
            onPageBreak: static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
            pageImages: $pageImages,
        );
        $stream .= $sigRow['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Official Customer Receipt '.$receipt->receipt_number);

        return $this->pdf->compilePdf($pages);
    }
}
