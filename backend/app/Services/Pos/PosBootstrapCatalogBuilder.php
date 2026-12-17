<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\PosOrder;
use App\Models\PosShift;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\Tenant;

/**
 * Builds product catalog, categories, and active shift orders for POS bootstrap.
 */
final class PosBootstrapCatalogBuilder
{
    /**
     * @return array{categories: list<array<string, mixed>>, catalog: list<array<string, mixed>>}
     */
    public function buildCategoriesAndCatalog(Tenant $tenant, Branch $branch): array
    {
        $products = Product::query()
            ->where('tenant_id', $tenant->id)
            ->where('business_unit_id', $branch->business_unit_id)
            ->with([
                'category:id,name,slug,icon_key',
                'uoms',
                'branchStocks' => static fn ($q) => $q->where('branch_id', $branch->id),
            ])
            ->orderBy('name')
            ->limit(500)
            ->get();

        $usedCategoryIds = Product::query()
            ->where('tenant_id', $tenant->id)
            ->where('business_unit_id', $branch->business_unit_id)
            ->whereNotNull('category_id')
            ->distinct()
            ->pluck('category_id')
            ->all();

        $categories = $usedCategoryIds === []
            ? []
            : ProductCategory::query()
                ->where('tenant_id', $tenant->id)
                ->whereIn('id', $usedCategoryIds)
                ->orderBy('sort_order')
                ->orderBy('name')
                ->get()
                ->map(static fn (ProductCategory $c): array => [
                    'id' => $c->id,
                    'name' => $c->name,
                    'slug' => $c->slug,
                    'icon_key' => $c->icon_key,
                    'sort_order' => (int) $c->sort_order,
                ])
                ->values()
                ->all();

        $catalog = $products->map(static function (Product $p): array {
            $stock = $p->branchStocks->first();
            $sellPrice = $stock?->branch_sell_price_override !== null
                ? (float) $stock->branch_sell_price_override
                : (float) $p->default_sell_price;

            $rawTaxRate = (float) $p->tax_rate;
            $normalizedTaxRate = $rawTaxRate > 1.0 ? round($rawTaxRate / 100, 4) : $rawTaxRate;

            return [
                'id' => $p->id,
                'category_id' => $p->category_id,
                'category_name' => $p->category?->name,
                'category_icon_key' => $p->category?->icon_key,
                'sku' => $p->sku,
                'barcode' => $p->barcode,
                'name' => $p->name,
                'short_description' => $p->short_description,
                'image_data_url' => $p->image_data_url,
                'base_uom' => $p->base_uom,
                'sell_price' => $sellPrice,
                'tax_rate' => $normalizedTaxRate,
                'is_stock_tracked' => $p->is_stock_tracked,
                'on_hand_qty' => $stock ? (float) $stock->on_hand_qty : 0.0,
                'available_qty' => $stock ? round((float) $stock->on_hand_qty - (float) $stock->committed_qty, 4) : 0.0,
                'uoms' => $p->uoms->map(static fn ($u): array => [
                    'id' => $u->id,
                    'uom_name' => $u->uom_name,
                    'conversion_to_base' => (float) $u->conversion_to_base,
                    'barcode' => $u->barcode,
                    'sell_price' => $u->sell_price_override !== null
                        ? (float) $u->sell_price_override
                        : round($sellPrice * (float) $u->conversion_to_base, 2),
                ])->values()->all(),
            ];
        })->values()->all();

        return [
            'categories' => $categories,
            'catalog' => $catalog,
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function buildActiveShiftOrders(Tenant $tenant, ?PosShift $activeShift): array
    {
        if (! $activeShift instanceof PosShift) {
            return [];
        }

        return PosOrder::query()
            ->where('tenant_id', $tenant->id)
            ->where('pos_shift_id', $activeShift->id)
            ->with(['lines.product:id,sku,name', 'payments.channel:id,code,name,bank_name,card_type', 'voidRecord'])
            ->orderByDesc('transaction_timestamp')
            ->limit(100)
            ->get()
            ->map(static function (PosOrder $o): array {
                $snap = is_array($o->snapshot) ? $o->snapshot : [];
                $rawType = strtoupper(trim((string) ($snap['order_type'] ?? 'DIRECT')));
                $orderType = in_array($rawType, ['DIRECT', 'DINE_IN', 'TAKEAWAY', 'DELIVERY'], true) ? $rawType : 'DIRECT';
                $orderLabel = isset($snap['order_label']) && is_string($snap['order_label']) && trim($snap['order_label']) !== ''
                    ? trim($snap['order_label'])
                    : null;

                return [
                    'id' => $o->id,
                    'client_generated_uuid' => $o->client_generated_uuid,
                    'receipt_number' => $o->receipt_number,
                    'payment_method' => $o->payment_method,
                    'order_type' => $orderType,
                    'order_label' => $orderLabel,
                    'subtotal_amount' => (float) $o->subtotal_amount,
                    'discount_amount' => (float) $o->discount_amount,
                    'tax_amount' => (float) $o->tax_amount,
                    'service_charge_amount' => (float) $o->service_charge_amount,
                    'total_amount' => (float) $o->total_amount,
                    'voucher_code' => $o->voucher_code,
                    'voucher_discount_amount' => (float) ($o->voucher_discount_amount ?? 0),
                    'loyalty_points_redeemed' => (int) ($o->loyalty_points_redeemed ?? 0),
                    'loyalty_redeem_amount' => (float) ($o->loyalty_redeem_amount ?? 0),
                    'loyalty_points_earned' => (int) ($o->loyalty_points_earned ?? 0),
                    'transaction_timestamp' => $o->transaction_timestamp?->toIso8601String(),
                    'is_voided' => $o->voidRecord !== null,
                    'payments' => $o->payments->map(static fn ($p): array => [
                        'id' => $p->id,
                        'pos_payment_channel_id' => $p->pos_payment_channel_id,
                        'channel_code' => $p->channel?->code,
                        'channel_name' => $p->channel?->name ?? $p->payment_method,
                        'bank_name' => $p->channel?->bank_name,
                        'payment_method' => $p->payment_method,
                        'card_type' => $p->card_type,
                        'amount' => (float) $p->amount,
                        'tendered_amount' => $p->tendered_amount !== null ? (float) $p->tendered_amount : null,
                        'change_amount' => (float) $p->change_amount,
                        'mdr_rate_pct' => (float) $p->mdr_rate_pct,
                        'mdr_amount' => (float) $p->mdr_amount,
                        'approval_code' => $p->approval_code,
                        'rrn' => $p->rrn,
                        'last4' => $p->last4,
                        'reference_code' => $p->reference_code,
                    ])->values()->all(),
                    'lines' => $o->lines->map(static fn ($l): array => [
                        'id' => $l->id,
                        'product_id' => $l->product_id,
                        'sku' => $l->product?->sku,
                        'product_name' => $l->product?->name,
                        'uom_name' => $l->uom_name,
                        'qty' => (float) $l->qty,
                        'unit_price_snapshot' => (float) $l->unit_price_snapshot,
                        'line_total' => (float) $l->line_total,
                        'note' => $l->note,
                    ])->values()->all(),
                ];
            })->values()->all();
    }
}
