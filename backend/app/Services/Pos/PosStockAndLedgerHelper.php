<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\JournalEntry;
use App\Models\PosOrder;
use App\Models\Product;
use Carbon\CarbonInterface;

/**
 * Shared atomic POS Order insertion, Moving-Average stock deduction (allowing temporary negative stock),
 * Concurrent Stock Opname detection, Retroactive SPT amendment tagging, and GL posting.
 */
final class PosStockAndLedgerHelper
{
    public function __construct(
        private readonly PosCatalogPricingService $pricing,
        private readonly PosPeriodAndTaxService $periodAndTax,
        private readonly PosOrderCommitService $orderCommit,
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
        return $this->periodAndTax->resolvePostingDate($tenantId, $branchId, $txTimestamp);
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
        $this->periodAndTax->recordTaxAmendmentIfLockedPeriod(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            lockedPeriodYm: $lockedPeriodYm,
            posOrderId: $posOrderId,
            subtotalAfterDiscount: $subtotalAfterDiscount,
            taxAmount: $taxAmount,
            taxScheme: $taxScheme,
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
        return $this->pricing->resolveProductAndUom($tenantId, $line);
    }

    /**
     * Resolves authoritative branch catalog unit price for a product and UoM.
     */
    public function resolveCatalogUnitPrice(Branch $branch, Product $product, string $uomName, float $conversion): float
    {
        return $this->pricing->resolveCatalogUnitPrice($branch, $product, $uomName, $conversion);
    }

    /**
     * Resolves authoritative tax rate (decimal 0..1) from product and branch tax scheme.
     */
    public function resolveEffectiveTaxRate(Branch $branch, Product $product): float
    {
        return $this->pricing->resolveEffectiveTaxRate($branch, $product);
    }

    /**
     * Computes authoritative subtotal, discounts, service charge, tax, and grand total matching `@japra/shared`.
     *
     * @param  list<array{qty: float, unit_price: float, tax_rate: float, discount_amount: float}>  $lines
     * @return array{subtotal_amount: float, line_discount_total: float, cart_discount_total: float, discount_amount: float, service_charge_amount: float, tax_amount: float, total_amount: float}
     */
    public function computeOrderTotals(Branch $branch, array $lines, float $cartDiscountAmount = 0.0): array
    {
        return $this->pricing->computeOrderTotals($branch, $lines, $cartDiscountAmount);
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
        return $this->orderCommit->commitImmutableOrder(
            tenantId: $tenantId,
            branch: $branch,
            shiftId: $shiftId,
            deviceId: $deviceId,
            actorId: $actorId,
            resolvedLines: $resolvedLines,
            orderMeta: $orderMeta,
        );
    }
}
