<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Enums\SecurityAuditEventType;
use App\Models\AccountingPeriod;
use App\Models\Branch;
use App\Models\JournalEntry;
use App\Models\PosOrder;
use App\Models\PosOrderLine;
use App\Models\Product;
use App\Models\ProductUom;
use App\Models\TaxAmendmentRecord;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\SecurityAuditLogger;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Shared atomic POS Order insertion, Moving-Average stock deduction (allowing temporary negative stock),
 * Concurrent Stock Opname detection, Retroactive SPT amendment tagging, and GL posting.
 */
final class PosStockAndLedgerHelper
{
    public function __construct(
        private readonly MovingAverageValuationService $valuation,
        private readonly LedgerPostingService $ledger,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * Resolves an open posting date in the branch's current calendar month when the transaction
     * timestamp falls inside a LOCKED prior accounting period.
     */
    public function resolvePostingDate(
        string $tenantId,
        string $branchId,
        CarbonInterface $txTimestamp,
    ): array {
        $txYm = $txTimestamp->format('Y-m');
        $period = AccountingPeriod::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('period_year_month', $txYm)
            ->first();

        if (! $period instanceof AccountingPeriod || in_array($period->status, ['OPEN', 'REOPENED_48H'], true)) {
            return ['posting_date' => $txTimestamp, 'locked_period_ym' => null];
        }

        return ['posting_date' => now(), 'locked_period_ym' => $txYm];
    }

    /**
     * Records SPT Pembetulan after the immutable pos_orders row exists (so FK pos_order_id succeeds).
     */
    public function recordTaxAmendmentIfLockedPeriod(
        string $tenantId,
        string $branchId,
        string $actorId,
        ?string $lockedPeriodYm,
        string $posOrderId,
        float $subtotalAfterDiscount,
        float $taxAmount,
        string $taxScheme,
        ?string $ipAddress = null,
    ): void {
        if ($lockedPeriodYm === null || $taxAmount < 0.01 || $taxScheme === 'NONE') {
            return;
        }

        $amendedYm = now()->format('Y-m');
        $record = TaxAmendmentRecord::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'pos_order_id' => $posOrderId,
            'original_period_ym' => $lockedPeriodYm,
            'amended_period_ym' => $amendedYm,
            'tax_type' => $taxScheme === 'PB1' ? 'PB1' : 'PPN',
            'dpp_amount' => number_format(max(0.0, $subtotalAfterDiscount), 4, '.', ''),
            'tax_amount' => number_format($taxAmount, 4, '.', ''),
            'status' => 'TAX_RETROACTIVE_AMENDMENT_REQUIRED',
            'notes' => "Auto-flagged retroactive offline POS tax from locked period {$lockedPeriodYm}.",
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            eventType: SecurityAuditEventType::TAX_RETROACTIVE_AMENDMENT_REQUIRED->value,
            targetType: 'tax_amendment_record',
            targetId: $record->id,
            auditMetadata: [
                'pos_order_id' => $posOrderId,
                'original_period_ym' => $lockedPeriodYm,
                'amended_period_ym' => $amendedYm,
                'tax_amount' => $taxAmount,
            ],
            ipAddress: $ipAddress,
        );
    }

    /**
     * Resolves product & UoM conversion for a POS line item.
     *
     * @return array{ok: true, product: Product, uom_name: string, conversion: float}|array{ok: false, error_code: string, reason: string}
     */
    public function resolveProductAndUom(string $tenantId, array $line): array
    {
        $productId = isset($line['product_id']) ? (string) $line['product_id'] : '';
        $sku = isset($line['sku']) ? trim((string) $line['sku']) : '';
        $barcode = isset($line['barcode']) ? trim((string) $line['barcode']) : '';

        $product = null;
        if ($productId !== '' && Uuid::isValid($productId)) {
            $product = Product::query()->where('tenant_id', $tenantId)->with('uoms')->find($productId);
        }
        if (! $product instanceof Product && $sku !== '') {
            $product = Product::query()->where('tenant_id', $tenantId)->where('sku', $sku)->with('uoms')->first();
        }
        if (! $product instanceof Product && $barcode !== '') {
            $product = Product::query()->where('tenant_id', $tenantId)->where('barcode', $barcode)->with('uoms')->first();
        }

        if (! $product instanceof Product) {
            return [
                'ok' => false,
                'error_code' => 'MASTER_PRODUCT_NOT_FOUND',
                'reason' => sprintf('SKU/Product [%s] no longer exists in master catalog.', $sku ?: ($barcode ?: $productId)),
            ];
        }

        $requestedUom = trim((string) ($line['uom_name'] ?? $product->base_uom));
        if (strcasecmp($requestedUom, $product->base_uom) === 0 || $requestedUom === '') {
            return ['ok' => true, 'product' => $product, 'uom_name' => $product->base_uom, 'conversion' => 1.0];
        }

        $uom = $product->uoms->first(
            static fn (ProductUom $u): bool => strcasecmp($u->uom_name, $requestedUom) === 0,
        );

        if (! $uom instanceof ProductUom) {
            return [
                'ok' => false,
                'error_code' => 'MASTER_UOM_NOT_FOUND',
                'reason' => sprintf('UoM [%s] is not mapped for product %s.', $requestedUom, $product->sku),
            ];
        }

        return [
            'ok' => true,
            'product' => $product,
            'uom_name' => $uom->uom_name,
            'conversion' => (float) $uom->conversion_to_base,
        ];
    }

    /**
     * Inserts immutable `pos_orders`, `pos_order_lines`, stock deductions (allowing negative stock),
     * concurrent Stock Opname review triggers, and balanced GL JournalEntry.
     *
     * @param  list<array{
     *   product: Product,
     *   uom_name: string,
     *   conversion: float,
     *   qty: float,
     *   unit_price_snapshot: float,
     *   tax_rate_snapshot: float,
     *   discount_amount: float,
     *   line_total: float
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
        $paymentMethod = strtoupper((string) ($orderMeta['payment_method'] ?? 'CASH'));

        $resolvedPeriod = $this->resolvePostingDate($tenantId, $branch->id, $txTime);
        $postingDate = $resolvedPeriod['posting_date'];
        $lockedPeriodYm = $resolvedPeriod['locked_period_ym'];

        $totalCogs = 0.0;
        $negativeSkus = [];
        $concurrentCandidates = [];
        $linePayloads = [];

        foreach ($resolvedLines as $line) {
            /** @var Product $product */
            $product = $line['product'];
            $baseQty = round((float) $line['qty'] * (float) $line['conversion'], 4);
            $unitCost = 0.0;

            if ($product->is_stock_tracked && $baseQty > 0.0) {
                $out = $this->valuation->recordOutbound(
                    tenantId: $tenantId,
                    branchId: $branch->id,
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

                $concurrentCandidates[] = ['product_id' => $product->id, 'qty_delta' => $baseQty];
            }

            $linePayloads[] = [
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'pos_order_id' => $orderId,
                'product_id' => $product->id,
                'uom_name' => $line['uom_name'],
                'qty' => number_format((float) $line['qty'], 4, '.', ''),
                'base_qty' => number_format($baseQty, 4, '.', ''),
                'unit_price_snapshot' => number_format((float) $line['unit_price_snapshot'], 4, '.', ''),
                'tax_rate_snapshot' => number_format((float) $line['tax_rate_snapshot'], 4, '.', ''),
                'cogs_unit_cost' => number_format($unitCost, 4, '.', ''),
                'discount_amount' => number_format((float) ($line['discount_amount'] ?? 0), 4, '.', ''),
                'line_total' => number_format((float) $line['line_total'], 4, '.', ''),
                'is_sample_data' => false,
            ];
        }

        $revenueAmount = round(max(0.0, $totalAmount - $taxAmount), 4);
        $assetCoa = $paymentMethod === 'CASH' ? SystemCoaCatalog::CASH : SystemCoaCatalog::XENDIT_CLEARING;
        $netAssetAmount = round(max(0.0, $totalAmount - $feeAmount), 4);

        $journalLines = [
            ['coa_code' => $assetCoa, 'debit' => $netAssetAmount, 'memo' => "POS {$paymentMethod} receipt {$orderMeta['receipt_number']}"],
        ];
        if ($feeAmount > 0.0001) {
            $journalLines[] = ['coa_code' => SystemCoaCatalog::BANK_ADMIN_EXPENSE, 'debit' => $feeAmount, 'memo' => "Gateway MDR fee {$orderMeta['receipt_number']}"];
        }
        if ($revenueAmount > 0.0001) {
            $journalLines[] = ['coa_code' => SystemCoaCatalog::SALES_REVENUE, 'credit' => $revenueAmount, 'memo' => "POS sales revenue {$orderMeta['receipt_number']}"];
        }
        if ($taxAmount > 0.0001) {
            $journalLines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'credit' => $taxAmount, 'memo' => "POS output tax {$orderMeta['receipt_number']}"];
        }
        if ($totalCogs > 0.0001) {
            $roundedCogs = round($totalCogs, 4);
            $journalLines[] = ['coa_code' => SystemCoaCatalog::COGS, 'debit' => $roundedCogs, 'memo' => "POS COGS {$orderMeta['receipt_number']}"];
            $journalLines[] = ['coa_code' => SystemCoaCatalog::INVENTORY, 'credit' => $roundedCogs, 'memo' => "POS inventory deduction {$orderMeta['receipt_number']}"];
        }

        $je = $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branch->id,
            actorId: $actorId,
            sourceType: 'POS_ORDER',
            sourceId: $orderId,
            description: "POS Sale {$orderMeta['receipt_number']} ({$paymentMethod})",
            lines: $journalLines,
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

        foreach ($linePayloads as $lp) {
            PosOrderLine::create($lp);
        }

        $concurrentCount = 0;
        foreach ($concurrentCandidates as $cand) {
            $concurrentCount += $this->flagConcurrentOpnameIfAny(
                tenantId: $tenantId,
                branchId: $branch->id,
                posOrderId: $order->id,
                productId: $cand['product_id'],
                qtyDelta: $cand['qty_delta'],
                txTimestamp: $txTime,
            );
        }

        $this->recordTaxAmendmentIfLockedPeriod(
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

    private function flagConcurrentOpnameIfAny(
        string $tenantId,
        string $branchId,
        string $posOrderId,
        string $productId,
        float $qtyDelta,
        CarbonInterface $txTimestamp,
    ): int {
        $matches = DB::table('stock_opnames as so')
            ->join('stock_opname_lines as sol', 'sol.stock_opname_id', '=', 'so.id')
            ->where('so.tenant_id', $tenantId)
            ->where('so.branch_id', $branchId)
            ->whereIn('so.status', ['IN_PROGRESS', 'PENDING_APPROVAL'])
            ->where('sol.product_id', $productId)
            ->where('so.started_at', '<=', $txTimestamp)
            ->where('sol.counted_at', '>=', $txTimestamp)
            ->select(['so.id as stock_opname_id'])
            ->get();

        $inserted = 0;
        foreach ($matches as $m) {
            $exists = DB::table('opname_concurrent_offline_reviews')
                ->where('tenant_id', $tenantId)
                ->where('stock_opname_id', $m->stock_opname_id)
                ->where('pos_order_id', $posOrderId)
                ->where('product_id', $productId)
                ->exists();

            if (! $exists) {
                DB::table('opname_concurrent_offline_reviews')->insert([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenantId,
                    'branch_id' => $branchId,
                    'stock_opname_id' => $m->stock_opname_id,
                    'pos_order_id' => $posOrderId,
                    'product_id' => $productId,
                    'offline_qty_delta' => number_format(-$qtyDelta, 4, '.', ''),
                    'reason_code' => 'OPNAME_CONCURRENT_OFFLINE_TX',
                    'status' => 'PENDING_REVIEW',
                ]);
                $inserted++;
            }
        }

        return $inserted;
    }
}
