<?php

declare(strict_types=1);

namespace App\Http\Controllers\Manufacturing;

use App\Actions\Manufacturing\ExecuteWorkOrderAction;
use App\Actions\Manufacturing\ManageWorkOrderAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Manufacturing\ConsumeWorkOrderMaterialsRequest;
use App\Http\Requests\Manufacturing\ReceiveWorkOrderOutputRequest;
use App\Http\Requests\Manufacturing\StoreWorkOrderRequest;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Manufacturing\ManufacturingEntitlementGuard;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class WorkOrderController extends Controller
{
    public function __construct(
        private readonly ManageWorkOrderAction $manageAction,
        private readonly ExecuteWorkOrderAction $executeAction,
        private readonly ManufacturingEntitlementGuard $entitlement,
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

        $branchId = $request->query('branch_id');
        $status = $request->query('status');

        return response()->json($this->manageAction->overview(
            $tenant,
            is_string($branchId) ? $branchId : null,
            is_string($status) ? $status : null,
        ));
    }

    public function store(StoreWorkOrderRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();
        $res = $this->manageAction->create($tenant, $actor, $request->validated());

        return response()->json($res['body'], $res['http_status']);
    }

    public function show(string $woId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $wo = $this->manageAction->show($tenant, $woId);
        if ($wo === null) {
            return response()->json(['error' => 'WORK_ORDER_NOT_FOUND'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['work_order' => $wo]);
    }

    public function release(Request $request, string $woId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();
        $res = $this->manageAction->transition($tenant, $actor, $woId, 'RELEASED');

        return response()->json($res['body'], $res['http_status']);
    }

    public function cancel(Request $request, string $woId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();
        $res = $this->manageAction->transition($tenant, $actor, $woId, 'CANCELLED');

        return response()->json($res['body'], $res['http_status']);
    }

    public function consume(ConsumeWorkOrderMaterialsRequest $request, string $woId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();
        $res = $this->executeAction->consumeMaterials($tenant, $actor, $woId, $request->validated());

        return response()->json($res['body'], $res['http_status']);
    }

    public function receiveOutput(ReceiveWorkOrderOutputRequest $request, string $woId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();
        $res = $this->executeAction->receiveOutput($tenant, $actor, $woId, $request->validated());

        return response()->json($res['body'], $res['http_status']);
    }
}
