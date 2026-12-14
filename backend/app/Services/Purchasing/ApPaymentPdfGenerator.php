<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\ApPayment;
use App\Models\ApPaymentAllocation;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates an official A4 PDF AP Payment / Supplier Deposit voucher.
 */
final class ApPaymentPdfGenerator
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

    public function generate(Tenant $tenant, ApPayment $payment): string
    {
        $relations = [
            'branch.businessUnit',
            'supplier',
            'cashBankAccount:id,name',
            'purchaseOrder:id,po_number',
            'journalEntry:id,journal_number',
            'allocations.supplierBill:id,bill_number,due_date,total_amount',
        ];
        $relations[] = $payment->exists ? 'payer.roles:id,code,name,base_built_in_code' : 'payer';
        $payment->loadMissing($relations);

        $brand = $this->brandResolver->resolve($tenant, $payment->branch?->businessUnit, $payment->branch);
        $branchLabel = $this->pdf->formatBranchLabel($brand);

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 788.0;

        $startPage = function () use (&$stream, &$pageImages, &$y): void {
            $pageImages = [];
            $y = 788.0;
            $stream = $this->pdf->beginPageStream();
        };
        $flushPage = function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $stream = '';
                $pageImages = [];
            }
        };

        $startPage();
        $typeLabel = match ($payment->payment_type) {
            'SUPPLIER_DEPOSIT' => 'SUPPLIER DEPOSIT VOUCHER (DP PO)',
            'MULTI_BILL' => 'MULTI-BILL AP DISBURSEMENT VOUCHER',
            default => 'OFFICIAL AP PAYMENT VOUCHER',
        };

        $header = $this->pdf->drawBrandHeader($brand, $typeLabel, $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock('AP PAYMENT VOUCHER', $payment->payment_number, null, null, $y);
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'PAYMENT NO', 'value' => $payment->payment_number, 'mono' => true],
            ['label' => 'PAYMENT DATE', 'value' => $payment->payment_date?->format('d M Y') ?? '-'],
            ['label' => 'TRANSFER REF', 'value' => $payment->transfer_reference ?: '-', 'mono' => true],
            ['label' => 'ACCOUNT', 'value' => $payment->cashBankAccount?->name ?? '-'],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colGap = 13.28;
        $colWidth = (A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $supplier = $payment->supplier;
        $supplierLines = $this->pdf->buildPartyContactLines(
            name: $supplier?->name,
            code: $supplier?->code,
            address: $supplier?->address,
            email: $supplier?->contact_email,
            phone: $supplier?->phone_number,
            npwp: $supplier?->tax_id_npwp,
            maxWidth: $innerMaxWidth,
            fallbackName: 'Supplier',
            picName: $supplier?->pic_name,
        );

        $payerDisplay = PermissionCatalog::formatUserDisplayWithRole($payment->payer, 'Finance Disburser');
        $detailLines = [];
        $this->pdf->appendWrappedInfoLine($detailLines, 'Branch: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.0, '0.07 0.09 0.15', 14.0);
        $this->pdf->appendWrappedInfoLine($detailLines, 'Type: '.$typeLabel, $innerMaxWidth);
        if ($payment->purchaseOrder) {
            $this->pdf->appendWrappedInfoLine($detailLines, 'Purchase Order: '.$payment->purchaseOrder->po_number, $innerMaxWidth);
        }
        if ($payment->journalEntry) {
            $this->pdf->appendWrappedInfoLine($detailLines, 'GL Journal: '.$payment->journalEntry->journal_number, $innerMaxWidth);
        }
        $this->pdf->appendWrappedInfoLine($detailLines, 'Paid By: '.$payerDisplay, $innerMaxWidth);

        $cards = $this->pdf->drawTwoColumnInfoCards($y, 'PAID TO SUPPLIER', $supplierLines, 'DISBURSEMENT METADATA', $detailLines, $colGap);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $tableRows = [];
        foreach ($payment->allocations as $alloc) {
            /** @var ApPaymentAllocation $alloc */
            $bill = $alloc->supplierBill;
            $tableRows[] = [
                'title' => 'Supplier Bill Settlement',
                'sku' => $bill?->bill_number ?? '-',
                'cells' => [
                    ['x' => 380.0, 'text' => $bill?->due_date?->format('d M Y') ?? '-', 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.35 0.39 0.46'],
                    ['x' => 465.0, 'text' => $this->pdf->formatIdr((float) ($bill?->total_amount ?? $alloc->allocated_amount)), 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.18 0.21 0.27'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr((float) $alloc->allocated_amount), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        if ($tableRows === []) {
            $tableRows[] = [
                'title' => 'Supplier Deposit / Prepayment Receivable (1125)',
                'sku' => $payment->purchaseOrder?->po_number ?? '1125-DEPOSIT',
                'cells' => [
                    ['x' => 380.0, 'text' => '-', 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.35 0.39 0.46'],
                    ['x' => 465.0, 'text' => $this->pdf->formatIdr((float) $payment->paid_amount), 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.18 0.21 0.27'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr((float) $payment->paid_amount), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        $this->pdf->drawLineItemsTable(
            $payment->payment_number,
            [
                ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
                ['label' => 'REFERENCE / ALLOCATION', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
                ['label' => 'DUE DATE', 'align' => 'right', 'x' => 380.0],
                ['label' => 'DOC TOTAL', 'align' => 'right', 'x' => 465.0],
                ['label' => 'ALLOCATED', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
            ],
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

        $noteText = ($payment->notes && trim($payment->notes) !== '')
            ? trim($payment->notes)
            : 'Official AP disbursement / supplier deposit voucher issued from branch cash/bank account.';

        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: $cards['right_x'],
            summaryWidth: $colWidth,
            notesTitle: 'DISBURSEMENT REMARKS',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $innerMaxWidth),
            summaryRows: [
                ['label' => 'Allocated to Bills', 'value' => $this->pdf->formatIdr((float) $payment->allocated_amount)],
                ['label' => 'Unallocated Credit (1125)', 'value' => $this->pdf->formatIdr((float) $payment->unallocated_amount)],
            ],
            grandLabel: 'TOTAL DISBURSED',
            grandValue: $this->pdf->formatIdr((float) $payment->paid_amount),
        );
        $stream .= $midCards['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | AP Payment Voucher '.$payment->payment_number);

        return $this->pdf->compilePdf($pages);
    }
}
