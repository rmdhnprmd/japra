<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\DeliveryOrderLine;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceLine;
use App\Models\SalesOrder;
use App\Models\SalesOrderLine;
use App\Services\Sales\SalesDocumentSupportService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Inserts Sales Invoice lines across FULL, DO_BASED, PROGRESS_TERMIN, and manual modes.
 */
final class SalesInvoiceLineCalculator
{
    public function __construct(
        private readonly SalesDocumentSupportService $support,
    ) {}

    /**
     * Backward-compatible entrypoint for full SO or manual invoice lines.
     *
     * @param  list<array<string, mixed>>  $manualLines
     * @return array{0: float, 1: float, 2: float}
     */
    public function insertLines(string $tenantId, SalesInvoice $invoice, ?SalesOrder $salesOrder, array $manualLines): array
    {
        if ($salesOrder instanceof SalesOrder) {
            return $this->insertLinesFromRemainingSo($tenantId, $invoice, $salesOrder, $salesOrder->lines);
        }

        return $this->insertManualLines($tenantId, $invoice, $manualLines);
    }

    /**
     * @param  Collection<int, SalesOrderLine>  $lockedSoLines
     * @return array{0: float, 1: float, 2: float}
     */
    public function insertLinesFromRemainingSo(
        string $tenantId,
        SalesInvoice $invoice,
        SalesOrder $salesOrder,
        Collection $lockedSoLines,
    ): array {
        $subtotal = 0.0;
        $grandTotal = 0.0;

        foreach ($lockedSoLines as $soLine) {
            $orderedQty = (float) $soLine->ordered_qty;
            $alreadyInvoiced = (float) $soLine->invoiced_qty;
            $remainingQty = round($orderedQty - $alreadyInvoiced, 4);
            if ($remainingQty <= 0.0001) {
                continue;
            }

            $totals = $this->calculateSoPortionTotals($tenantId, $invoice->id, $soLine, $remainingQty, true);
            $effectiveUnitPrice = $remainingQty > 0 ? round($totals['subtotal'] / $remainingQty, 4) : (float) $soLine->unit_price;

            $subtotal += $totals['subtotal'];
            $grandTotal += $totals['total'];

            $this->persistLine(
                tenantId: $tenantId,
                invoiceId: $invoice->id,
                salesOrderLineId: $soLine->id,
                deliveryOrderLineId: null,
                productId: $soLine->product_id,
                description: $soLine->product?->name ?? 'Sales Order Item',
                qty: $remainingQty,
                unitPrice: $effectiveUnitPrice,
                taxRate: (float) $soLine->tax_rate,
                lineTotal: $totals['total'],
            );

            $soLine->forceFill([
                'invoiced_qty' => number_format($orderedQty, 4, '.', ''),
            ])->save();
        }

        return $this->finalizeTotals($subtotal, $grandTotal);
    }

    /**
     * @param  list<array{doLine: DeliveryOrderLine, soLine: SalesOrderLine, qty: float}>  $billPlan
     * @return array{0: float, 1: float, 2: float}
     */
    public function insertLinesFromDeliveryOrders(
        string $tenantId,
        SalesInvoice $invoice,
        array $billPlan,
    ): array {
        $subtotal = 0.0;
        $grandTotal = 0.0;

        foreach ($billPlan as $item) {
            /** @var DeliveryOrderLine $doLine */
            $doLine = $item['doLine'];
            /** @var SalesOrderLine $soLine */
            $soLine = $item['soLine'];
            $qty = round($item['qty'], 4);

            $soOrdered = (float) $soLine->ordered_qty;
            $soRemainingAfter = round($soOrdered - ((float) $soLine->invoiced_qty + $qty), 4);
            $completesSoLine = $soRemainingAfter <= 0.0001;

            $totals = $this->calculateSoPortionTotals($tenantId, $invoice->id, $soLine, $qty, $completesSoLine);
            $effectiveUnitPrice = $qty > 0 ? round($totals['subtotal'] / $qty, 4) : (float) $soLine->unit_price;

            $subtotal += $totals['subtotal'];
            $grandTotal += $totals['total'];

            $this->persistLine(
                tenantId: $tenantId,
                invoiceId: $invoice->id,
                salesOrderLineId: $soLine->id,
                deliveryOrderLineId: $doLine->id,
                productId: $soLine->product_id,
                description: $soLine->product?->name ?? 'Delivery Order Item',
                qty: $qty,
                unitPrice: $effectiveUnitPrice,
                taxRate: (float) $soLine->tax_rate,
                lineTotal: $totals['total'],
            );

            $newDoInvoiced = min((float) $doLine->dispatched_qty, round((float) $doLine->invoiced_qty + $qty, 4));
            $doLine->forceFill([
                'invoiced_qty' => number_format($newDoInvoiced, 4, '.', ''),
            ])->save();

            $newSoInvoiced = min($soOrdered, round((float) $soLine->invoiced_qty + $qty, 4));
            $soLine->forceFill([
                'invoiced_qty' => number_format($newSoInvoiced, 4, '.', ''),
            ])->save();
        }

        return $this->finalizeTotals($subtotal, $grandTotal);
    }

    /**
     * @param  Collection<int, SalesOrderLine>  $lockedSoLines
     * @return array{0: float, 1: float, 2: float}
     */
    public function insertLinesFromProgressTermin(
        string $tenantId,
        SalesInvoice $invoice,
        Collection $lockedSoLines,
        float $progressPercent,
        float $usedProgressPercent,
        ?string $progressLabel,
    ): array {
        $subtotal = 0.0;
        $grandTotal = 0.0;
        $isFinalTermin = ($usedProgressPercent + $progressPercent) >= 99.9999;
        $pctText = rtrim(rtrim(number_format($progressPercent, 2, '.', ''), '0'), '.');
        $labelSuffix = trim((string) ($progressLabel ?? '')) !== '' ? trim((string) $progressLabel) : "Termin {$pctText}%";

        foreach ($lockedSoLines as $soLine) {
            $orderedQty = (float) $soLine->ordered_qty;
            $fullSub = max(0.0, round($orderedQty * (float) $soLine->unit_price - (float) $soLine->discount_amount, 4));
            $fullTotal = round((float) $soLine->line_total, 4);
            $taxRate = (float) $soLine->tax_rate;

            if ($isFinalTermin) {
                [$alreadySub, $alreadyTotal] = $this->alreadyBilledForSoLine($tenantId, $invoice->id, $soLine->id);
                $terminTotal = max(0.0, round($fullTotal - $alreadyTotal, 4));
                $terminSub = $taxRate <= 0.0
                    ? $terminTotal
                    : min($terminTotal, max(0.0, round($fullSub - $alreadySub, 4)));
            } else {
                $terminSub = round($fullSub * ($progressPercent / 100.0), 4);
                $terminTotal = round($terminSub * (1.0 + $taxRate), 4);
            }

            $subtotal += $terminSub;
            $grandTotal += $terminTotal;

            $productName = $soLine->product?->name ?? 'Sales Order Item';
            $this->persistLine(
                tenantId: $tenantId,
                invoiceId: $invoice->id,
                salesOrderLineId: $soLine->id,
                deliveryOrderLineId: null,
                productId: $soLine->product_id,
                description: "{$productName} ({$labelSuffix})",
                qty: 1.0,
                unitPrice: $terminSub,
                taxRate: $taxRate,
                lineTotal: $terminTotal,
            );

            $newSoInvoiced = $isFinalTermin
                ? $orderedQty
                : min($orderedQty, round((float) $soLine->invoiced_qty + ($orderedQty * ($progressPercent / 100.0)), 4));
            $soLine->forceFill([
                'invoiced_qty' => number_format($newSoInvoiced, 4, '.', ''),
            ])->save();
        }

        return $this->finalizeTotals($subtotal, $grandTotal);
    }

    /**
     * @param  list<array<string, mixed>>  $manualLines
     * @return array{0: float, 1: float, 2: float}
     */
    public function insertManualLines(string $tenantId, SalesInvoice $invoice, array $manualLines): array
    {
        $subtotal = 0.0;
        $grandTotal = 0.0;

        foreach ($manualLines as $row) {
            $qty = round((float) $row['qty'], 4);
            $price = round((float) ($row['unit_price'] ?? 0.0), 4);
            $taxRate = (float) ($row['tax_rate'] ?? 0.11);
            $calc = $this->support->calculateLineTotals($qty, $price, 0.0, $taxRate);

            $subtotal += $calc['subtotal'];
            $grandTotal += $calc['total'];

            $this->persistLine(
                tenantId: $tenantId,
                invoiceId: $invoice->id,
                salesOrderLineId: null,
                deliveryOrderLineId: null,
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

    /**
     * @return array{subtotal: float, total: float}
     */
    private function calculateSoPortionTotals(
        string $tenantId,
        string $currentInvoiceId,
        SalesOrderLine $soLine,
        float $qty,
        bool $completesSoLine,
    ): array {
        $orderedQty = (float) $soLine->ordered_qty;
        $price = (float) $soLine->unit_price;
        $discount = (float) $soLine->discount_amount;
        $taxRate = (float) $soLine->tax_rate;

        if ($completesSoLine) {
            [$alreadySub, $alreadyTotal, $count] = $this->alreadyBilledForSoLine($tenantId, $currentInvoiceId, $soLine->id);
            if ($count > 0) {
                $fullSub = max(0.0, round($orderedQty * $price - $discount, 4));
                $fullTotal = round((float) $soLine->line_total, 4);
                $remTotal = max(0.0, round($fullTotal - $alreadyTotal, 4));
                $remSub = $taxRate <= 0.0
                    ? $remTotal
                    : min($remTotal, max(0.0, round($fullSub - $alreadySub, 4)));

                return ['subtotal' => $remSub, 'total' => $remTotal];
            }
        }

        $proRatedDiscount = $orderedQty > 0 ? round($discount * ($qty / $orderedQty), 4) : 0.0;
        $calc = $this->support->calculateLineTotals($qty, $price, $proRatedDiscount, $taxRate);

        return ['subtotal' => $calc['subtotal'], 'total' => $calc['total']];
    }

    /**
     * @return array{0: float, 1: float, 2: int}
     */
    private function alreadyBilledForSoLine(string $tenantId, string $excludeInvoiceId, string $soLineId): array
    {
        $row = DB::table('sales_invoice_lines as sil')
            ->join('sales_invoices as si', 'si.id', '=', 'sil.sales_invoice_id')
            ->where('sil.tenant_id', $tenantId)
            ->where('sil.sales_order_line_id', $soLineId)
            ->where('si.id', '!=', $excludeInvoiceId)
            ->where('si.status', '!=', 'VOIDED')
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(sil.qty * sil.unit_price), 0) as billed_sub, COALESCE(SUM(sil.line_total), 0) as billed_total')
            ->first();

        return [
            round((float) ($row->billed_sub ?? 0.0), 4),
            round((float) ($row->billed_total ?? 0.0), 4),
            (int) ($row->cnt ?? 0),
        ];
    }

    private function persistLine(
        string $tenantId,
        string $invoiceId,
        ?string $salesOrderLineId,
        ?string $deliveryOrderLineId,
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
            'delivery_order_line_id' => $deliveryOrderLineId,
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
