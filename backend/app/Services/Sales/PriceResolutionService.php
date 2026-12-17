<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\BranchProductStock;
use App\Models\Customer;
use App\Models\CustomerGroup;
use App\Models\PriceList;
use App\Models\PriceListItem;
use App\Models\Product;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * Deterministic B2B & POS Price Resolution Engine (L2-SLS-02):
 * Priority order:
 * 1. CUSTOMER_CONTRACT (Promo / Kontrak Customer)
 * 2. CUSTOMER_GROUP (Grup Pelanggan)
 * 3. TIERED_VOLUME (Tiered Min Qty > 1 on BRANCH/GENERAL)
 * 4. BRANCH (Price List Cabang / General base / Branch override)
 * 5. DEFAULT_PRODUCT (Default Product Price + optional Group default discount)
 */
final class PriceResolutionService
{
    /**
     * @return array{
     *   product_id: string,
     *   qty: float,
     *   uom_name: ?string,
     *   currency_code: string,
     *   base_unit_price: float,
     *   discount_percent: float,
     *   unit_price: float,
     *   source_tier: string,
     *   price_list_id: ?string,
     *   price_list_code: ?string,
     *   price_list_name: ?string,
     *   min_qty_applied: float
     * }
     */
    public function resolve(
        string $tenantId,
        Product $product,
        float $qty = 1.0,
        ?string $customerId = null,
        ?string $branchId = null,
        string $currencyCode = 'IDR',
        ?string $uomName = null,
        ?string $asOfDate = null,
    ): array {
        $results = $this->resolveBatch(
            tenantId: $tenantId,
            lines: [[
                'product' => $product,
                'qty' => $qty,
                'uom_name' => $uomName,
            ]],
            customerId: $customerId,
            branchId: $branchId,
            currencyCode: $currencyCode,
            asOfDate: $asOfDate,
        );

        return $results[0];
    }

    /**
     * @param  list<array{product: Product, qty: float, uom_name?: ?string}>  $lines
     * @return list<array{
     *   product_id: string,
     *   qty: float,
     *   uom_name: ?string,
     *   currency_code: string,
     *   base_unit_price: float,
     *   discount_percent: float,
     *   unit_price: float,
     *   source_tier: string,
     *   price_list_id: ?string,
     *   price_list_code: ?string,
     *   price_list_name: ?string,
     *   min_qty_applied: float
     * }>
     */
    public function resolveBatch(
        string $tenantId,
        array $lines,
        ?string $customerId = null,
        ?string $branchId = null,
        string $currencyCode = 'IDR',
        ?string $asOfDate = null,
    ): array {
        if ($lines === []) {
            return [];
        }

        $currency = strtoupper(trim($currencyCode ?: 'IDR'));
        $date = $asOfDate && trim($asOfDate) !== ''
            ? CarbonImmutable::parse($asOfDate)->toDateString()
            : CarbonImmutable::today()->toDateString();

        $customer = $customerId
            ? Customer::query()->with('customerGroup')->where('tenant_id', $tenantId)->find($customerId)
            : null;
        $customerGroup = $customer?->customerGroup;
        if ($customerGroup instanceof CustomerGroup && ! $customerGroup->is_active) {
            $customerGroup = null;
        }

        $productIds = array_values(array_unique(array_map(
            static fn (array $row): string => $row['product']->id,
            $lines,
        )));

        $activeLists = PriceList::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->where('currency_code', $currency)
            ->where(static fn ($q) => $q->whereNull('valid_from')->orWhere('valid_from', '<=', $date))
            ->where(static fn ($q) => $q->whereNull('valid_to')->orWhere('valid_to', '>=', $date))
            ->where(function ($q) use ($customer, $customerGroup, $branchId): void {
                $q->where('scope_type', 'GENERAL');
                if ($branchId !== null) {
                    $q->orWhere(static fn ($b) => $b->where('scope_type', 'BRANCH')->where('branch_id', $branchId));
                }
                if ($customer instanceof Customer) {
                    $q->orWhere(static fn ($c) => $c->where('scope_type', 'CUSTOMER_CONTRACT')->where('customer_id', $customer->id));
                }
                if ($customerGroup instanceof CustomerGroup) {
                    $q->orWhere(static fn ($g) => $g->where('scope_type', 'CUSTOMER_GROUP')->where('customer_group_id', $customerGroup->id));
                }
            })
            ->orderBy('priority')
            ->get();

        $itemsByList = collect();
        if ($activeLists->isNotEmpty()) {
            $itemsByList = PriceListItem::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('price_list_id', $activeLists->pluck('id')->all())
                ->whereIn('product_id', $productIds)
                ->where(static fn ($q) => $q->whereNull('valid_from')->orWhere('valid_from', '<=', $date))
                ->where(static fn ($q) => $q->whereNull('valid_to')->orWhere('valid_to', '>=', $date))
                ->get()
                ->groupBy('price_list_id');
        }

        $branchOverrides = collect();
        if ($branchId !== null && $currency === 'IDR') {
            $branchOverrides = BranchProductStock::query()
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->whereIn('product_id', $productIds)
                ->whereNotNull('branch_sell_price_override')
                ->pluck('branch_sell_price_override', 'product_id');
        }

        $contractLists = $activeLists->where('scope_type', 'CUSTOMER_CONTRACT');
        $groupLists = $activeLists->where('scope_type', 'CUSTOMER_GROUP');
        $branchLists = $activeLists->where('scope_type', 'BRANCH');
        $generalLists = $activeLists->where('scope_type', 'GENERAL');

        $resolved = [];
        foreach ($lines as $row) {
            $product = $row['product'];
            $qty = max(0.0001, (float) $row['qty']);
            $uomName = isset($row['uom_name']) && trim((string) $row['uom_name']) !== ''
                ? trim((string) $row['uom_name'])
                : null;

            // 1. Customer Contract
            $match = $this->pickBestFromLists($contractLists, $itemsByList, $product->id, $qty, $uomName, 'CUSTOMER_CONTRACT');
            if ($match !== null) {
                $resolved[] = $match;

                continue;
            }

            // 2. Customer Group Price List
            $match = $this->pickBestFromLists($groupLists, $itemsByList, $product->id, $qty, $uomName, 'CUSTOMER_GROUP');
            if ($match !== null) {
                $resolved[] = $match;

                continue;
            }

            // 3. Tiered Volume Pricing (min_qty > 1 on Branch or General lists)
            $tieredLists = $branchLists->concat($generalLists);
            $match = $this->pickBestFromLists($tieredLists, $itemsByList, $product->id, $qty, $uomName, 'TIERED_VOLUME', minQtyMustExceedOne: true);
            if ($match !== null) {
                $resolved[] = $match;

                continue;
            }

            // 4. Branch Price List (or General min_qty <= 1, or branch_sell_price_override)
            $match = $this->pickBestFromLists($branchLists, $itemsByList, $product->id, $qty, $uomName, 'BRANCH');
            if ($match !== null) {
                $resolved[] = $match;

                continue;
            }

            $match = $this->pickBestFromLists($generalLists, $itemsByList, $product->id, $qty, $uomName, 'BRANCH');
            if ($match !== null) {
                $resolved[] = $match;

                continue;
            }

            if ($branchOverrides->has($product->id)) {
                $overridePrice = round((float) $branchOverrides->get($product->id), 4);
                $resolved[] = [
                    'product_id' => $product->id,
                    'qty' => $qty,
                    'uom_name' => $uomName,
                    'currency_code' => $currency,
                    'base_unit_price' => $overridePrice,
                    'discount_percent' => 0.0,
                    'unit_price' => $overridePrice,
                    'source_tier' => 'BRANCH',
                    'price_list_id' => null,
                    'price_list_code' => null,
                    'price_list_name' => 'Branch Price Override',
                    'min_qty_applied' => 1.0,
                ];

                continue;
            }

            // 5. Default Product Price (with optional CustomerGroup default discount)
            $basePrice = round((float) $product->default_sell_price, 4);
            $groupDisc = $customerGroup instanceof CustomerGroup
                ? max(0.0, min(100.0, (float) $customerGroup->default_discount_percent))
                : 0.0;
            $effectivePrice = round($basePrice * (1.0 - ($groupDisc / 100.0)), 4);

            $resolved[] = [
                'product_id' => $product->id,
                'qty' => $qty,
                'uom_name' => $uomName,
                'currency_code' => $currency,
                'base_unit_price' => $basePrice,
                'discount_percent' => $groupDisc,
                'unit_price' => $effectivePrice,
                'source_tier' => $groupDisc > 0.0 ? 'CUSTOMER_GROUP' : 'DEFAULT_PRODUCT',
                'price_list_id' => null,
                'price_list_code' => null,
                'price_list_name' => $groupDisc > 0.0 ? $customerGroup->name : 'Default Product Price',
                'min_qty_applied' => 1.0,
            ];
        }

        return $resolved;
    }

    /**
     * Fills missing (or all, when $forceResolve is true) unit_price values on document line payloads.
     *
     * @param  list<array<string, mixed>>  $lines
     * @param  Collection<string, Product>  $products
     * @return list<array<string, mixed>>
     */
    public function fillLineUnitPrices(
        string $tenantId,
        array $lines,
        Collection $products,
        ?string $customerId,
        ?string $branchId,
        string $currencyCode,
        string $qtyField = 'qty',
        bool $forceResolve = false,
    ): array {
        $toResolve = [];
        foreach ($lines as $idx => $row) {
            $hasExplicitPrice = array_key_exists('unit_price', $row) && $row['unit_price'] !== null && $row['unit_price'] !== '';
            if ($hasExplicitPrice && ! $forceResolve) {
                continue;
            }
            $productId = isset($row['product_id']) ? (string) $row['product_id'] : '';
            $product = $productId !== '' ? $products->get($productId) : null;
            if (! $product instanceof Product) {
                continue;
            }

            $toResolve[$idx] = [
                'product' => $product,
                'qty' => (float) ($row[$qtyField] ?? 1.0),
                'uom_name' => isset($row['uom_name']) ? (string) $row['uom_name'] : null,
            ];
        }

        if ($toResolve === []) {
            return $lines;
        }

        $indices = array_keys($toResolve);
        $resolved = $this->resolveBatch(
            tenantId: $tenantId,
            lines: array_values($toResolve),
            customerId: $customerId,
            branchId: $branchId,
            currencyCode: $currencyCode,
        );

        foreach ($indices as $pos => $lineIdx) {
            $lines[$lineIdx]['unit_price'] = $resolved[$pos]['unit_price'];
        }

        return $lines;
    }

    /**
     * @param  Collection<int, PriceList>  $lists
     * @param  Collection<string, Collection<int, PriceListItem>>  $itemsByList
     * @return ?array{
     *   product_id: string,
     *   qty: float,
     *   uom_name: ?string,
     *   currency_code: string,
     *   base_unit_price: float,
     *   discount_percent: float,
     *   unit_price: float,
     *   source_tier: string,
     *   price_list_id: string,
     *   price_list_code: string,
     *   price_list_name: string,
     *   min_qty_applied: float
     * }
     */
    private function pickBestFromLists(
        Collection $lists,
        Collection $itemsByList,
        string $productId,
        float $qty,
        ?string $uomName,
        string $sourceTier,
        bool $minQtyMustExceedOne = false,
    ): ?array {
        $candidates = [];

        foreach ($lists as $list) {
            /** @var Collection<int, PriceListItem> $listItems */
            $listItems = $itemsByList->get($list->id, collect());
            foreach ($listItems as $item) {
                if ($item->product_id !== $productId) {
                    continue;
                }

                $minQty = (float) $item->min_qty;
                if ($minQtyMustExceedOne && $minQty <= 1.0) {
                    continue;
                }
                if ($qty + 0.0001 < $minQty) {
                    continue;
                }

                $itemUom = $item->uom_name !== null ? trim($item->uom_name) : null;
                if ($itemUom !== null && $itemUom !== '' && $uomName !== null && strcasecmp($itemUom, $uomName) !== 0) {
                    continue;
                }
                if ($itemUom !== null && $itemUom !== '' && $uomName === null) {
                    continue;
                }

                $basePrice = round((float) $item->unit_price, 4);
                $discPct = max(0.0, min(100.0, (float) $item->discount_percent));
                $effectivePrice = round($basePrice * (1.0 - ($discPct / 100.0)), 4);
                $uomSpecificity = ($itemUom !== null && $itemUom !== '') ? 1 : 0;

                $candidates[] = [
                    'list' => $list,
                    'item' => $item,
                    'uom_specificity' => $uomSpecificity,
                    'min_qty' => $minQty,
                    'priority' => (int) $list->priority,
                    'effective_price' => $effectivePrice,
                    'base_price' => $basePrice,
                    'disc_pct' => $discPct,
                ];
            }
        }

        if ($candidates === []) {
            return null;
        }

        usort($candidates, static function (array $a, array $b): int {
            // Prefer exact UoM match -> highest min_qty tier -> lowest priority number -> lowest effective price
            if ($a['uom_specificity'] !== $b['uom_specificity']) {
                return $b['uom_specificity'] <=> $a['uom_specificity'];
            }
            if (abs($a['min_qty'] - $b['min_qty']) > 0.0001) {
                return $b['min_qty'] <=> $a['min_qty'];
            }
            if ($a['priority'] !== $b['priority']) {
                return $a['priority'] <=> $b['priority'];
            }

            return $a['effective_price'] <=> $b['effective_price'];
        });

        $best = $candidates[0];
        /** @var PriceList $bestList */
        $bestList = $best['list'];

        return [
            'product_id' => $productId,
            'qty' => $qty,
            'uom_name' => $uomName,
            'currency_code' => $bestList->currency_code,
            'base_unit_price' => $best['base_price'],
            'discount_percent' => $best['disc_pct'],
            'unit_price' => $best['effective_price'],
            'source_tier' => $sourceTier,
            'price_list_id' => $bestList->id,
            'price_list_code' => $bestList->code,
            'price_list_name' => $bestList->name,
            'min_qty_applied' => $best['min_qty'],
        ];
    }
}
