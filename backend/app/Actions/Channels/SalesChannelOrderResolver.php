<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Jobs\Channels\PushChannelStockJob;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Re-evaluates UNMAPPED_SKU_HOLD marketplace orders once SKU mappings are configured,
 * reserving available branch stock and dispatching stock push jobs.
 */
final class SalesChannelOrderResolver
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function resolveUnmappedOrder(Tenant $tenant, string $orderId, ?User $actor = null, ?string $ipAddress = null): array
    {
        /** @var array{http_status: int, body: array<string, mixed>, branch_id?: string} $result */
        $result = DB::transaction(function () use ($tenant, $orderId): array {
            $order = DB::table('sales_channel_orders')
                ->where('tenant_id', $tenant->id)
                ->where('id', $orderId)
                ->lockForUpdate()
                ->first();

            if ($order === null) {
                return ['http_status' => Response::HTTP_NOT_FOUND, 'body' => ['error' => 'ORDER_NOT_FOUND']];
            }
            if ($order->status !== 'UNMAPPED_SKU_HOLD') {
                return ['http_status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'body' => ['error' => 'ORDER_NOT_IN_UNMAPPED_HOLD', 'status' => $order->status]];
            }

            /** @var array<string, mixed> $payload */
            $payload = json_decode((string) $order->payload, true) ?: [];
            /** @var list<array{external_sku_id: string, external_variant_id?: ?string, qty: float}> $items */
            $items = is_array($payload['items'] ?? null) ? $payload['items'] : [];

            $requiredByProduct = $this->resolveRequiredProducts($tenant, $order, $items);
            if (isset($requiredByProduct['http_status'])) {
                return $requiredByProduct;
            }

            ksort($requiredByProduct);
            [$newStatus, $reservedProducts, $productIdsToPush] = $this->reserveStocks($tenant, $order, $requiredByProduct);

            $payload['reserved_products'] = $reservedProducts;
            $payload['unmapped_skus'] = [];

            DB::table('sales_channel_orders')->where('id', $order->id)->update([
                'status' => $newStatus,
                'payload' => json_encode($payload, JSON_THROW_ON_ERROR),
                'updated_at' => now(),
            ]);

            if ($productIdsToPush !== []) {
                $branchId = (string) $order->branch_id;
                DB::afterCommit(static function () use ($tenant, $branchId, $productIdsToPush): void {
                    foreach ($productIdsToPush as $pid) {
                        PushChannelStockJob::dispatch($tenant->id, $branchId, $pid);
                    }
                });
            }

            return [
                'http_status' => Response::HTTP_OK,
                'branch_id' => (string) $order->branch_id,
                'body' => ['id' => $order->id, 'status' => $newStatus, 'reserved_products' => $reservedProducts],
            ];
        });

        if ($result['http_status'] === Response::HTTP_OK) {
            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $result['branch_id'] ?? null,
                actorId: $actor?->id,
                eventType: 'SALES_CHANNEL_ORDER_MAPPING_RESOLVED',
                targetType: 'sales_channel_order',
                targetId: $orderId,
                auditMetadata: [
                    'status' => $result['body']['status'] ?? null,
                    'reserved_products' => $result['body']['reserved_products'] ?? [],
                ],
                ipAddress: $ipAddress,
            );
        }

        return ['http_status' => $result['http_status'], 'body' => $result['body']];
    }

    /**
     * @param  list<array{external_sku_id: string, external_variant_id?: ?string, qty: float}>  $items
     * @return array<string, float>|array{http_status: int, body: array<string, mixed>}
     */
    private function resolveRequiredProducts(Tenant $tenant, object $order, array $items): array
    {
        $requiredByProduct = [];
        foreach ($items as $item) {
            $variant = $item['external_variant_id'] ?? null;
            $mapping = DB::table('channel_sku_mappings')
                ->where('tenant_id', $tenant->id)
                ->where('connection_id', $order->connection_id)
                ->where('external_sku_id', $item['external_sku_id'])
                ->when(
                    $variant !== null && $variant !== '',
                    static fn ($q) => $q->where('external_variant_id', $variant),
                    static fn ($q) => $q->whereNull('external_variant_id'),
                )
                ->first(['product_id', 'product_uom_id']);

            if ($mapping === null) {
                return ['http_status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'body' => ['error' => 'SKU_STILL_UNMAPPED', 'external_sku_id' => $item['external_sku_id']]];
            }

            $conversion = 1.0;
            if ($mapping->product_uom_id !== null) {
                $uom = DB::table('product_uoms')->where('tenant_id', $tenant->id)->where('id', $mapping->product_uom_id)->first(['conversion_to_base']);
                if ($uom !== null) {
                    $conversion = max(0.0001, (float) $uom->conversion_to_base);
                }
            }

            $pid = (string) $mapping->product_id;
            $requiredByProduct[$pid] = ($requiredByProduct[$pid] ?? 0.0) + ((float) ($item['qty'] ?? 1) * $conversion);
        }

        return $requiredByProduct;
    }

    /**
     * @param  array<string, float>  $requiredByProduct
     * @return array{0: string, 1: array<string, float>, 2: list<string>}
     */
    private function reserveStocks(Tenant $tenant, object $order, array $requiredByProduct): array
    {
        $newStatus = 'ORDER_SYNCED';
        $reservedProducts = [];
        $lockedStocks = [];

        foreach ($requiredByProduct as $pid => $neededQty) {
            $stock = DB::table('branch_product_stocks')
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $order->branch_id)
                ->where('product_id', $pid)
                ->lockForUpdate()
                ->first();

            $available = $stock !== null ? ((float) $stock->on_hand_qty - (float) $stock->committed_qty) : 0.0;
            if ($stock === null || $available + 0.0001 < $neededQty) {
                $newStatus = 'OUT_OF_STOCK_CONFLICT';
                break;
            }
            $lockedStocks[$pid] = ['stock' => $stock, 'qty' => $neededQty];
        }

        $productIdsToPush = [];
        if ($newStatus === 'ORDER_SYNCED') {
            foreach ($lockedStocks as $pid => $entry) {
                $newCommitted = round((float) $entry['stock']->committed_qty + $entry['qty'], 4);
                DB::table('branch_product_stocks')->where('id', $entry['stock']->id)->update(['committed_qty' => number_format($newCommitted, 4, '.', ''), 'updated_at' => now()]);
                $reservedProducts[$pid] = $entry['qty'];
                $productIdsToPush[] = $pid;
            }
        }

        return [$newStatus, $reservedProducts, $productIdsToPush];
    }
}
