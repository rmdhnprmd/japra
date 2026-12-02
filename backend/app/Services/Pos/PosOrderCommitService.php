<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\JournalEntry;
use App\Models\PosOrder;
use App\Models\PosOrderLine;
use App\Models\Product;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Symfony\Component\Uid\Uuid;

/**
 * Atomically inserts immutable POS orders & lines, delegates stock deduction & GL posting,
 * and flags concurrent Stock Opname & locked-period tax amendments.
 */
final class PosOrderCommitService
{
    public function __construct(
        private readonly PosOrderLineProcessor $lineProcessor,
        private readonly PosOrderJournalPoster $journalPoster,
        private readonly PosPeriodAndTaxService $periodAndTax,
    ) {}

    /**
     * @param  list<array{
     *   product: Product,
     *   uom_name: string,
     *   conversion: float,
     *   qty: float,
     *   unit_price_snapshot: float,
     *   tax_rate_snapshot: float,
     *   discount_amount: float,
     *   line_total: float,
     *   note?: ?string
     * }>  $resolvedLines
     * @param  array<string, mixed>  $orderMeta
     * @return array{order: PosOrder, journal: JournalEntry, negative_stock_skus: list<string>, concurrent_opname_count: int}
     */
    public function commitImmutableOrder(
        string $tenantId,
        Branch $branch,
        string $shiftId,
        string $deviceId,
        string $actorId,
        array $resolvedLines,
        array $orderMeta,
    ): array {
        $orderId = (string) ($orderMeta['order_id'] ?? Uuid::v7()->toRfc4122());
        $txTime = $orderMeta['transaction_timestamp'] instanceof CarbonInterface
            ? $orderMeta['transaction_timestamp']
            : Carbon::parse((string) ($orderMeta['transaction_timestamp'] ?? now()));

        $subtotal = round((float) $orderMeta['subtotal_amount'], 4);
        $discount = round((float) ($orderMeta['discount_amount'] ?? 0), 4);
        $taxAmount = round((float) ($orderMeta['tax_amount'] ?? 0), 4);
        $serviceCharge = round((float) ($orderMeta['service_charge_amount'] ?? 0), 4);
        $totalAmount = round((float) $orderMeta['total_amount'], 4);
        $feeAmount = round((float) ($orderMeta['fee_amount'] ?? 0), 4);
        $rawMethod = strtoupper(trim((string) ($orderMeta['payment_method'] ?? 'CASH')));
        $paymentMethod = match ($rawMethod) {
            'CASH', 'QRIS', 'CARD', 'DEBIT_CARD', 'TRANSFER', 'EWALLET', 'SPLIT' => $rawMethod,
            'DEBIT' => 'DEBIT_CARD',
            'BANK_TRANSFER' => 'TRANSFER',
            default => 'CASH',
        };

        $resolvedPeriod = $this->periodAndTax->resolvePostingDate($tenantId, $branch->id, $txTime);
        $postingDate = $resolvedPeriod['posting_date'];
        $lockedPeriodYm = $resolvedPeriod['locked_period_ym'];

        $processed = $this->lineProcessor->processLines($tenantId, $branch->id, $orderId, $resolvedLines, $txTime);
        $negativeSkus = $processed['negative_skus'];

        $je = $this->journalPoster->postSaleJournal(
            tenantId: $tenantId,
            branchId: $branch->id,
            actorId: $actorId,
            orderId: $orderId,
            receiptNumber: (string) $orderMeta['receipt_number'],
            paymentMethod: $paymentMethod,
            totalAmount: $totalAmount,
            taxAmount: $taxAmount,
            feeAmount: $feeAmount,
            totalCogs: $processed['total_cogs'],
            postingDate: $postingDate,
            idempotencyKey: isset($orderMeta['client_generated_uuid']) ? (string) $orderMeta['client_generated_uuid'] : null,
        );

        $snapshot = is_array($orderMeta['snapshot'] ?? null) ? $orderMeta['snapshot'] : [];
        if ($negativeSkus !== []) {
            $snapshot['negative_stock_reconciliation'] = true;
            $snapshot['negative_stock_skus'] = $negativeSkus;
        }

        $order = PosOrder::create([
            'id' => $orderId,
            'tenant_id' => $tenantId,
            'branch_id' => $branch->id,
            'pos_shift_id' => $shiftId,
            'device_id' => $deviceId,
            'cashier_user_id' => $orderMeta['cashier_user_id'] ?? $actorId,
            'customer_id' => $orderMeta['customer_id'] ?? null,
            'journal_entry_id' => $je->id,
            'client_generated_uuid' => (string) $orderMeta['client_generated_uuid'],
            'aborted_qris_intent_id' => $orderMeta['aborted_qris_intent_id'] ?? null,
            'receipt_number' => (string) $orderMeta['receipt_number'],
            'payment_method' => $paymentMethod,
            'subtotal_amount' => number_format($subtotal, 4, '.', ''),
            'discount_amount' => number_format($discount, 4, '.', ''),
            'tax_amount' => number_format($taxAmount, 4, '.', ''),
            'service_charge_amount' => number_format($serviceCharge, 4, '.', ''),
            'total_amount' => number_format($totalAmount, 4, '.', ''),
            'status' => 'COMMITTED',
            'transaction_timestamp' => $txTime,
            'posting_date' => $postingDate->toDateString(),
            'synced_at' => now(),
            'snapshot' => $snapshot,
            'is_sample_data' => false,
        ]);

        foreach ($processed['line_payloads'] as $lp) {
            PosOrderLine::create($lp);
        }

        $concurrentCount = 0;
        foreach ($processed['concurrent_candidates'] as $cand) {
            $concurrentCount += $this->periodAndTax->flagConcurrentOpnameIfAny(
                tenantId: $tenantId,
                branchId: $branch->id,
                posOrderId: $order->id,
                productId: $cand['product_id'],
                qtyDelta: $cand['qty_delta'],
                txTimestamp: $txTime,
            );
        }

        $this->periodAndTax->recordTaxAmendmentIfLockedPeriod(
            tenantId: $tenantId,
            branchId: $branch->id,
            actorId: $actorId,
            lockedPeriodYm: $lockedPeriodYm,
            posOrderId: $order->id,
            subtotalAfterDiscount: max(0.0, $subtotal - $discount),
            taxAmount: $taxAmount,
            taxScheme: (string) ($branch->tax_scheme ?? 'PPN'),
        );

        return [
            'order' => $order->load('lines'),
            'journal' => $je,
            'negative_stock_skus' => $negativeSkus,
            'concurrent_opname_count' => $concurrentCount,
        ];
    }
}
