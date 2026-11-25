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
                'sku' => strtoupper(trim((string) $data['sku'])),
                'barcode' => isset($data['barcode']) ? trim((string) $data['barcode']) ?: null : null,
                'name' => trim((string) $data['name']),
                'base_uom' => trim((string) ($data['base_uom'] ?? 'Pcs')),
                'default_sell_price' => number_format((float) ($data['default_sell_price'] ?? 0), 4, '.', ''),
                'tax_rate' => number_format((float) ($data['tax_rate'] ?? 0.11), 4, '.', ''),
                'is_stock_tracked' => (bool) ($data['is_stock_tracked'] ?? true),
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

            return $product->load(['uoms', 'branchStocks']);
        });
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function update(Tenant $tenant, Branch $branch, User $actor, Product $product, array $data, ?string $ipAddress = null): Product
    {
        return DB::transaction(function () use ($tenant, $branch, $actor, $product, $data, $ipAddress): Product {
            $updates = [];
            foreach (['name', 'barcode', 'base_uom'] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = $data[$field] !== null ? trim((string) $data[$field]) : null;
                }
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
                    $stockUpdates['rack_location'] = $data['rack_location'] !== null ? trim((string) $data['rack_location']) : null;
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

            return $product->fresh(['uoms', 'branchStocks']);
        });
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
