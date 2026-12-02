<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Channels\ManageSalesChannelsAction;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class SalesChannelController extends Controller
{
    public function __construct(
        private readonly ManageSalesChannelsAction $action,
        private readonly TenantContext $tenantContext,
    ) {}

    private function currentTenant(): Tenant
    {
        return Tenant::query()->findOrFail((string) $this->tenantContext->tenantId());
    }

    public function overview(): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->action->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        return response()->json($this->action->overview($tenant));
    }

    public function storeConnection(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->action->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $validated = $request->validate([
            'branch_id' => ['required', 'uuid'],
            'provider' => ['required', 'string', 'in:SHOPEE,TOKOPEDIA,TIKTOK_SHOP'],
            'external_shop_id' => ['required', 'string', 'max:100'],
            'shop_name' => ['nullable', 'string', 'max:150'],
            'access_token' => ['required', 'string', 'max:2000'],
            'refresh_token' => ['nullable', 'string', 'max:2000'],
            'token_expires_at' => ['nullable', 'date'],
            'buffer_qty' => ['nullable', 'integer', 'min:0', 'max:100000'],
        ]);

        return response()->json([
            'connection' => $this->action->createConnection($tenant, $validated),
        ], Response::HTTP_CREATED);
    }

    public function updateConnection(Request $request, string $connectionId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->action->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $validated = $request->validate([
            'shop_name' => ['nullable', 'string', 'max:150'],
            'buffer_qty' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'status' => ['nullable', 'string', 'in:CHANNEL_CONNECTED,TOKEN_EXPIRED,DISCONNECTED'],
            'access_token' => ['nullable', 'string', 'max:2000'],
            'refresh_token' => ['nullable', 'string', 'max:2000'],
            'token_expires_at' => ['nullable', 'date'],
        ]);

        $updated = $this->action->updateConnection($tenant, $connectionId, $validated);
        if ($updated === null) {
            return response()->json(['error' => 'CONNECTION_NOT_FOUND'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['connection' => $updated]);
    }

    public function upsertSkuMapping(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->action->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $validated = $request->validate([
            'connection_id' => ['required', 'uuid'],
            'external_sku_id' => ['required', 'string', 'max:120'],
            'external_variant_id' => ['nullable', 'string', 'max:120'],
            'product_id' => ['required', 'uuid'],
            'product_uom_id' => ['nullable', 'uuid'],
        ]);

        return response()->json([
            'mapping' => $this->action->upsertSkuMapping($tenant, $validated),
        ], Response::HTTP_CREATED);
    }

    public function orders(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->action->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $status = $request->query('status');

        return response()->json([
            'orders' => $this->action->listOrders($tenant, is_string($status) ? $status : null),
        ]);
    }

    public function resolveMapping(string $orderId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->action->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $result = $this->action->resolveUnmappedOrder($tenant, $orderId);

        return response()->json($result['body'], $result['http_status']);
    }
}
