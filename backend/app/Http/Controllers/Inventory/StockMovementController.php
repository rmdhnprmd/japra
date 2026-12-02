<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\StockMovement;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\Uid\Uuid;

final class StockMovementController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.view', 'inventory.receive_stock', 'inventory.dispatch_outbound'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_movement');
        }

        $branch = $auth['branch'];
        $productId = $request->query('product_id') ? trim((string) $request->query('product_id')) : null;
        $movementType = $request->query('movement_type') ? strtoupper(trim((string) $request->query('movement_type'))) : null;
        $limit = min(200, max(10, (int) $request->query('limit', 50)));

        $movements = StockMovement::query()
            ->with(['branch:id,code,name', 'product:id,sku,name,base_uom'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($productId !== null && $productId !== '', static function ($q) use ($productId): void {
                if (Uuid::isValid($productId)) {
                    $q->where('product_id', $productId);
                } else {
                    $q->whereRaw('1 = 0');
                }
            })
            ->when($movementType !== null && $movementType !== '', static fn ($q) => $q->where('movement_type', $movementType))
            ->orderByDesc('occurred_at')
            ->orderByDesc('created_at')
            ->limit($limit)
            ->get();

        return response()->json([
            'data' => $movements->map(static fn (StockMovement $m): array => [
                'id' => $m->id,
                'branch_id' => $m->branch_id,
                'branch_code' => $m->branch?->code,
                'branch_name' => $m->branch?->name,
                'product_id' => $m->product_id,
                'sku' => $m->product?->sku,
                'product_name' => $m->product?->name,
                'base_uom' => $m->product?->base_uom,
                'movement_type' => $m->movement_type,
                'reference_type' => $m->reference_type,
                'reference_id' => $m->reference_id,
                'qty' => (float) $m->qty,
                'unit_cost' => (float) $m->unit_cost,
                'balance_after' => (float) $m->balance_after,
                'occurred_at' => $m->occurred_at?->toIso8601String(),
                'is_sample_data' => $m->is_sample_data,
            ])->values()->all(),
        ]);
    }
}
