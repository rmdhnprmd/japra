<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Actions\Inventory\ManageStockOpnameAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\StoreOpnameLinesRequest;
use App\Http\Requests\Inventory\StoreStockOpnameRequest;
use App\Models\Branch;
use App\Models\StockOpname;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class StockOpnameController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageStockOpnameAction $manageOpname,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.view', 'inventory.stock_opname'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_opname');
        }

        $branch = $auth['branch'];
        $opnames = StockOpname::query()
            ->with(['branch:id,code,name', 'creator:id,full_name', 'approver:id,full_name', 'lines.product:id,sku,name,base_uom'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return response()->json([
            'data' => $opnames->map(static fn (StockOpname $o): array => [
                'id' => $o->id,
                'branch_id' => $o->branch_id,
                'branch_name' => $o->branch?->name,
                'opname_number' => $o->opname_number,
                'status' => $o->status,
                'notes' => $o->notes,
                'started_at' => $o->started_at?->toIso8601String(),
                'submitted_at' => $o->submitted_at?->toIso8601String(),
                'created_by_name' => $o->creator?->full_name,
                'approved_by_name' => $o->approver?->full_name,
                'lines' => $o->lines->map(static fn ($l): array => [
                    'id' => $l->id,
                    'product_id' => $l->product_id,
                    'sku' => $l->product?->sku,
                    'product_name' => $l->product?->name,
                    'base_uom' => $l->product?->base_uom,
                    'counted_at_snapshot_qty' => (float) $l->counted_at_snapshot_qty,
                    'counted_qty' => (float) $l->counted_qty,
                    'adjustment_variance' => (float) $l->adjustment_variance,
                    'unit_cost_snapshot' => (float) $l->unit_cost_snapshot,
                    'variance_value' => round((float) $l->adjustment_variance * (float) $l->unit_cost_snapshot, 2),
                    'counted_at' => $l->counted_at?->toIso8601String(),
                    'notes' => $l->notes,
                ])->values()->all(),
            ])->values()->all(),
        ]);
    }

    public function store(StoreStockOpnameRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.stock_opname'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_opname');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $opname = $this->manageOpname->start($tenant, $branch, $actor, $data['notes'] ?? null, $request->ip());

        return response()->json(['data' => $opname], Response::HTTP_CREATED);
    }

    public function recordLines(StoreOpnameLinesRequest $request, string $opnameId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($opnameId)) {
            return response()->json(['error' => 'OPNAME_NOT_FOUND', 'message' => 'Stock opname not found.'], Response::HTTP_NOT_FOUND);
        }

        $opname = StockOpname::query()->where('tenant_id', $tenant->id)->find($opnameId);
        if (! $opname instanceof StockOpname) {
            return response()->json(['error' => 'OPNAME_NOT_FOUND', 'message' => 'Stock opname not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.stock_opname'],
            requestedBranchId: $opname->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_opname', $opname->id);
        }

        $result = $this->manageOpname->recordLines($tenant, $actor, $opname, $request->validated()['lines'], $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'stock_opname', $opname->id);
        }

        return response()->json(['data' => $result['opname']]);
    }

    public function submit(Request $request, string $opnameId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($opnameId)) {
            return response()->json(['error' => 'OPNAME_NOT_FOUND', 'message' => 'Stock opname not found.'], Response::HTTP_NOT_FOUND);
        }

        $opname = StockOpname::query()->where('tenant_id', $tenant->id)->find($opnameId);
        if (! $opname instanceof StockOpname) {
            return response()->json(['error' => 'OPNAME_NOT_FOUND', 'message' => 'Stock opname not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.stock_opname'],
            requestedBranchId: $opname->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_opname', $opname->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageOpname->submit($tenant, $branch, $actor, $opname, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'stock_opname', $opname->id);
        }

        return response()->json([
            'data' => $result['opname'],
            'approval_item_id' => $result['approval_item']->id,
        ]);
    }
}
