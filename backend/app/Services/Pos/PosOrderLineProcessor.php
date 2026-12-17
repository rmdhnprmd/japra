<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Actions\Crm\ManageLoyaltyAccountAction;
use App\Actions\Crm\ManageVoucherAction;
use App\Models\Branch;
use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Crm\CrmEntitlementGuard;
use App\Services\Inventory\InventoryValuationStrategy;
use App\Services\Warehouse\BatchAllocationService;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Deducts inventory stock (AVCO/FIFO/STANDARD) with auto-FEFO batch allocation,
 * builds `pos_order_lines` payloads, and atomically executes idempotent CRM Loyalty
 * earn/redeem & Voucher redemptions for committed POS orders.
 */
final class PosOrderLineProcessor
{
    public function __construct(
        private readonly InventoryValuationStrategy $valuation,
        private readonly BatchAllocationService $batchAllocation,
        private readonly ManageLoyaltyAccountAction $loyaltyAction,
        private readonly ManageVoucherAction $voucherAction,
        private readonly CrmEntitlementGuard $crmEntitlement,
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
     * @return array{
     *   line_payloads: list<array<string, mixed>>,
     *   total_cogs: float,
     *   negative_skus: list<string>,
     *   concurrent_candidates: list<array{product_id: string, qty_delta: float}>
     * }
     */
    public function processLines(
        string $tenantId,
        string $branchId,
        string $orderId,
        array $resolvedLines,
        CarbonInterface $txTime,
    ): array {
        $totalCogs = 0.0;
        $negativeSkus = [];
        $concurrentCandidates = [];
        $linePayloads = [];

        foreach ($resolvedLines as $line) {
            /** @var Product $product */
            $product = $line['product'];
            $baseQty = round((float) $line['qty'] * (float) $line['conversion'], 4);
            $unitCost = 0.0;
            $lineBatchId = null;
            $lineBinId = null;

            if ($product->is_stock_tracked && $baseQty > 0.0) {
                $usesBatch = (bool) ($product->track_batches || $product->track_batch_expiry);

                if ($usesBatch) {
                    $allocs = $this->batchAllocation->allocateForTransaction(
                        tenantId: $tenantId,
                        branchId: $branchId,
                        productId: $product->id,
                        qty: $baseQty,
                        referenceType: 'POS_ORDER',
                        referenceId: $orderId,
                        actorId: null,
                        strategy: 'FEFO',
                        excludeExpired: true,
                        allowShortfall: true,
                        notes: 'POS auto-FEFO deduction',
                    );
                    $lineBatchId = $allocs[0]['batch_id'] ?? null;
                    $lineBinId = $allocs[0]['bin_id'] ?? null;
                    $allocatedSum = 0.0;
                    $lineTotalCost = 0.0;
                    $lastStock = null;

                    foreach ($allocs as $alloc) {
                        $out = $this->valuation->recordOutbound(
                            tenantId: $tenantId,
                            branchId: $branchId,
                            productId: $product->id,
                            outQty: $alloc['qty'],
                            movementType: 'POS_SALE',
                            referenceType: 'POS_ORDER',
                            referenceId: $orderId,
                            occurredAt: $txTime,
                            allowNegative: true,
                            batchId: $alloc['batch_id'],
                            binId: $alloc['bin_id'],
                        );
                        $allocatedSum = round($allocatedSum + $alloc['qty'], 4);
                        $lineTotalCost += $out['total_cost'];
                        $lastStock = $out['stock'];
                    }

                    $shortfall = max(0.0, round($baseQty - $allocatedSum, 4));
                    if ($shortfall > 0.0001) {
                        $out = $this->valuation->recordOutbound(
                            tenantId: $tenantId,
                            branchId: $branchId,
                            productId: $product->id,
                            outQty: $shortfall,
                            movementType: 'POS_SALE',
                            referenceType: 'POS_ORDER',
                            referenceId: $orderId,
                            occurredAt: $txTime,
                            allowNegative: true,
                        );
                        $lineTotalCost += $out['total_cost'];
                        $lastStock = $out['stock'];
                    }

                    $unitCost = $baseQty > 0.0 ? round($lineTotalCost / $baseQty, 4) : 0.0;
                    $totalCogs += $lineTotalCost;

                    if ($lastStock !== null && (float) $lastStock->on_hand_qty < 0.0) {
                        $negativeSkus[] = $product->sku;
                    }
                } else {
                    $out = $this->valuation->recordOutbound(
                        tenantId: $tenantId,
                        branchId: $branchId,
                        productId: $product->id,
                        outQty: $baseQty,
                        movementType: 'POS_SALE',
                        referenceType: 'POS_ORDER',
                        referenceId: $orderId,
                        occurredAt: $txTime,
                        allowNegative: true,
                    );

                    $unitCost = $out['unit_cost'];
                    $totalCogs += $out['total_cost'];

                    if ((float) $out['stock']->on_hand_qty < 0.0) {
                        $negativeSkus[] = $product->sku;
                    }
                }

                $concurrentCandidates[] = ['product_id' => $product->id, 'qty_delta' => $baseQty];
            }

            $linePayloads[] = [
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'pos_order_id' => $orderId,
                'product_id' => $product->id,
                'batch_id' => $lineBatchId,
                'bin_id' => $lineBinId,
                'uom_name' => $line['uom_name'],
                'qty' => number_format((float) $line['qty'], 4, '.', ''),
                'base_qty' => number_format($baseQty, 4, '.', ''),
                'unit_price_snapshot' => number_format((float) $line['unit_price_snapshot'], 4, '.', ''),
                'tax_rate_snapshot' => number_format((float) $line['tax_rate_snapshot'], 4, '.', ''),
                'cogs_unit_cost' => number_format($unitCost, 4, '.', ''),
                'discount_amount' => number_format((float) ($line['discount_amount'] ?? 0), 4, '.', ''),
                'line_total' => number_format((float) $line['line_total'], 4, '.', ''),
                'note' => isset($line['note']) && is_string($line['note']) && trim($line['note']) !== ''
                    ? mb_substr(trim($line['note']), 0, 160)
                    : null,
                'is_sample_data' => false,
            ];
        }

        return [
            'line_payloads' => $linePayloads,
            'total_cogs' => $totalCogs,
            'negative_skus' => $negativeSkus,
            'concurrent_candidates' => $concurrentCandidates,
        ];
    }

    /**
     * Atomically and idempotently applies CRM voucher redemption, loyalty point redemption,
     * and loyalty point earning with PSAK 72 deferred liability journals for a committed POS order.
     *
     * @return array{
     *   voucher_code: ?string,
     *   voucher_discount_amount: float,
     *   loyalty_points_redeemed: int,
     *   loyalty_redeem_amount: float,
     *   loyalty_points_earned: int
     * }
     */
    public function processCrmLoyaltyAndVoucher(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        string $orderId,
        string $receiptNumber,
        ?string $customerId,
        float $grossOrderAmountForVoucher,
        float $netPayableAmount,
        ?string $voucherCode,
        int $redeemedPoints,
        float $loyaltyRedeemAmount,
        CarbonInterface $txTime,
        float $taxShortfall = 0.0,
    ): array {
        $normalizedVoucher = $voucherCode !== null && trim($voucherCode) !== '' ? strtoupper(trim($voucherCode)) : null;
        $voucherDiscountApplied = 0.0;
        $pointsRedeemedApplied = 0;
        $loyaltyRedeemApplied = 0.0;
        $pointsEarned = 0;

        if ($this->crmEntitlement->check($tenant) !== null) {
            return [
                'voucher_code' => $normalizedVoucher,
                'voucher_discount_amount' => 0.0,
                'loyalty_points_redeemed' => 0,
                'loyalty_redeem_amount' => 0.0,
                'loyalty_points_earned' => 0,
            ];
        }

        if ($normalizedVoucher !== null) {
            $vRes = $this->voucherAction->redeem($tenant, $actor, [
                'code' => $normalizedVoucher,
                'order_amount' => $grossOrderAmountForVoucher,
                'customer_id' => $customerId,
                'branch_id' => $branch->id,
                'source_type' => 'POS_ORDER',
                'source_id' => $orderId,
                'reference_time' => $txTime,
            ]);
            if ($vRes['ok']) {
                $voucherDiscountApplied = (float) ($vRes['redemption']['discount_applied'] ?? 0.0);
            }
        }

        if ($customerId !== null && $redeemedPoints > 0) {
            $rRes = $this->loyaltyAction->mutatePoints($tenant, $actor, [
                'customer_id' => $customerId,
                'branch_id' => $branch->id,
                'entry_type' => 'REDEEM',
                'points' => $redeemedPoints,
                'source_type' => 'POS_ORDER',
                'source_id' => $orderId,
                'notes' => "POS checkout redeem {$receiptNumber}",
                'tax_shortfall' => $taxShortfall,
            ]);
            if ($rRes['ok']) {
                $pointsRedeemedApplied = abs((int) ($rRes['ledger_entry']['points_delta'] ?? $redeemedPoints));
                $loyaltyRedeemApplied = $loyaltyRedeemAmount > 0.0
                    ? $loyaltyRedeemAmount
                    : (float) ($rRes['ledger_entry']['monetary_value'] ?? 0.0);
            }
        }

        if ($customerId !== null && $netPayableAmount > 0.0) {
            $hasProgram = in_array('CRM', (array) ($branch->active_modules ?? []), true)
                || DB::table('crm_loyalty_tiers')->where('tenant_id', $tenant->id)->where('is_active', true)->exists()
                || DB::table('crm_loyalty_accounts')->where('tenant_id', $tenant->id)->where('customer_id', $customerId)->exists();

            if ($hasProgram) {
                $eRes = $this->loyaltyAction->mutatePoints($tenant, $actor, [
                    'customer_id' => $customerId,
                    'branch_id' => $branch->id,
                    'entry_type' => 'EARN',
                    'order_amount' => $netPayableAmount,
                    'source_type' => 'POS_ORDER',
                    'source_id' => $orderId,
                    'notes' => "POS purchase earn {$receiptNumber}",
                ]);
                if ($eRes['ok']) {
                    $pointsEarned = max(0, (int) ($eRes['ledger_entry']['points_delta'] ?? 0));
                }
            }
        }

        return [
            'voucher_code' => $normalizedVoucher,
            'voucher_discount_amount' => round($voucherDiscountApplied, 4),
            'loyalty_points_redeemed' => $pointsRedeemedApplied,
            'loyalty_redeem_amount' => round($loyaltyRedeemApplied, 4),
            'loyalty_points_earned' => $pointsEarned,
        ];
    }
}
