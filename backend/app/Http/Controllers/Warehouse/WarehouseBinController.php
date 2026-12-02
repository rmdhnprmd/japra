<?php

declare(strict_types=1);

namespace App\Http\Controllers\Warehouse;

use App\Actions\Warehouse\ManageWarehouseBinAction;
use App\Actions\Warehouse\WarehouseExpiryFeedAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Warehouse\StoreWarehouseBinRequest;
use App\Models\Tenant;
use App\Models\User;
use App\Services\TenantContext;
use App\Services\Warehouse\WarehouseEntitlementGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class WarehouseBinController extends Controller
{
    public function __construct(
        private readonly ManageWarehouseBinAction $binAction,
        private readonly WarehouseExpiryFeedAction $feedAction,
        private readonly WarehouseEntitlementGuard $entitlement,
        private readonly TenantContext $tenantContext,
    ) {}

    private function currentTenant(): Tenant
    {
        return Tenant::query()->findOrFail((string) $this->tenantContext->tenantId());
    }

    public function overview(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $branchId = $request->query('branch_id');

        return response()->json([
            'overview' => $this->feedAction->overview($tenant, is_string($branchId) ? $branchId : null),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $branchId = $request->query('branch_id');
        $activeOnly = filter_var($request->query('active_only', false), FILTER_VALIDATE_BOOLEAN);

        return response()->json([
            'bins' => $this->binAction->list($tenant, is_string($branchId) ? $branchId : null, $activeOnly),
        ]);
    }

    public function store(StoreWarehouseBinRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();

        return response()->json(
            ['bin' => $this->binAction->create($tenant, $actor, $request->validated())],
            Response::HTTP_CREATED,
        );
    }

    public function update(Request $request, string $binId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $validated = $request->validate([
            'name' => ['nullable', 'string', 'max:120'],
            'zone' => ['nullable', 'string', 'max:40'],
            'aisle' => ['nullable', 'string', 'max:30'],
            'rack' => ['nullable', 'string', 'max:30'],
            'level' => ['nullable', 'string', 'max:30'],
            'capacity_qty' => ['nullable', 'numeric', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $bin = $this->binAction->update($tenant, $actor, $binId, $validated);
        if ($bin === null) {
            return response()->json(['error' => 'BIN_NOT_FOUND'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['bin' => $bin]);
    }
}
