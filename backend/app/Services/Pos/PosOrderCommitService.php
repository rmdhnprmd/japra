<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\JournalEntry;
use App\Models\PosOrder;
use App\Models\PosOrderLine;
use App\Models\PosOrderPayment;
use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Symfony\Component\Uid\Uuid;

/**
 * Atomically inserts immutable POS orders, lines, and split-tender `pos_order_payments`,
 * delegates stock deduction, multi-channel GL posting, CRM Loyalty/Voucher triggers,
 * and flags concurrent Stock Opname & locked-period tax amendments.
 */
final class PosOrderCommitService
{
    public function __construct(
        private readonly PosOrderLineProcessor $lineProcessor,
        private readonly PosOrderJournalPoster $journalPoster,
        private readonly PosPeriodAndTaxService $periodAndTax,
        private readonly PosOrderPaymentResolver $paymentResolver,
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
     * @return array{order: PosOrder, journal: ?JournalEntry, negative_stock_skus: list<string>, concurrent_opname_count: int}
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

        $voucherCode = isset($orderMeta['voucher_code']) && is_string($orderMeta['voucher_code']) && trim($orderMeta['voucher_code']) !== ''
            ? strtoupper(trim($orderMeta['voucher_code']))
            : null;
        $voucherDiscount = round(max(0.0, (float) ($orderMeta['voucher_discount_amount'] ?? 0)), 4);
        $redeemedPoints = max(0, (int) ($orderMeta['redeemed_points'] ?? 0));
        $loyaltyRedeemAmount = round(max(0.0, (float) ($orderMeta['loyalty_redeem_amount'] ?? 0)), 4);
        $grossForVoucher = round(max($subtotal, (float) ($orderMeta['gross_for_voucher'] ?? $subtotal)), 4);

        $paymentResolution = $this->paymentResolver->resolve($tenantId, $branch->id, $orderMeta);
        $paymentMethod = $paymentResolution['order_payment_method'];
        $resolvedPayments = $paymentResolution['payments'];

        $resolvedPeriod = $this->periodAndTax->resolvePostingDate($tenantId, $branch->id, $txTime);
        $postingDate = $resolvedPeriod['posting_date'];
        $lockedPeriodYm = $resolvedPeriod['locked_period_ym'];

        $processed = $this->lineProcessor->processLines($tenantId, $branch->id, $orderId, $resolvedLines, $txTime);
        $negativeSkus = $processed['negative_skus'];

        $taxShortfall = ($totalAmount < $taxAmount && $loyaltyRedeemAmount > 0.0001)
            ? round(min($loyaltyRedeemAmount, $taxAmount - $totalAmount), 4)
            : 0.0;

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
            resolvedPayments: $resolvedPayments,
            loyaltyRedeemAmount: $loyaltyRedeemAmount,
        );

        $snapshot = is_array($orderMeta['snapshot'] ?? null) ? $orderMeta['snapshot'] : [];
        if ($negativeSkus !== []) {
            $snapshot['negative_stock_reconciliation'] = true;
            $snapshot['negative_stock_skus'] = $negativeSkus;
        }

        $tenant = Tenant::query()->findOrFail($tenantId);
        $actor = User::query()->where('tenant_id', $tenantId)->findOrFail($actorId);
        $customerId = isset($orderMeta['customer_id']) && is_string($orderMeta['customer_id']) && trim($orderMeta['customer_id']) !== ''
            ? trim($orderMeta['customer_id'])
            : null;

        $crmResult = $this->lineProcessor->processCrmLoyaltyAndVoucher(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            orderId: $orderId,
            receiptNumber: (string) $orderMeta['receipt_number'],
            customerId: $customerId,
            grossOrderAmountForVoucher: $grossForVoucher,
            netPayableAmount: $totalAmount,
            voucherCode: $voucherCode,
            redeemedPoints: $redeemedPoints,
            loyaltyRedeemAmount: $loyaltyRedeemAmount,
            txTime: $txTime,
            taxShortfall: $taxShortfall,
        );

        $order = PosOrder::create([
            'id' => $orderId,
            'tenant_id' => $tenantId,
            'branch_id' => $branch->id,
            'pos_shift_id' => $shiftId,
            'device_id' => $deviceId,
            'cashier_user_id' => $orderMeta['cashier_user_id'] ?? $actorId,
            'customer_id' => $customerId,
            'journal_entry_id' => $je?->id,
            'client_generated_uuid' => (string) $orderMeta['client_generated_uuid'],
            'aborted_qris_intent_id' => $orderMeta['aborted_qris_intent_id'] ?? null,
            'receipt_number' => (string) $orderMeta['receipt_number'],
            'payment_method' => $paymentMethod,
            'subtotal_amount' => number_format($subtotal, 4, '.', ''),
            'discount_amount' => number_format($discount, 4, '.', ''),
            'tax_amount' => number_format($taxAmount, 4, '.', ''),
            'service_charge_amount' => number_format($serviceCharge, 4, '.', ''),
            'total_amount' => number_format($totalAmount, 4, '.', ''),
            'voucher_code' => $voucherCode,
            'voucher_discount_amount' => number_format(max($voucherDiscount, $crmResult['voucher_discount_amount']), 4, '.', ''),
            'loyalty_points_redeemed' => $crmResult['loyalty_points_redeemed'] ?: $redeemedPoints,
            'loyalty_redeem_amount' => number_format($crmResult['loyalty_redeem_amount'] ?: $loyaltyRedeemAmount, 4, '.', ''),
            'loyalty_points_earned' => $crmResult['loyalty_points_earned'],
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

        foreach ($resolvedPayments as $rp) {
            PosOrderPayment::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'branch_id' => $branch->id,
                'pos_shift_id' => $shiftId,
                'pos_order_id' => $order->id,
                'pos_payment_channel_id' => $rp['pos_payment_channel_id'],
                'payment_method' => $rp['payment_method'],
                'card_type' => $rp['card_type'],
                'amount' => number_format((float) $rp['amount'], 4, '.', ''),
                'tendered_amount' => $rp['tendered_amount'] !== null ? number_format((float) $rp['tendered_amount'], 4, '.', '') : null,
                'change_amount' => number_format((float) $rp['change_amount'], 4, '.', ''),
                'mdr_rate_pct' => number_format((float) $rp['mdr_rate_pct'], 4, '.', ''),
                'mdr_amount' => number_format((float) $rp['mdr_amount'], 4, '.', ''),
                'is_mdr_booked_at_sale' => (bool) $rp['is_mdr_booked_at_sale'],
                'approval_code' => $rp['approval_code'],
                'rrn' => $rp['rrn'],
                'last4' => $rp['last4'],
                'reference_code' => $rp['reference_code'],
                'clearing_coa_id' => $rp['clearing_coa_id'],
                'is_sample_data' => false,
            ]);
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
            'order' => $order->load(['lines', 'payments.channel']),
            'journal' => $je,
            'negative_stock_skus' => $negativeSkus,
            'concurrent_opname_count' => $concurrentCount,
        ];
    }
}
