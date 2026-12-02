<?php

declare(strict_types=1);

namespace App\Http\Controllers\Manufacturing;

use App\Actions\Manufacturing\ManageBomAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Manufacturing\StoreBomRequest;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Manufacturing\ManufacturingEntitlementGuard;
use App\Services\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class BomController extends Controller
{
    public function __construct(
        private readonly ManageBomAction $action,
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

        return response()->json([
            'boms' => $this->action->list(
                $tenant,
                is_string($branchId) ? $branchId : null,
                is_string($status) ? $status : null,
            ),
        ]);
    }

    public function store(StoreBomRequest $request): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        /** @var User $actor */
        $actor = $request->user();
        $bom = $this->action->create($tenant, $actor, $request->validated());

        return response()->json(['bom' => $bom], Response::HTTP_CREATED);
    }

    public function update(Request $request, string $bomId): JsonResponse
    {
        $tenant = $this->currentTenant();
        if ($block = $this->entitlement->check($tenant)) {
            return response()->json($block['body'], $block['http_status']);
        }

        $validated = $request->validate([
            'status' => ['nullable', 'string', 'in:DRAFT,ACTIVE,ARCHIVED'],
            'standard_overhead_cost' => ['nullable', 'numeric', 'min:0'],
            'standard_labor_cost' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->action->updateStatus($tenant, $actor, $bomId, $validated);
        if ($updated === null) {
            return response()->json(['error' => 'BOM_NOT_FOUND'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['bom' => $updated]);
    }
}
