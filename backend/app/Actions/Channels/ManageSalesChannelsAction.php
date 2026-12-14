<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Jobs\Channels\PushChannelStockJob;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Channels\ChannelTokenCipher;
use App\Services\SecurityAuditLogger;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Operational Sales Channels add-on mutations (connections and SKU mappings) and delegation
 * to modular query and order-resolution services.
 */
final class ManageSalesChannelsAction
{
    public function __construct(
        private readonly ChannelTokenCipher $cipher,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly SalesChannelsQueryService $queryService,
        private readonly SalesChannelOrderResolver $orderResolver,
    ) {}

    public function findConnectionBranchId(Tenant $tenant, string $connectionId): ?string
    {
        return $this->queryService->findConnectionBranchId($tenant, $connectionId);
    }

    public function findOrderBranchId(Tenant $tenant, string $orderId): ?string
    {
        return $this->queryService->findOrderBranchId($tenant, $orderId);
    }

    /** @return ?array{http_status: int, body: array<string, mixed>} */
    public function checkEntitlement(Tenant $tenant): ?array
    {
        return $this->queryService->checkEntitlement($tenant);
    }

    /** @return array<string, mixed> */
    public function overview(Tenant $tenant, ?string $branchId = null): array
    {
        return $this->queryService->overview($tenant, $branchId);
    }

    /** @return list<array<string, mixed>> */
    public function listOrders(Tenant $tenant, ?string $status, ?string $branchId = null, int $limit = 100, int $offset = 0): array
    {
        return $this->queryService->listOrders($tenant, $status, $branchId, $limit, $offset);
    }

    /** @return array{orders: list<array<string, mixed>>, meta: array{current_page: int, per_page: int, total: int, last_page: int}} */
    public function paginateOrders(Tenant $tenant, ?string $status, ?string $branchId, int $page, int $perPage): array
    {
        return $this->queryService->paginateOrders($tenant, $status, $branchId, $page, $perPage);
    }

    /** @return array{http_status: int, body: array<string, mixed>} */
    public function resolveUnmappedOrder(Tenant $tenant, string $orderId, ?User $actor = null, ?string $ipAddress = null): array
    {
        return $this->orderResolver->resolveUnmappedOrder($tenant, $orderId, $actor, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, connection: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function createConnection(Tenant $tenant, array $data, ?User $actor = null, ?string $ipAddress = null): array
    {
        $id = Uuid::v7()->toRfc4122();
        $encrypted = $this->cipher->encrypt([
            'access_token' => (string) $data['access_token'],
            'refresh_token' => (string) ($data['refresh_token'] ?? ''),
        ]);

        $branchId = (string) $data['branch_id'];
        $provider = strtoupper((string) $data['provider']);
        $externalShopId = trim((string) $data['external_shop_id']);
        $bufferQty = max(0, (int) ($data['buffer_qty'] ?? 0));

        $exists = DB::table('sales_channel_connections')
            ->where('tenant_id', $tenant->id)
            ->where('provider', $provider)
            ->where('external_shop_id', $externalShopId)
            ->exists();

        if ($exists) {
            return ['ok' => false, 'status' => Response::HTTP_CONFLICT, 'error' => 'CHANNEL_CONNECTION_ALREADY_EXISTS', 'message' => 'A marketplace connection for this provider and external shop ID already exists.'];
        }

        try {
            DB::table('sales_channel_connections')->insert([
                'id' => $id,
                'tenant_id' => $tenant->id,
                'branch_id' => $branchId,
                'provider' => $provider,
                'external_shop_id' => $externalShopId,
                'shop_name' => isset($data['shop_name']) ? trim((string) $data['shop_name']) : null,
                'encrypted_tokens' => $encrypted,
                'token_expires_at' => $data['token_expires_at'] ?? now()->addDays(30),
                'buffer_qty' => $bufferQty,
                'status' => 'CHANNEL_CONNECTED',
                'is_sample_data' => false,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } catch (QueryException $e) {
            if (($e->errorInfo[0] ?? null) === '23505') {
                return ['ok' => false, 'status' => Response::HTTP_CONFLICT, 'error' => 'CHANNEL_CONNECTION_ALREADY_EXISTS', 'message' => 'A marketplace connection for this provider and external shop ID already exists.'];
            }
            throw $e;
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branchId,
            actorId: $actor?->id,
            eventType: 'SALES_CHANNEL_CONNECTION_CREATED',
            targetType: 'sales_channel_connection',
            targetId: $id,
            auditMetadata: ['provider' => $provider, 'external_shop_id' => $externalShopId, 'buffer_qty' => $bufferQty],
            ipAddress: $ipAddress,
        );

        return [
            'ok' => true,
            'connection' => (array) DB::table('sales_channel_connections')->where('id', $id)->first(['id', 'branch_id', 'provider', 'external_shop_id', 'shop_name', 'buffer_qty', 'status', 'token_expires_at', 'created_at']),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return ?array<string, mixed>
     */
    public function updateConnection(Tenant $tenant, string $connectionId, array $data, ?User $actor = null, ?string $ipAddress = null): ?array
    {
        $existing = DB::table('sales_channel_connections')->where('tenant_id', $tenant->id)->where('id', $connectionId)->first();
        if ($existing === null) {
            return null;
        }

        $updates = ['updated_at' => now()];
        if (array_key_exists('buffer_qty', $data)) {
            $updates['buffer_qty'] = max(0, (int) $data['buffer_qty']);
        }
        if (array_key_exists('status', $data)) {
            $updates['status'] = strtoupper((string) $data['status']);
        }
        if (array_key_exists('shop_name', $data)) {
            $updates['shop_name'] = $data['shop_name'] !== null ? trim((string) $data['shop_name']) : null;
        }
        if (isset($data['access_token']) && $data['access_token'] !== '') {
            $updates['encrypted_tokens'] = $this->cipher->encrypt([
                'access_token' => (string) $data['access_token'],
                'refresh_token' => (string) ($data['refresh_token'] ?? ''),
            ]);
            $updates['token_expires_at'] = $data['token_expires_at'] ?? now()->addDays(30);
        }

        DB::table('sales_channel_connections')->where('id', $connectionId)->update($updates);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: (string) $existing->branch_id,
            actorId: $actor?->id,
            eventType: 'SALES_CHANNEL_CONNECTION_UPDATED',
            targetType: 'sales_channel_connection',
            targetId: $connectionId,
            auditMetadata: ['updated_fields' => array_values(array_diff(array_keys($updates), ['updated_at', 'encrypted_tokens'])), 'tokens_rotated' => array_key_exists('encrypted_tokens', $updates)],
            ipAddress: $ipAddress,
        );

        return (array) DB::table('sales_channel_connections')->where('id', $connectionId)->first(['id', 'branch_id', 'provider', 'external_shop_id', 'shop_name', 'buffer_qty', 'status', 'token_expires_at', 'updated_at']);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function upsertSkuMapping(Tenant $tenant, array $data, ?User $actor = null, ?string $ipAddress = null): array
    {
        $connection = DB::table('sales_channel_connections')->where('tenant_id', $tenant->id)->where('id', (string) $data['connection_id'])->first(['id', 'branch_id']);
        if ($connection === null) {
            abort(Response::HTTP_NOT_FOUND, 'Sales channel connection not found.');
        }

        $variant = isset($data['external_variant_id']) && $data['external_variant_id'] !== '' ? trim((string) $data['external_variant_id']) : null;
        $sku = trim((string) $data['external_sku_id']);
        $productId = (string) $data['product_id'];
        $productUomId = $data['product_uom_id'] ?? null;

        $mappingId = DB::transaction(function () use ($tenant, $connection, $sku, $variant, $productId, $productUomId): string {
            $existing = DB::table('channel_sku_mappings')
                ->where('tenant_id', $tenant->id)
                ->where('connection_id', $connection->id)
                ->where('external_sku_id', $sku)
                ->when($variant !== null, static fn ($q) => $q->where('external_variant_id', $variant), static fn ($q) => $q->whereNull('external_variant_id'))
                ->lockForUpdate()
                ->first(['id']);

            $id = $existing !== null ? (string) $existing->id : Uuid::v7()->toRfc4122();
            if ($existing !== null) {
                DB::table('channel_sku_mappings')->where('id', $id)->update(['product_id' => $productId, 'product_uom_id' => $productUomId, 'updated_at' => now()]);
            } else {
                DB::table('channel_sku_mappings')->insert([
                    'id' => $id,
                    'tenant_id' => $tenant->id,
                    'connection_id' => $connection->id,
                    'external_sku_id' => $sku,
                    'external_variant_id' => $variant,
                    'product_id' => $productId,
                    'product_uom_id' => $productUomId,
                    'is_sample_data' => false,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            DB::afterCommit(static function () use ($tenant, $connection, $productId): void {
                PushChannelStockJob::dispatch($tenant->id, (string) $connection->branch_id, $productId);
            });

            return $id;
        });

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: (string) $connection->branch_id,
            actorId: $actor?->id,
            eventType: 'SALES_CHANNEL_SKU_MAPPING_UPSERTED',
            targetType: 'channel_sku_mapping',
            targetId: $mappingId,
            auditMetadata: ['connection_id' => (string) $connection->id, 'external_sku_id' => $sku, 'product_id' => $productId, 'product_uom_id' => $productUomId],
            ipAddress: $ipAddress,
        );

        return (array) DB::table('channel_sku_mappings')->where('id', $mappingId)->first();
    }
}
