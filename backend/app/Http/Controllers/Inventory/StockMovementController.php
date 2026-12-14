<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\StockMovement;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\Uid\Uuid;

final class StockMovementController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly OffsetPaginator $paginator,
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
        $sortKey = strtolower(trim((string) $request->query('sort', '')));
        $sortDir = strtolower(trim((string) $request->query('dir', 'desc'))) === 'asc' ? 'asc' : 'desc';

        $query = StockMovement::query()
            ->with(['branch:id,code,name', 'product:id,sku,name,base_uom'])
            ->where('stock_movements.tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('stock_movements.branch_id', $branch->id))
            ->when($productId !== null && $productId !== '', static function ($q) use ($productId): void {
                if (Uuid::isValid($productId)) {
                    $q->where('stock_movements.product_id', $productId);
                } else {
                    $q->whereRaw('1 = 0');
                }
            })
            ->when($movementType !== null && $movementType !== '', static fn ($q) => $q->where('stock_movements.movement_type', $movementType));

        if ($sortKey === 'branch') {
            $query->leftJoin('branches', 'branches.id', '=', 'stock_movements.branch_id');
        } elseif ($sortKey === 'sku') {
            $query->leftJoin('products', 'products.id', '=', 'stock_movements.product_id');
        }

        match ($sortKey) {
            'occurred_at' => $query
                ->orderBy('stock_movements.occurred_at', $sortDir)
                ->orderBy('stock_movements.created_at', $sortDir),
            'branch' => $query->orderByRaw("COALESCE(branches.name, branches.code, '') {$sortDir}"),
            'sku' => $query->orderByRaw("COALESCE(products.sku, '') {$sortDir}"),
            'movement_type' => $query->orderBy('stock_movements.movement_type', $sortDir),
            'reference_type' => $query->orderBy('stock_movements.reference_type', $sortDir),
            'qty' => $query->orderBy('stock_movements.qty', $sortDir),
            'unit_cost' => $query->orderBy('stock_movements.unit_cost', $sortDir),
            'balance_after' => $query->orderBy('stock_movements.balance_after', $sortDir),
            default => $query
                ->orderByDesc('stock_movements.occurred_at')
                ->orderByDesc('stock_movements.created_at'),
        };

        if ($sortKey !== '' && $sortKey !== 'occurred_at') {
            $query
                ->orderByDesc('stock_movements.occurred_at')
                ->orderByDesc('stock_movements.created_at');
        }

        if ($request->query->has('page') || $request->query->has('per_page')) {
            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request), ['stock_movements.*']);
            $items = collect($page->items());

            return response()->json([
                'data' => $items->map(fn (StockMovement $m): array => $this->serializeMovement($m))->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
            ]);
        }

        $limit = min(200, max(10, (int) $request->query('limit', 50)));
        $movements = $query->select('stock_movements.*')->limit($limit)->get();

        return response()->json([
            'data' => $movements->map(fn (StockMovement $m): array => $this->serializeMovement($m))->values()->all(),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeMovement(StockMovement $m): array
    {
        return [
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
        ];
    }
}
