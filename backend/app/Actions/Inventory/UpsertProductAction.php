<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Models\Branch;
use App\Models\BranchProductStock;
use App\Models\Product;
use App\Models\ProductUom;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Creates or updates a product, its multi-UoM conversions, and branch-level stock parameters.
 */
final class UpsertProductAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): Product
    {
        return DB::transaction(function () use ($tenant, $branch, $actor, $data, $ipAddress): Product {
            $product = Product::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'business_unit_id' => $data['business_unit_id'] ?? $branch->business_unit_id,
                'category_id' => isset($data['category_id']) && $data['category_id'] !== '' ? (string) $data['category_id'] : null,
                'sku' => strtoupper(trim((string) $data['sku'])),
                'barcode' => isset($data['barcode']) ? (trim((string) $data['barcode']) ?: null) : null,
                'name' => trim((string) $data['name']),
                'short_description' => isset($data['short_description']) ? (trim((string) $data['short_description']) ?: null) : null,
                'image_data_url' => $data['image_data_url'] ?? null,
                'image_updated_at' => $data['image_updated_at'] ?? null,
                'base_uom' => trim((string) ($data['base_uom'] ?? 'Pcs')),
                'default_sell_price' => number_format((float) ($data['default_sell_price'] ?? 0), 4, '.', ''),
                'tax_rate' => number_format((float) ($data['tax_rate'] ?? 0.11), 4, '.', ''),
                'is_stock_tracked' => (bool) ($data['is_stock_tracked'] ?? true),
                'track_batches' => (bool) ($data['track_batches'] ?? $data['track_batch_expiry'] ?? false),
                'track_batch_expiry' => (bool) ($data['track_batch_expiry'] ?? $data['track_batches'] ?? false),
                'use_bins' => (bool) ($data['use_bins'] ?? false),
                'valuation_method' => isset($data['valuation_method']) && $data['valuation_method'] !== ''
                    ? strtoupper(trim((string) $data['valuation_method']))
                    : null,
                'standard_cost' => number_format((float) ($data['standard_cost'] ?? 0), 4, '.', ''),
                'unit_weight_kg' => number_format((float) ($data['unit_weight_kg'] ?? 0), 4, '.', ''),
                'is_sample_data' => false,
            ]);

            $this->syncUoms($tenant->id, $product->id, $data['uoms'] ?? []);

            BranchProductStock::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'product_id' => $product->id,
                'on_hand_qty' => '0.0000',
                'committed_qty' => '0.0000',
                'in_transit_qty' => '0.0000',
                'avg_unit_cost' => '0.0000',
                'branch_sell_price_override' => isset($data['branch_sell_price_override']) && $data['branch_sell_price_override'] !== null
                    ? number_format((float) $data['branch_sell_price_override'], 4, '.', '')
                    : null,
                'min_reorder_level' => number_format((float) ($data['min_reorder_level'] ?? 0), 4, '.', ''),
                'rack_location' => isset($data['rack_location']) ? trim((string) $data['rack_location']) ?: null : null,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PRODUCT_CREATED',
                targetType: 'product',
                targetId: $product->id,
                auditMetadata: ['sku' => $product->sku, 'name' => $product->name],
                ipAddress: $ipAddress,
            );

            return $product->load(['category:id,name,slug,icon_key', 'uoms', 'branchStocks.branch:id,code,name']);
        });
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function update(Tenant $tenant, Branch $branch, User $actor, Product $product, array $data, ?string $ipAddress = null): Product
    {
        return DB::transaction(function () use ($tenant, $branch, $actor, $product, $data, $ipAddress): Product {
            $updates = [];
            foreach (['name', 'base_uom'] as $field) {
                if (array_key_exists($field, $data) && $data[$field] !== null) {
                    $updates[$field] = trim((string) $data[$field]);
                }
            }
            foreach (['barcode', 'short_description'] as $nullableTextField) {
                if (array_key_exists($nullableTextField, $data)) {
                    $trimmed = $data[$nullableTextField] !== null ? trim((string) $data[$nullableTextField]) : '';
                    $updates[$nullableTextField] = $trimmed !== '' ? $trimmed : null;
                }
            }
            if (array_key_exists('category_id', $data)) {
                $updates['category_id'] = $data['category_id'] !== null && $data['category_id'] !== ''
                    ? (string) $data['category_id']
                    : null;
            }
            if (array_key_exists('image_data_url', $data)) {
                $updates['image_data_url'] = $data['image_data_url'];
            }
            if (array_key_exists('image_updated_at', $data)) {
                $updates['image_updated_at'] = $data['image_updated_at'];
            }
            if (array_key_exists('default_sell_price', $data)) {
                $updates['default_sell_price'] = number_format((float) $data['default_sell_price'], 4, '.', '');
            }
            if (array_key_exists('tax_rate', $data)) {
                $updates['tax_rate'] = number_format((float) $data['tax_rate'], 4, '.', '');
            }
            if (array_key_exists('is_stock_tracked', $data)) {
                $updates['is_stock_tracked'] = (bool) $data['is_stock_tracked'];
            }
            if (array_key_exists('track_batches', $data) || array_key_exists('track_batch_expiry', $data)) {
                $tb = (bool) ($data['track_batches'] ?? $data['track_batch_expiry']);
                $updates['track_batches'] = $tb;
                $updates['track_batch_expiry'] = $tb;
            }
            if (array_key_exists('use_bins', $data)) {
                $updates['use_bins'] = (bool) $data['use_bins'];
            }
            if (array_key_exists('valuation_method', $data)) {
                $valMethod = $data['valuation_method'] !== null ? strtoupper(trim((string) $data['valuation_method'])) : '';
                $updates['valuation_method'] = $valMethod !== '' ? $valMethod : null;
            }
            if (array_key_exists('standard_cost', $data)) {
                $updates['standard_cost'] = number_format((float) $data['standard_cost'], 4, '.', '');
            }
            if (array_key_exists('unit_weight_kg', $data)) {
                $updates['unit_weight_kg'] = number_format((float) $data['unit_weight_kg'], 4, '.', '');
            }
            if ($updates !== []) {
                $product->forceFill($updates)->save();
            }

            if (array_key_exists('uoms', $data) && is_array($data['uoms'])) {
                $this->syncUoms($tenant->id, $product->id, $data['uoms']);
            }

            if (
                array_key_exists('min_reorder_level', $data)
                || array_key_exists('rack_location', $data)
                || array_key_exists('branch_sell_price_override', $data)
            ) {
                $stock = BranchProductStock::firstOrCreate(
                    ['tenant_id' => $tenant->id, 'branch_id' => $branch->id, 'product_id' => $product->id],
                    ['id' => Uuid::v7()->toRfc4122(), 'on_hand_qty' => '0.0000', 'avg_unit_cost' => '0.0000'],
                );

                $stockUpdates = [];
                if (array_key_exists('min_reorder_level', $data)) {
                    $stockUpdates['min_reorder_level'] = number_format((float) $data['min_reorder_level'], 4, '.', '');
                }
                if (array_key_exists('rack_location', $data)) {
                    $trimmedRack = $data['rack_location'] !== null ? trim((string) $data['rack_location']) : '';
                    $stockUpdates['rack_location'] = $trimmedRack !== '' ? $trimmedRack : null;
                }
                if (array_key_exists('branch_sell_price_override', $data)) {
                    $stockUpdates['branch_sell_price_override'] = $data['branch_sell_price_override'] !== null
                        ? number_format((float) $data['branch_sell_price_override'], 4, '.', '')
                        : null;
                }
                $stock->forceFill($stockUpdates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PRODUCT_UPDATED',
                targetType: 'product',
                targetId: $product->id,
                auditMetadata: ['sku' => $product->sku],
                ipAddress: $ipAddress,
            );

            return $product->fresh(['category:id,name,slug,icon_key', 'uoms', 'branchStocks.branch:id,code,name']);
        });
    }

    public function archive(Tenant $tenant, Branch $branch, User $actor, Product $product, ?string $ipAddress = null): void
    {
        DB::transaction(function () use ($tenant, $branch, $actor, $product, $ipAddress): void {
            $product->delete();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PRODUCT_ARCHIVED',
                targetType: 'product',
                targetId: $product->id,
                auditMetadata: ['sku' => $product->sku, 'name' => $product->name],
                ipAddress: $ipAddress,
            );
        });
    }

    /**
     * Restores an archived product if its SKU does not collide with an active product.
     *
     * @return array{ok: true, product: Product}|array{ok: false, status: int, error: string, message: string}
     */
    public function restore(Tenant $tenant, Branch $branch, User $actor, Product $product, ?string $ipAddress = null): array
    {
        $skuInUse = Product::query()
            ->where('tenant_id', $tenant->id)
            ->where('sku', $product->sku)
            ->exists();

        if ($skuInUse) {
            return [
                'ok' => false,
                'status' => 422,
                'error' => 'DUPLICATE_SKU',
                'message' => "Cannot restore product because active SKU {$product->sku} already exists.",
            ];
        }

        $restored = DB::transaction(function () use ($tenant, $branch, $actor, $product, $ipAddress): Product {
            $product->restore();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PRODUCT_RESTORED',
                targetType: 'product',
                targetId: $product->id,
                auditMetadata: ['sku' => $product->sku, 'name' => $product->name],
                ipAddress: $ipAddress,
            );

            return $product->fresh(['category:id,name,slug,icon_key', 'uoms', 'branchStocks.branch:id,code,name']);
        });

        return ['ok' => true, 'product' => $restored];
    }

    /**
     * @param  list<array<string, mixed>>  $uoms
     */
    private function syncUoms(string $tenantId, string $productId, array $uoms): void
    {
        ProductUom::query()
            ->where('tenant_id', $tenantId)
            ->where('product_id', $productId)
            ->delete();

        foreach ($uoms as $uom) {
            ProductUom::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'product_id' => $productId,
                'uom_name' => trim((string) $uom['uom_name']),
                'conversion_to_base' => number_format((float) $uom['conversion_to_base'], 4, '.', ''),
                'barcode' => isset($uom['barcode']) ? trim((string) $uom['barcode']) ?: null : null,
                'sell_price_override' => isset($uom['sell_price_override']) && $uom['sell_price_override'] !== null
                    ? number_format((float) $uom['sell_price_override'], 4, '.', '')
                    : null,
            ]);
        }
    }
}
