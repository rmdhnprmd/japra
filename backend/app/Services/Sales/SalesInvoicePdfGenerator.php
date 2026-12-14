<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Generates a self-contained A4 PDF Commercial Sales Invoice document with embedded
 * Urbanist and JetBrains Mono TrueType fonts.
 */
final class SalesInvoicePdfGenerator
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

    /**
     * Generates raw %PDF-1.4 bytes for the given SalesInvoice.
     */
    public function generate(Tenant $tenant, SalesInvoice $invoice): string
    {
        $relations = ['branch.businessUnit', 'customer', 'salesOrder', 'lines.product'];
        if ($invoice->exists) {
            $relations[] = 'creator.roles:id,code,name,base_built_in_code';
            $relations[] = 'verifier.roles:id,code,name,base_built_in_code';
        } else {
            $relations[] = 'creator';
            $relations[] = 'verifier';
        }
        $invoice->loadMissing($relations);

        $brand = $this->brandResolver->resolve($tenant, $invoice->branch?->businessUnit, $invoice->branch);
        $branchLabel = $this->pdf->formatBranchLabel($brand);
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($invoice->branch?->timezone, $tenant->default_timezone);

        $pages = [];
        $stream = '';
        /** @var array<string, array{width: int, height: int, data: string}> $pageImages */
        $pageImages = [];
        $y = 788.0;

        $startPage = function () use (&$stream, &$pageImages, &$y, $invoice): void {
            $pageImages = [];
            $y = 788.0;
            $stream = $this->pdf->beginPageStream($this->resolveWatermarkText($invoice->status));
        };

        $flushPage = function () use (&$pages, &$stream, &$pageImages): void {
            if ($stream !== '') {
                $pages[] = ['stream' => $stream, 'images' => $pageImages];
                $stream = '';
                $pageImages = [];
            }
        };

        $startPage();

        // 1. Executive Header
        $header = $this->pdf->drawBrandHeader($brand, 'COMMERCIAL SALES INVOICE', $y, $pageImages);
        $titleBlock = $this->pdf->drawDocumentTitleBlock(
            'SALES INVOICE',
            $invoice->invoice_number,
            null,
            null,
            $y,
        );
        $stream .= $header['stream'].$titleBlock['stream'];
        $y = min($header['bottom_y'], $titleBlock['bottom_y']) - 12.0;

        // 2. Quick Metadata Strip
        $dueDateLabel = $invoice->due_date?->format('d M Y') ?? 'On Receipt';
        $taxInvoiceLabel = ($invoice->tax_invoice_no && trim($invoice->tax_invoice_no) !== '')
            ? trim($invoice->tax_invoice_no)
            : ($invoice->salesOrder?->so_number ?: 'Direct Invoice');

        $strip = $this->pdf->drawMetadataStrip($y, [
            ['label' => 'INVOICE NUMBER', 'value' => $invoice->invoice_number, 'mono' => true],
            ['label' => 'ISSUE DATE', 'value' => $this->pdf->formatWorkspaceTimestamp($invoice->created_at, $timezone)],
            ['label' => 'DUE DATE', 'value' => $dueDateLabel],
            ['label' => 'TAX INVOICE / SO', 'value' => $taxInvoiceLabel, 'mono' => true],
        ]);
        $stream .= $strip['stream'];
        $y = $strip['bottom_y'] - 14.0;

        // 3. Side-by-Side Bento Cards: Customer & Billing/AR Reference
        $colGap = 13.28;
        $stripWidth = A4PdfHelper::RIGHT_X - A4PdfHelper::MARGIN_X;
        $colWidth = ($stripWidth - $colGap) / 2.0;
        $innerMaxWidth = $colWidth - 24.0;

        $customer = $invoice->customer;
        $customerLines = $this->pdf->buildPartyContactLines(
            name: $customer?->name,
            code: null,
            address: $customer?->address,
            email: $customer?->contact_email,
            phone: $customer?->phone_number,
            npwp: $customer?->tax_id_npwp,
            maxWidth: $innerMaxWidth,
            picName: $customer?->pic_name,
        );

        $soLabel = $invoice->salesOrder?->so_number ?: 'Manual';
        $preparedByDisplay = PermissionCatalog::formatUserDisplayWithRole($invoice->creator, 'Accountant');
        $verifierDisplay = $invoice->verifier
            ? PermissionCatalog::formatUserDisplayWithRole($invoice->verifier, 'Authorized')
            : 'Pending';

        $billingLines = [];
        $this->pdf->appendWrappedInfoLine($billingLines, 'Issued From: '.$branchLabel, $innerMaxWidth, A4PdfHelper::FONT_SANS_BOLD, 9.2, '0.07 0.09 0.15', 14.5);
        $billingLines[] = ['text' => 'Sales Order: '.$soLabel, 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];
        $this->pdf->appendWrappedInfoLine($billingLines, 'Prepared By: '.$preparedByDisplay, $innerMaxWidth);
        $this->pdf->appendWrappedInfoLine($billingLines, 'AR Verified By: '.$verifierDisplay, $innerMaxWidth);

        $cards = $this->pdf->drawTwoColumnInfoCards(
            $y,
            'BILL TO / CUSTOMER',
            $customerLines,
            'BILLING & AR REFERENCE',
            $billingLines,
            $colGap,
        );
        $stream .= $cards['stream'];
        $y = $cards['bottom_y'] - 15.0;

        // 4. Line Items Table
        $subtotal = 0.0;
        $rows = [];
        foreach ($invoice->lines as $line) {
            $qty = (float) $line->qty;
            $unitPrice = (float) $line->unit_price;
            $taxRate = (float) $line->tax_rate;
            $lineTotal = (float) $line->line_total;
            $subtotal += $qty * $unitPrice;

            $rows[] = [
                'title' => trim((string) ($line->description ?? 'Item')),
                'sku' => $line->product?->sku,
                'cells' => [
                    ['x' => 338.0, 'text' => $this->pdf->formatQty($qty), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => 422.0, 'text' => $this->pdf->formatIdr($unitPrice), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => 464.0, 'text' => number_format($taxRate * 100, 0).'%', 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.35 0.39 0.46'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr($lineTotal), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.2, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        $this->pdf->drawLineItemsTable(
            $invoice->invoice_number,
            [
                ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
                ['label' => 'ITEM DESCRIPTION', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
                ['label' => 'QTY', 'align' => 'right', 'x' => 338.0],
                ['label' => 'UNIT PRICE', 'align' => 'right', 'x' => 422.0],
                ['label' => 'PPN', 'align' => 'right', 'x' => 464.0],
                ['label' => 'LINE TOTAL', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
            ],
            $rows,
            198.0,
            140.0,
            $stream,
            $y,
            static function () use ($flushPage, $startPage): void {
                $flushPage();
                $startPage();
            },
        );

        $totalAmount = (float) $invoice->total_amount;
        $paidAmount = (float) $invoice->paid_amount;
        $creditedAmount = (float) $invoice->credited_amount;
        $taxAmount = max(0.0, round($totalAmount - $subtotal, 2));
        $openBalance = max(0.0, round($totalAmount - $paidAmount - $creditedAmount, 2));
        $arRef = ($invoice->ar_payment_reference && trim($invoice->ar_payment_reference) !== '')
            ? trim($invoice->ar_payment_reference)
            : null;

        // 5. Notes & Settlement Summary Card
        $summaryRows = [
            ['label' => 'Subtotal (Excl. Tax)', 'value' => $this->pdf->formatIdr($subtotal), 'color' => '0.12 0.15 0.20'],
            ['label' => 'PPN / Tax', 'value' => $this->pdf->formatIdr($taxAmount), 'color' => '0.12 0.15 0.20'],
            ['label' => 'Total Invoice', 'value' => $this->pdf->formatIdr($totalAmount), 'color' => '0.12 0.15 0.20'],
            ['label' => 'Paid Amount', 'value' => $this->pdf->formatIdr($paidAmount), 'color' => '0.07 0.42 0.23'],
            ['label' => 'Credited Amount', 'value' => $this->pdf->formatIdr($creditedAmount), 'color' => '0.12 0.15 0.20'],
        ];
        if ($arRef !== null) {
            $summaryRows[] = ['label' => 'AR Ref', 'value' => $arRef, 'color' => '0.12 0.15 0.20'];
        }

        $summaryRowStep = 16.5;
        $summaryHeight = 29.0 + 18.0 + (count($summaryRows) * $summaryRowStep) + 6.0;
        $summaryWidth = 249.0;
        $summaryX = A4PdfHelper::RIGHT_X - $summaryWidth;
        $notesWidth = $stripWidth - $summaryWidth - $colGap;

        $noteText = ($invoice->notes !== null && trim($invoice->notes) !== '')
            ? trim((string) $invoice->notes)
            : 'Please remit payment referencing the invoice number above prior to the due date.';
        $wrappedNotes = $this->pdf->wrapMultilineTextByWidth($noteText, A4PdfHelper::FONT_SANS, 8.5, $notesWidth - 24.0);
        $neededHeight = max($summaryHeight, 36.0 + (count($wrappedNotes) * 12.8) + 12.0);

        if ($y - 15.0 - $neededHeight < 52.0) {
            $flushPage();
            $startPage();
            $stream .= $this->pdf->text(A4PdfHelper::MARGIN_X, $y, $invoice->invoice_number.' (Settlement Summary)', A4PdfHelper::FONT_SANS_BOLD, 9.5, '0.30 0.33 0.38');
            $y -= 15.0;
        }
        $y -= 15.0;

        $midCards = $this->pdf->drawNotesAndFinancialCards(
            topY: $y,
            notesWidth: $notesWidth,
            summaryX: $summaryX,
            summaryWidth: $summaryWidth,
            notesTitle: 'NOTES & PAYMENT TERMS',
            wrappedNotes: $wrappedNotes,
            summaryRows: $summaryRows,
            grandLabel: 'OPEN AR BALANCE',
            grandValue: $this->pdf->formatIdr($openBalance),
            rowStep: $summaryRowStep,
        );
        $stream .= $midCards['stream'];

        $flushPage();
        $this->pdf->stampPageFooters($pages, $brand['brand_name'].' | Sales Invoice '.$invoice->invoice_number);

        return $this->pdf->compilePdf($pages);
    }

    private function resolveWatermarkText(string $status): ?string
    {
        return match ($status) {
            'DRAFT' => 'DRAFT',
            'VOIDED' => 'VOIDED',
            'OVERDUE' => 'OVERDUE',
            default => null,
        };
    }
}
