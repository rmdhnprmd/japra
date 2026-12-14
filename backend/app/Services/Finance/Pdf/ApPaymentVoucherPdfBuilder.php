<?php

declare(strict_types=1);

namespace App\Services\Finance\Pdf;

use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use Illuminate\Database\Eloquent\Model;

/**
 * Renders an A4 PDF Voucher for a Supplier Bill / AP Payment.
 */
final class ApPaymentVoucherPdfBuilder
{
    public function __construct(
        private readonly FinancePdfSupport $support,
    ) {}

    public function generate(Tenant $tenant, SupplierBill $bill): string
    {
        if ($bill->exists) {
            $bill->loadMissing([
                'branch.businessUnit',
                'supplier',
                'purchaseOrder:id,po_number',
                'creator:id,full_name',
                'verifier:id,full_name',
                'approver:id,full_name',
                'payer:id,full_name',
                'lines',
            ]);
        }

        $pdf = $this->support->pdf();
        $branch = $this->support->related($bill, 'branch');
        $brand = $this->support->brandResolver()->resolve(
            $tenant,
            $branch instanceof Model ? $this->support->related($branch, 'businessUnit') : null,
            $branch,
        );
        $branchLabel = $pdf->formatBranchLabel($brand);
        $status = (string) ($bill->status ?: 'PENDING');
        $watermark = match (strtoupper($status)) {
            'DRAFT' => 'DRAFT',
            'CANCELLED' => 'CANCELLED',
            'PAID' => 'PAID',
            default => null,
        };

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

        $docNo = (string) ($bill->bill_number ?: $bill->id);
        $header = $pdf->drawBrandHeader($brand, 'AP PAYMENT VOUCHER', $y, $pageImages);
        $titleBlock = $pdf->drawDocumentTitleBlock(
            'AP VOUCHER',
            $docNo,
            $status,
            $this->support->resolveStatusTone($status),
            $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $po = $this->support->related($bill, 'purchaseOrder');
        $strip = $pdf->drawMetadataStrip($y, [
            ['label' => 'BILL NO', 'value' => $this->support->fitMeta($docNo, true), 'mono' => true],
            ['label' => 'PO REFERENCE', 'value' => $this->support->fitMeta((string) ($po?->po_number ?: '-'), true), 'mono' => true],
            ['label' => 'DUE DATE', 'value' => $bill->due_date?->toDateString() ?? '-'],
            ['label' => 'PAYMENT REF', 'value' => $this->support->fitMeta((string) ($bill->last_payment_reference ?: 'Unpaid'), true), 'mono' => true],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colWidth = ((A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X) - 13.28) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $supplier = $this->support->related($bill, 'supplier');
        $verifier = $this->support->related($bill, 'verifier');
        $approver = $this->support->related($bill, 'approver');
        $payer = $this->support->related($bill, 'payer');
        $leftLines = $pdf->buildPartyContactLines(
            name: $supplier?->name,
            code: $supplier?->code,
            address: $supplier?->address,
            email: $supplier?->contact_email,
            phone: $supplier?->phone_number,
            npwp: $supplier?->tax_id_npwp,
            maxWidth: $innerMaxWidth,
            fallbackName: 'Supplier',
            includeAddress: false,
        );
        if ($supplier !== null && ($supplier->bank_code || $supplier->bank_account_number)) {
            $bankInfo = trim(sprintf(
                'Bank: %s %s (%s)',
                $supplier->bank_code ?? '-',
                $supplier->bank_account_number ?? '-',
                $supplier->bank_account_holder ?? '-',
            ));
            $pdf->appendWrappedInfoLine($leftLines, $bankInfo, $innerMaxWidth, A4PdfHelper::FONT_MONO, 7.6, '0.24 0.23 0.56');
        }

        $rightLines = [];
        $pdf->appendWrappedInfoLine($rightLines, 'Branch: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.0, '0.07 0.09 0.15', 14.0);
        $pdf->appendWrappedInfoLine($rightLines, 'Vendor Inv: '.($bill->vendor_invoice_no ?: '-'), $innerMaxWidth);
        $pdf->appendWrappedInfoLine($rightLines, 'Tax Inv (Faktur): '.($bill->tax_invoice_no ?: '-'), $innerMaxWidth);
        $pdf->appendWrappedInfoLine($rightLines, 'Verified By: '.($verifier?->full_name ?: '-'), $innerMaxWidth);
        $pdf->appendWrappedInfoLine($rightLines, 'Approved By: '.($approver?->full_name ?: '-'), $innerMaxWidth);
        $pdf->appendWrappedInfoLine($rightLines, 'Paid By: '.($payer?->full_name ?: '-'), $innerMaxWidth);

        $cards = $pdf->drawTwoColumnInfoCards($y, 'PAYEE / SUPPLIER', $leftLines, 'DISBURSEMENT & AUDIT', $rightLines);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $rows = [];
        foreach ($bill->lines as $line) {
            $rows[] = [
                'title' => (string) ($line->description ?: 'Item'),
                'cells' => [
                    ['x' => 352.0, 'text' => $pdf->formatQty((float) $line->qty), 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => 432.0, 'text' => $pdf->formatIdr((float) $line->unit_price), 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => 480.0, 'text' => number_format((float) $line->tax_rate, 1).'%', 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $pdf->formatIdr((float) $line->line_total), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        if ($rows === []) {
            $rows[] = [
                'title' => 'Supplier Bill Total (No itemized lines attached)',
                'cells' => [
                    ['x' => 352.0, 'text' => '1', 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => 432.0, 'text' => $pdf->formatIdr((float) $bill->total_amount), 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => 480.0, 'text' => '-', 'font' => A4PdfHelper::FONT_MONO],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $pdf->formatIdr((float) $bill->total_amount), 'font' => A4PdfHelper::FONT_MONO_BOLD],
                ],
            ];
        }

        $columns = [
            ['label' => '#', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
            ['label' => 'DESCRIPTION', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
            ['label' => 'QTY', 'align' => 'right', 'x' => 352.0],
            ['label' => 'UNIT PRICE', 'align' => 'right', 'x' => 432.0],
            ['label' => 'TAX', 'align' => 'right', 'x' => 480.0],
            ['label' => 'LINE TOTAL', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
        ];

        $pdf->drawLineItemsTable(
            $docNo,
            $columns,
            $rows,
            210.0,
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

        $totalAmount = (float) $bill->total_amount;
        $paidAmount = (float) $bill->paid_amount;
        $remaining = strtoupper($status) === 'CANCELLED' ? 0.0 : max(0.0, round($totalAmount - $paidAmount, 4));

        $stripWidth = A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X;
        $notesWidth = ($stripWidth - 13.28) * 0.54;
        $summaryX = A4PdfHelper::MARGIN_X + $notesWidth + 13.28;
        $summaryWidth = $stripWidth - $notesWidth - 13.28;
        $wrappedNotes = $pdf->wrapMultilineTextByWidth(
            $bill->notes ?: 'Accounts Payable verification & disbursement record.',
            A4PdfHelper::FONT_SANS,
            8.5,
            $notesWidth - 24.0,
        );

        $totals = $pdf->drawNotesAndFinancialCards(
            $y,
            $notesWidth,
            $summaryX,
            $summaryWidth,
            'PAYMENT NOTES',
            $wrappedNotes,
            [
                ['label' => 'Total Bill Amount', 'value' => $pdf->formatIdr($totalAmount)],
                ['label' => 'Paid To Date', 'value' => $pdf->formatIdr($paidAmount), 'color' => '0.07 0.42 0.23'],
            ],
            'REMAINING BALANCE',
            $pdf->formatIdr($remaining),
        );
        $stream .= $totals['stream'];

        $flushPage();
        $pdf->stampPageFooters($pages, sprintf('AP VOUCHER | %s | %s', $docNo, $branchLabel));

        return $pdf->compilePdf($pages);
    }
}
