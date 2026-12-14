<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\SalesInvoice;
use App\Models\SalesInvoiceLine;
use App\Models\SalesOrder;
use App\Services\Sales\SalesDocumentSupportService;
use Symfony\Component\Uid\Uuid;

/**
 * Inserts Sales Invoice lines from a Sales Order or manual draft rows and calculates invoice totals.
 */
final class SalesInvoiceLineCalculator
{
    public function __construct(
        private readonly SalesDocumentSupportService $support,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $manualLines
     * @return array{0: float, 1: float, 2: float}
     */
    public function insertLines(string $tenantId, SalesInvoice $invoice, ?SalesOrder $salesOrder, array $manualLines): array
    {
        $subtotal = 0.0;
        $grandTotal = 0.0;

        if ($salesOrder instanceof SalesOrder) {
            foreach ($salesOrder->lines as $soLine) {
                $qty = (float) $soLine->ordered_qty;
                $price = (float) $soLine->unit_price;
                $discount = (float) $soLine->discount_amount;
                $taxRate = (float) $soLine->tax_rate;
                $calc = $this->support->calculateLineTotals($qty, $price, $discount, $taxRate);
                $effectiveUnitPrice = $qty > 0 ? round($calc['subtotal'] / $qty, 4) : $price;

                $subtotal += $calc['subtotal'];
                $grandTotal += $calc['total'];

                $this->persistLine(
                    tenantId: $tenantId,
                    invoiceId: $invoice->id,
                    salesOrderLineId: $soLine->id,
                    productId: $soLine->product_id,
                    description: $soLine->product?->name ?? 'Sales Order Item',
                    qty: $qty,
                    unitPrice: $effectiveUnitPrice,
                    taxRate: $taxRate,
                    lineTotal: $calc['total'],
                );
            }

            return $this->finalizeTotals($subtotal, $grandTotal);
        }

        foreach ($manualLines as $row) {
            $qty = round((float) $row['qty'], 4);
            $price = round((float) $row['unit_price'], 4);
            $taxRate = (float) ($row['tax_rate'] ?? 0.11);
            $calc = $this->support->calculateLineTotals($qty, $price, 0.0, $taxRate);

            $subtotal += $calc['subtotal'];
            $grandTotal += $calc['total'];

            $this->persistLine(
                tenantId: $tenantId,
                invoiceId: $invoice->id,
                salesOrderLineId: null,
                productId: $row['product_id'] ?? null,
                description: trim((string) $row['description']),
                qty: $qty,
                unitPrice: $price,
                taxRate: $taxRate,
                lineTotal: $calc['total'],
            );
        }

        return $this->finalizeTotals($subtotal, $grandTotal);
    }

    /**
     * @param  iterable<int, SalesInvoiceLine>  $lines
     * @return array{0: float, 1: float, 2: float}
     */
    public function summarizePersistedLines(iterable $lines): array
    {
        $subtotal = 0.0;
        $grandTotal = 0.0;

        foreach ($lines as $line) {
            $lineTotal = round((float) $line->line_total, 4);
            $taxRate = (float) $line->tax_rate;
            $lineSub = $taxRate <= 0.0
                ? $lineTotal
                : min($lineTotal, round((float) $line->qty * (float) $line->unit_price, 4));

            $subtotal += $lineSub;
            $grandTotal += $lineTotal;
        }

        return $this->finalizeTotals($subtotal, $grandTotal);
    }

    private function persistLine(
        string $tenantId,
        string $invoiceId,
        ?string $salesOrderLineId,
        ?string $productId,
        string $description,
        float $qty,
        float $unitPrice,
        float $taxRate,
        float $lineTotal,
    ): void {
        SalesInvoiceLine::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'sales_invoice_id' => $invoiceId,
            'sales_order_line_id' => $salesOrderLineId,
            'product_id' => $productId,
            'description' => $description,
            'qty' => number_format($qty, 4, '.', ''),
            'unit_price' => number_format($unitPrice, 4, '.', ''),
            'tax_rate' => number_format($taxRate, 4, '.', ''),
            'line_total' => number_format($lineTotal, 4, '.', ''),
            'is_sample_data' => false,
        ]);
    }

    /**
     * @return array{0: float, 1: float, 2: float}
     */
    private function finalizeTotals(float $subtotal, float $grandTotal): array
    {
        $grand = round($grandTotal, 4);
        $sub = min(round($subtotal, 4), $grand);

        return [$sub, round($grand - $sub, 4), $grand];
    }
}
