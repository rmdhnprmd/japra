<?php

declare(strict_types=1);

namespace App\Http\Resources\Purchasing;

use App\Models\Branch;
use App\Models\GoodsReceivedNote;
use App\Models\GoodsReceivedNoteLine;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Purchasing\PurchasingDocumentTraceService;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

final class GrnResource
{
    public function __construct(
        private readonly OffsetPaginator $paginator,
        private readonly PurchasingDocumentTraceService $traceService,
    ) {}

    /** @return list<string> */
    public static function relations(): array
    {
        return [
            'branch:id,code,name',
            'purchaseOrder:id,tenant_id,branch_id,supplier_id,po_number,status,total_amount,created_by,approved_by,submitted_at,approved_at,created_at',
            'purchaseOrder.supplier:id,code,name,pic_name,avatar_data_url',
            'receiver:id,full_name,avatar_data_url',
            'reverser:id,full_name,avatar_data_url',
            'lines.product:id,sku,name,base_uom',
            'lines.batch:id,batch_number,expiry_date',
            'lines.bin:id,bin_code,name',
        ];
    }

    /** @return array<string, mixed> */
    public function indexPayload(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [$baseQuery, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        if ($request->query->has('page') || $request->query->has('per_page')) {
            $statusCounts = $this->paginator->countByStatus($baseQuery);
            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));
            $grns = collect($page->items());

            return [
                'data' => $grns->map(fn (GoodsReceivedNote $g): array => $this->formatGrn($g))->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
                'status_counts' => $statusCounts,
            ];
        }

        $grns = $query->limit(150)->get();

        return [
            'data' => $grns->map(fn (GoodsReceivedNote $g): array => $this->formatGrn($g))->values()->all(),
        ];
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        return $query->limit(2000)
            ->get()
            ->map(fn (GoodsReceivedNote $g): array => $this->formatGrn($g))
            ->values()
            ->all();
    }

    /**
     * @return array{
     *   0: Builder<GoodsReceivedNote>,
     *   1: Builder<GoodsReceivedNote>
     * }
     */
    private function buildFilteredQueries(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $statusFilter = $request->query('status') ? strtoupper(trim((string) $request->query('status'))) : null;
        if ($statusFilter === '' || $statusFilter === 'ALL') {
            $statusFilter = null;
        }
        $search = trim((string) $request->query('q', ''));
        $sortKey = strtolower(trim((string) $request->query('sort', '')));
        $sortDir = strtolower(trim((string) $request->query('dir', 'desc'))) === 'asc' ? 'asc' : 'desc';

        $baseQuery = GoodsReceivedNote::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($search !== '', static function ($query) use ($search): void {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $query->where(static function ($sub) use ($like): void {
                    $sub->where('grn_number', 'ilike', $like)
                        ->orWhere('vendor_delivery_no', 'ilike', $like)
                        ->orWhere('notes', 'ilike', $like)
                        ->orWhereHas('purchaseOrder', static function ($poq) use ($like): void {
                            $poq->where('po_number', 'ilike', $like)
                                ->orWhereHas('supplier', static fn ($sq) => $sq->where('name', 'ilike', $like));
                        })
                        ->orWhereHas('receiver', static fn ($uq) => $uq->where('full_name', 'ilike', $like))
                        ->orWhereHas('branch', static fn ($bq) => $bq->where('name', 'ilike', $like)->orWhere('code', 'ilike', $like))
                        ->orWhereHas('lines.product', static fn ($pq) => $pq->where('sku', 'ilike', $like)->orWhere('name', 'ilike', $like));
                });
            });

        $query = (clone $baseQuery)
            ->with(self::relations())
            ->when($statusFilter !== null, static fn ($q) => $q->where('status', $statusFilter));

        match ($sortKey) {
            'number' => $query->orderBy('grn_number', $sortDir),
            'supplier' => $query->orderBy(
                Supplier::withTrashed()
                    ->select('suppliers.name')
                    ->join('purchase_orders', 'purchase_orders.supplier_id', '=', 'suppliers.id')
                    ->whereColumn('purchase_orders.id', 'goods_received_notes.purchase_order_id')
                    ->limit(1),
                $sortDir,
            ),
            'receiver' => $query->orderBy(
                User::select('full_name')
                    ->whereColumn('users.id', 'goods_received_notes.received_by')
                    ->limit(1),
                $sortDir,
            ),
            'total' => $query->orderBy(
                GoodsReceivedNoteLine::query()
                    ->selectRaw('COALESCE(SUM(line_total), 0)')
                    ->whereColumn('goods_received_note_lines.goods_received_note_id', 'goods_received_notes.id'),
                $sortDir,
            ),
            'status' => $query->orderBy('status', $sortDir),
            default => $query->orderByDesc('received_at'),
        };

        if ($sortKey !== '') {
            $query->orderByDesc('received_at');
        }

        return [$baseQuery, $query];
    }

    /** @return array<string, mixed> */
    public function detailPayload(GoodsReceivedNote $grn, User $actor): array
    {
        return [
            'data' => [
                ...$this->formatGrn($grn),
                'trace' => $this->traceService->forGrn($grn, $actor),
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function formatMutationGrn(GoodsReceivedNote $grn): array
    {
        $grn->load(self::relations());

        return $this->formatGrn($grn);
    }

    /** @return array<string, mixed> */
    public function formatGrn(GoodsReceivedNote $g): array
    {
        return [
            'id' => $g->id,
            'branch_id' => $g->branch_id,
            'branch_code' => $g->branch?->code,
            'branch_name' => $g->branch?->name,
            'purchase_order_id' => $g->purchase_order_id,
            'po_number' => $g->purchaseOrder?->po_number,
            'supplier_id' => $g->purchaseOrder?->supplier_id,
            'supplier_code' => $g->purchaseOrder?->supplier?->code,
            'supplier_name' => $g->purchaseOrder?->supplier?->name,
            'supplier_pic_name' => $g->purchaseOrder?->supplier?->pic_name,
            'supplier_avatar_data_url' => $g->purchaseOrder?->supplier?->avatar_data_url,
            'grn_number' => $g->grn_number,
            'vendor_delivery_no' => $g->vendor_delivery_no,
            'status' => $g->status,
            'notes' => $g->notes,
            'received_by_name' => $g->receiver?->full_name,
            'received_by_avatar_data_url' => $g->receiver?->avatar_data_url,
            'received_at' => $g->received_at?->toIso8601String(),
            'reversed_by_name' => $g->reverser?->full_name,
            'reversed_by_avatar_data_url' => $g->reverser?->avatar_data_url,
            'reversed_at' => $g->reversed_at?->toIso8601String(),
            'reversal_reason' => $g->reversal_reason,
            'lines' => $g->lines->map(static fn (GoodsReceivedNoteLine $l): array => [
                'id' => $l->id,
                'purchase_order_line_id' => $l->purchase_order_line_id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'uom_name' => $l->uom_name,
                'batch_id' => $l->batch_id,
                'batch_number' => $l->batch_number ?? $l->batch?->batch_number,
                'expiry_date' => $l->expiry_date?->toDateString() ?? $l->batch?->expiry_date?->toDateString(),
                'bin_id' => $l->bin_id,
                'bin_code' => $l->bin?->bin_code,
                'bin_name' => $l->bin?->name,
                'received_qty' => (float) $l->received_qty,
                'damaged_qty' => (float) $l->damaged_qty,
                'unit_cost' => (float) $l->unit_cost,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
        ];
    }
}
