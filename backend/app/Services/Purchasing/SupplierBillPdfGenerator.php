<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates an A4 PDF Supplier Bill / AP Voucher document.
 */
final class SupplierBillPdfGenerator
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

    public function generate(Tenant $tenant, SupplierBill $bill): string
    {
        $bill->loadMissing(['branch.businessUnit', 'supplier', 'purchaseOrder', 'creator', 'verifier', 'approver', 'lines']);
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($bill->branch?->timezone, $tenant->default_timezone);
        $brand = $this->brandResolver->resolve($tenant, $bill->branch?->businessUnit, $bill->branch);
        $branchLabel = $this->pdf->formatBranchLabel($brand);
        $watermark = match ($bill->status) {
            'DRAFT' => 'DRAFT',
            'CANCELLED' => 'CANCELLED',
            default => null,
        };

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

        $header = $this->pdf->drawBrandHeader($brand, 'ACCOUNTS PAYABLE VOUCHER', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock('SUPPLIER BILL', $bill->bill_number, null, null, $y);
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'BILL NUMBER', 'value' => $bill->bill_number, 'mono' => true],
            ['label' => 'ISSUE DATE', 'value' => $this->pdf->formatWorkspaceTimestamp($bill->created_at, $timezone)],
            ['label' => 'DUE DATE', 'value' => $bill->due_date ? $bill->due_date->format('d M Y') : '-', 'mono' => true],
            ['label' => 'STATUS', 'value' => $this->pdf->formatStatusLabel($bill->status)],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        $colGap = 13.28;
        $colWidth = (A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;
        $supplier = $bill->supplier;

        $supplierLines = $this->pdf->buildPartyContactLines(
            name: $supplier?->name,
            code: $supplier?->code,
            address: null,
            email: $supplier?->contact_email,
            phone: $supplier?->phone_number,
            npwp: $supplier?->tax_id_npwp,
            maxWidth: $innerMaxWidth,
            fallbackName: 'Supplier',
            includeAddress: false,
            picName: $supplier?->pic_name,
        );

        $billingLines = [];
        $this->pdf->appendWrappedInfoLine($billingLines, 'Branch: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 13.0);
        if ($bill->purchaseOrder?->po_number) {
            $this->pdf->appendWrappedInfoLine($billingLines, 'PO Ref: '.$bill->purchaseOrder->po_number, $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.2, '0.28 0.32 0.38', 12.5);
        }
        if ($bill->vendor_invoice_no) {
            $this->pdf->appendWrappedInfoLine($billingLines, 'Vendor Inv: '.$bill->vendor_invoice_no, $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.2, '0.28 0.32 0.38', 12.5);
        }
        if ($bill->tax_invoice_no) {
            $this->pdf->appendWrappedInfoLine($billingLines, 'Tax Inv (Faktur): '.$bill->tax_invoice_no, $innerMaxWidth, A4PdfHelper::FONT_MONO, 8.2, '0.28 0.32 0.38', 12.5);
        }
        $this->pdf->appendWrappedInfoLine($billingLines, 'Prepared By: '.($bill->creator?->full_name ?? 'Purchasing Staff'), $innerMaxWidth, A4PdfHelper::FONT_SANS, 8.4, '0.28 0.32 0.38', 12.5);

        $cards = $this->pdf->drawTwoColumnInfoCards($y, 'VENDOR / SUPPLIER', $supplierLines, 'INVOICE & TAX METADATA', $billingLines, $colGap);
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        $rows = [];
        $subtotal = 0.0;
        foreach ($bill->lines as $line) {
            $qty = (float) $line->qty;
            $unitPrice = (float) $line->unit_price;
            $taxRate = (float) $line->tax_rate;
            $lineTotal = (float) $line->line_total;
            $subtotal += $qty * $unitPrice;

            $rows[] = [
                'title' => trim((string) $line->description) ?: 'Bill Item',
                'sku' => null,
                'cells' => [
                    ['x' => 338.0, 'text' => $this->pdf->formatQty($qty), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => 422.0, 'text' => $this->pdf->formatIdr($unitPrice), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => 464.0, 'text' => number_format($taxRate * 100, 0).'%', 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.35 0.39 0.46'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr($lineTotal), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.2, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        $this->pdf->drawLineItemsTable(
            $bill->bill_number,
            [
                ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
                ['label' => 'DESCRIPTION', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
                ['label' => 'QTY', 'align' => 'right', 'x' => 338.0],
                ['label' => 'UNIT PRICE', 'align' => 'right', 'x' => 422.0],
                ['label' => 'PPN', 'align' => 'right', 'x' => 464.0],
                ['label' => 'LINE TOTAL', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
            ],
            $rows,
            198.0,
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

        $totalAmount = (float) $bill->total_amount;
        $paidAmount = (float) $bill->paid_amount;
        $taxAmount = max(0.0, round($totalAmount - $subtotal, 2));
        $outstanding = max(0.0, round($totalAmount - $paidAmount, 2));

        $noteText = ($bill->notes && trim($bill->notes) !== '')
            ? trim($bill->notes)
            : 'Subject to 3-Way Match verification and authorized AP settlement.';

        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $colWidth,
            summaryX: $cards['right_x'],
            summaryWidth: $colWidth,
            notesTitle: 'BILLING NOTES',
            wrappedNotes: $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $innerMaxWidth),
            summaryRows: [
                ['label' => 'Subtotal', 'value' => $this->pdf->formatIdr($subtotal), 'color' => '0.12 0.15 0.20'],
                ['label' => 'PPN / Tax', 'value' => $this->pdf->formatIdr($taxAmount), 'color' => '0.12 0.15 0.20'],
                ['label' => 'Paid Amount', 'value' => $this->pdf->formatIdr($paidAmount), 'color' => '0.12 0.45 0.30'],
            ],
            grandLabel: 'OUTSTANDING AP',
            grandValue: $this->pdf->formatIdr($outstanding),
        );
        $stream .= $midCards['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Supplier Bill '.$bill->bill_number);

        return $this->pdf->compilePdf($pages);
    }
}
