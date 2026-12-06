<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\Customer;
use App\Services\Pdf\A4PdfHelper;

/**
 * Shared A4 PDF table and financial summary layout builders for Sales Quotations and Sales Orders.
 */
final class SalesDocumentPdfSupport
{
    /**
     * Standard 7-column Commercial Sales line-items header layout (NO, Item/SKU, Qty, Unit Price, Disc, PPN, Line Total).
     *
     * @return list<array{label: string, align?: 'left'|'right', x: float}>
     */
    public static function commercialLineColumns(): array
    {
        return [
            ['label' => 'NO', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 10.0],
            ['label' => 'SKU / ITEM DESCRIPTION', 'align' => 'left', 'x' => A4PdfHelper::MARGIN_X + 34.0],
            ['label' => 'QTY', 'align' => 'right', 'x' => 312.0],
            ['label' => 'UNIT PRICE', 'align' => 'right', 'x' => 386.0],
            ['label' => 'DISC', 'align' => 'right', 'x' => 440.0],
            ['label' => 'PPN', 'align' => 'right', 'x' => 474.0],
            ['label' => 'LINE TOTAL', 'align' => 'right', 'x' => A4PdfHelper::RIGHT_X - 10.0],
        ];
    }

    /**
     * Maps iterable Sales Quotation or Sales Order lines into table rows while accumulating totals.
     *
     * @param  iterable<int, mixed>  $lines
     * @param  callable(mixed): float  $getQty
     * @return array{
     *   rows: list<array{title: string, sku: ?string, cells: list<array{x: float, text: string, font: string, size?: float, color?: string}>}>,
     *   gross_subtotal: float,
     *   line_discount_total: float
     * }
     */
    public static function buildCommercialLineRows(
        A4PdfHelper $pdf,
        iterable $lines,
        callable $getQty,
    ): array {
        $rows = [];
        $grossSubtotal = 0.0;
        $discountTotal = 0.0;

        foreach ($lines as $line) {
            $qty = (float) $getQty($line);
            $unitPrice = (float) $line->unit_price;
            $discountAmount = (float) $line->discount_amount;
            $taxRate = (float) $line->tax_rate;
            $lineTotal = (float) $line->line_total;
            $grossSubtotal += $qty * $unitPrice;
            $discountTotal += $discountAmount;

            $rows[] = [
                'title' => trim((string) ($line->product?->name ?? 'Product')),
                'sku' => $line->product?->sku,
                'cells' => [
                    ['x' => 312.0, 'text' => $pdf->formatQty($qty).' '.$line->uom_name, 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 7.8, 'color' => '0.18 0.21 0.27'],
                    ['x' => 386.0, 'text' => $pdf->formatIdr($unitPrice), 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.18 0.21 0.27'],
                    ['x' => 440.0, 'text' => $discountAmount > 0 ? $pdf->formatIdr($discountAmount) : '-', 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.6, 'color' => '0.35 0.39 0.46'],
                    ['x' => 474.0, 'text' => number_format($taxRate * 100, 0).'%', 'font' => A4PdfHelper::FONT_MONO, 'size' => 7.8, 'color' => '0.35 0.39 0.46'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $pdf->formatIdr($lineTotal), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        return [
            'rows' => $rows,
            'gross_subtotal' => $grossSubtotal,
            'line_discount_total' => $discountTotal,
        ];
    }

    /**
     * Builds Subtotal / Discount / PPN summary rows for Sales Quotations and Sales Orders.
     *
     * @return list<array{label: string, value: string, color?: string}>
     */
    public static function buildFinancialSummaryRows(
        A4PdfHelper $pdf,
        float $grossSubtotal,
        float $discountAmount,
        float $totalAmount,
    ): array {
        $netSubtotal = max(0.0, round($grossSubtotal - $discountAmount, 2));
        $taxAmount = max(0.0, round($totalAmount - $netSubtotal, 2));

        $rows = [
            ['label' => 'Subtotal', 'value' => $pdf->formatIdr($grossSubtotal), 'color' => '0.12 0.15 0.20'],
        ];
        if ($discountAmount > 0) {
            $rows[] = ['label' => 'Discount', 'value' => '-'.$pdf->formatIdr($discountAmount), 'color' => '0.60 0.12 0.12'];
        }
        $rows[] = ['label' => 'PPN / Tax', 'value' => $pdf->formatIdr($taxAmount), 'color' => '0.12 0.15 0.20'];

        return $rows;
    }

    /**
     * Builds the Customer Acceptance signature card payload, prioritizing PIC name with fallback to company name.
     *
     * @return array{title: string, signer: string, caption: string}
     */
    public static function resolveCustomerAcceptanceCard(?Customer $customer): array
    {
        $picName = $customer?->pic_name !== null ? trim($customer->pic_name) : '';
        $companyName = $customer?->name !== null ? trim($customer->name) : '';

        if ($picName !== '') {
            return [
                'title' => 'CUSTOMER ACCEPTANCE',
                'signer' => $picName,
                'caption' => $companyName !== ''
                    ? $companyName
                    : 'Authorized Signature & Date',
            ];
        }

        return [
            'title' => 'CUSTOMER ACCEPTANCE',
            'signer' => $companyName !== '' ? $companyName : 'Customer',
            'caption' => 'Authorized Signature & Date',
        ];
    }
}
