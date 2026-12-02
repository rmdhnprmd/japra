<?php

declare(strict_types=1);

namespace App\Http\Controllers\Warehouse;

use App\Actions\Warehouse\ManageInventoryBatchAction;
use App\Actions\Warehouse\WarehouseExpiryFeedAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Warehouse\AllocateInventoryBatchRequest;
use App\Http\Requests\Warehouse\ReceiveInventoryBatchRequest;
use App\Http\Requests\Warehouse\TransferBatchBinRequest;
use App\Models\Tenant;
use App\Models\User;
use App\Services\TenantContext;
use App\Services\Warehouse\BatchAllocationService;
use App\Services\Warehouse\WarehouseEntitlementGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class InventoryBatchController extends Controller
{
    public function __construct(
        private readonly ManageInventoryBatchAction $batchAction,
        private readonly BatchAllocationService $allocationService,
        private readonly WarehouseExpiryFeedAction $feedAction,
        private readonly WarehouseEntitlementGuard $entitlement,
        private readonly TenantContext $tenantContext,
    ) {}

    private function currentTenant(): Tenant
    {
        return Tenant::query()->findOrFail((string) $this->tenantContext->tenantId());
    }

    public function index(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        return response()->json([
            'batches' => $this->batchAction->listBatches($tenant, [
                'branch_id' => $request->query('branch_id'),
                'product_id' => $request->query('product_id'),
                'bin_id' => $request->query('bin_id'),
                'status' => $request->query('status'),
                'search' => $request->query('search'),
            ]),
        ]);
    }

    public function receive(ReceiveInventoryBatchRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();
        $result = $this->batchAction->receiveBatch($tenant, $actor, $request->validated());

        return response()->json($result['body'], $result['http_status']);
    }

    public function allocate(AllocateInventoryBatchRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();
        $result = $this->allocationService->allocate($tenant, $actor, $request->validated());

        return response()->json($result['body'], $result['http_status']);
    }

    public function transferBin(TransferBatchBinRequest $request, string $batchId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();
        $result = $this->batchAction->transferBin($tenant, $actor, $batchId, $request->validated());

        return response()->json($result['body'], $result['http_status']);
    }

    public function updateStatus(Request $request, string $batchId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $validated = $request->validate([
            'status' => ['required', 'in:ACTIVE,QUARANTINE,EXPIRED'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $result = $this->batchAction->updateStatus(
            $tenant,
            $actor,
            $batchId,
            (string) $validated['status'],
            isset($validated['notes']) ? (string) $validated['notes'] : null,
        );

        return response()->json($result['body'], $result['http_status']);
    }

    public function expiryAlerts(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $branchId = $request->query('branch_id');
        $days = (int) $request->query('days', 90);

        return response()->json([
            'alerts' => $this->feedAction->expiryAlerts($tenant, is_string($branchId) ? $branchId : null, $days),
        ]);
    }

    public function movements(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $batchId = $request->query('batch_id');
        $branchId = $request->query('branch_id');

        return response()->json([
            'movements' => $this->feedAction->listMovements(
                $tenant,
                is_string($batchId) ? $batchId : null,
                is_string($branchId) ? $branchId : null,
            ),
        ]);
    }
}
