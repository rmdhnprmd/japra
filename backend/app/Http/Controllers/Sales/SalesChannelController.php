<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Channels\ManageSalesChannelsAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Channels\StoreSalesChannelConnectionRequest;
use App\Http\Requests\Channels\UpdateSalesChannelConnectionRequest;
use App\Http\Requests\Channels\UpsertChannelSkuMappingRequest;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class SalesChannelController extends Controller
{
    /** @var list<string> */
    private const VIEW_PERMISSIONS = ['sales_channels.view', 'sales_channels.manage', 'sales_channels.reconcile_settlement'];

    /** @var list<string> */
    private const MANAGE_PERMISSIONS = ['sales_channels.manage'];

    public function __construct(
        private readonly ManageSalesChannelsAction $action,
        private readonly OperationalAccessGuard $accessGuard,
    ) {}

    public function overview(Request $request): JsonResponse
    {
        return $this->authorizeChannelRequest($request, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false, 'sales_channel', null, function (Tenant $t, ?Branch $b): JsonResponse {
            return response()->json($this->action->overview($t, $b?->id));
        });
    }

    public function storeConnection(StoreSalesChannelConnectionRequest $request): JsonResponse
    {
        $validated = $request->validated();

        return $this->authorizeChannelRequest($request, self::MANAGE_PERMISSIONS, (string) $validated['branch_id'], true, true, 'sales_channel_connection', null, function (Tenant $t, ?Branch $b, User $u) use ($request, $validated): JsonResponse {
            $result = $this->action->createConnection($t, $validated, $u, $request->ip());

            return $result['ok']
                ? response()->json(['connection' => $result['connection']], Response::HTTP_CREATED)
                : response()->json(['error' => $result['error'], 'message' => $result['message']], $result['status']);
        });
    }

    public function updateConnection(UpdateSalesChannelConnectionRequest $request, string $connectionId): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);
        $branchId = $this->action->findConnectionBranchId($tenant, $connectionId);

        return $this->authorizeChannelRequest($request, self::MANAGE_PERMISSIONS, $branchId, true, $branchId !== null, 'sales_channel_connection', $connectionId, function (Tenant $t, ?Branch $b, User $u) use ($request, $connectionId, $branchId): JsonResponse {
            if ($branchId === null) {
                return response()->json(['error' => 'CONNECTION_NOT_FOUND'], Response::HTTP_NOT_FOUND);
            }
            $updated = $this->action->updateConnection($t, $connectionId, $request->validated(), $u, $request->ip());

            return $updated === null ? response()->json(['error' => 'CONNECTION_NOT_FOUND'], Response::HTTP_NOT_FOUND) : response()->json(['connection' => $updated]);
        });
    }

    public function upsertSkuMapping(UpsertChannelSkuMappingRequest $request): JsonResponse
    {
        $validated = $request->validated();
        [, $tenant] = $this->resolveTenant($request);
        $branchId = $this->action->findConnectionBranchId($tenant, (string) $validated['connection_id']);

        return $this->authorizeChannelRequest($request, self::MANAGE_PERMISSIONS, $branchId, true, $branchId !== null, 'channel_sku_mapping', (string) $validated['connection_id'], function (Tenant $t, ?Branch $b, User $u) use ($request, $validated, $branchId): JsonResponse {
            return $branchId === null
                ? response()->json(['error' => 'CONNECTION_NOT_FOUND'], Response::HTTP_NOT_FOUND)
                : response()->json(['mapping' => $this->action->upsertSkuMapping($t, $validated, $u, $request->ip())], Response::HTTP_CREATED);
        });
    }

    public function orders(Request $request): JsonResponse
    {
        return $this->authorizeChannelRequest($request, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false, 'sales_channel_order', null, function (Tenant $t, ?Branch $b) use ($request): JsonResponse {
            $status = $request->query('status');
            $page = max(1, (int) $request->query('page', 1));
            $perPage = max(1, min((int) $request->query('per_page', 50), 100));

            return response()->json($this->action->paginateOrders($t, is_string($status) ? $status : null, $b?->id, $page, $perPage));
        });
    }

    public function resolveMapping(Request $request, string $orderId): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);
        $branchId = $this->action->findOrderBranchId($tenant, $orderId);

        return $this->authorizeChannelRequest($request, self::MANAGE_PERMISSIONS, $branchId, true, $branchId !== null, 'sales_channel_order', $orderId, function (Tenant $t, ?Branch $b, User $u) use ($request, $orderId, $branchId): JsonResponse {
            if ($branchId === null) {
                return response()->json(['error' => 'ORDER_NOT_FOUND'], Response::HTTP_NOT_FOUND);
            }
            $result = $this->action->resolveUnmappedOrder($t, $orderId, $u, $request->ip());

            return response()->json($result['body'], $result['http_status']);
        });
    }

    /**
     * @param  list<string>  $permissions
     * @param  callable(Tenant, ?Branch, User): JsonResponse  $callback
     */
    private function authorizeChannelRequest(
        Request $request,
        array $permissions,
        ?string $branchId,
        bool $isMutation,
        bool $requireBranch,
        string $targetType,
        ?string $targetId,
        callable $callback,
    ): JsonResponse {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, $permissions, $branchId, $isMutation, $requireBranch);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, $targetType, $targetId);
        }
        if ($block = $this->action->checkEntitlement($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        return $callback($tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null, $actor);
    }
}
