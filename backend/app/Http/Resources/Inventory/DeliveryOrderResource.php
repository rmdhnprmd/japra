<?php

declare(strict_types=1);

namespace App\Http\Resources\Inventory;

use App\Models\Branch;
use App\Models\DeliveryOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Sales\SalesDocumentTraceService;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class DeliveryOrderResource
{
    public function __construct(
        private readonly OffsetPaginator $paginator,
        private readonly SalesDocumentTraceService $traceService,
    ) {}

    /** @return list<string> */
    public static function listRelations(): array
    {
        return [
            'branch:id,code,name',
            'salesOrder.customer:id,code,name,pic_name,avatar_data_url',
            'dispatcher:id,full_name,avatar_data_url',
            'lines.product:id,sku,name,base_uom',
            'lines.batch:id,batch_number,expiry_date',
            'lines.bin:id,bin_code,name',
        ];
    }

    /** @return list<string> */
    public static function detailRelations(): array
    {
        return [
            'branch:id,code,name',
            'salesOrder:id,tenant_id,branch_id,so_number,customer_id,status,total_amount,sales_quotation_id,created_by,confirmed_at,created_at',
            'salesOrder.customer:id,code,name,pic_name,location_name,contact_email,phone_number,address,avatar_data_url',
            'dispatcher:id,full_name,avatar_data_url',
            'lines.product:id,sku,name,base_uom',
            'lines.batch:id,batch_number,expiry_date',
            'lines.bin:id,bin_code,name',
        ];
    }

    /** @return array<string, mixed> */
    public function indexPayload(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $prepared = $this->prepareListQueries($request, $tenant, $branch);
        $page = $this->paginator->paginate($prepared['query'], PageRequest::fromRequest($request), ['delivery_orders.*']);

        return [
            'data' => collect($page->items())->map(fn (DeliveryOrder $do): array => $this->formatDeliveryOrder($do))->values()->all(),
            'pagination' => $this->paginator->formatMeta($page),
            'status_counts' => $prepared['status_counts'],
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $prepared = $this->prepareListQueries($request, $tenant, $branch);

        return $prepared['query']
            ->select('delivery_orders.*')
            ->limit(5000)
            ->get()
            ->map(fn (DeliveryOrder $do): array => $this->formatDeliveryOrder($do))
            ->values()
            ->all();
    }

    /**
     * @return array{
     *   query: Builder<DeliveryOrder>,
     *   status_counts: array<string, int>
     * }
     */
    private function prepareListQueries(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $q = trim((string) $request->query('q', ''));
        $status = strtoupper(trim((string) $request->query('status', '')));
        $sortKey = strtolower(trim((string) $request->query('sort', '')));
        $sortDir = strtolower(trim((string) $request->query('dir', 'desc'))) === 'asc' ? 'asc' : 'desc';

        $baseQuery = DeliveryOrder::query()
            ->where('delivery_orders.tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($qb) => $qb->where('delivery_orders.branch_id', $branch->id))
            ->when($q !== '', static function ($qb) use ($q): void {
                $pattern = '%'.$q.'%';
                $qb->where(static function ($nested) use ($pattern): void {
                    $nested->where('delivery_orders.do_number', 'ilike', $pattern)
                        ->orWhere('delivery_orders.tracking_number', 'ilike', $pattern)
                        ->orWhere('delivery_orders.courier_name', 'ilike', $pattern)
                        ->orWhereHas('branch', static function ($b) use ($pattern): void {
                            $b->where('name', 'ilike', $pattern)
                                ->orWhere('code', 'ilike', $pattern);
                        })
                        ->orWhereHas('salesOrder', static function ($so) use ($pattern): void {
                            $so->where('so_number', 'ilike', $pattern)
                                ->orWhereHas('customer', static function ($c) use ($pattern): void {
                                    $c->where('name', 'ilike', $pattern)
                                        ->orWhere('pic_name', 'ilike', $pattern);
                                });
                        })
                        ->orWhereHas('dispatcher', static function ($u) use ($pattern): void {
                            $u->where('full_name', 'ilike', $pattern);
                        })
                        ->orWhereHas('lines.product', static function ($p) use ($pattern): void {
                            $p->where('sku', 'ilike', $pattern)
                                ->orWhere('name', 'ilike', $pattern);
                        });
                });
            });

        $countsRow = (clone $baseQuery)
            ->toBase()
            ->selectRaw('COUNT(*) as all_count')
            ->selectRaw("SUM(CASE WHEN delivery_orders.status = 'DISPATCHED' THEN 1 ELSE 0 END) as dispatched_count")
            ->selectRaw("SUM(CASE WHEN delivery_orders.status IN ('PARTIAL', 'PARTIAL_ON_HOLD') THEN 1 ELSE 0 END) as partial_count")
            ->selectRaw("SUM(CASE WHEN delivery_orders.status = 'HOLD_OOS_CONFLICT' THEN 1 ELSE 0 END) as hold_count")
            ->first();

        $statusCounts = [
            'ALL' => (int) ($countsRow->all_count ?? 0),
            'DISPATCHED' => (int) ($countsRow->dispatched_count ?? 0),
            'PARTIAL' => (int) ($countsRow->partial_count ?? 0),
            'HOLD' => (int) ($countsRow->hold_count ?? 0),
        ];

        $query = (clone $baseQuery)->with(self::listRelations());

        match ($status) {
            '', 'ALL' => null,
            'PARTIAL' => $query->whereIn('delivery_orders.status', ['PARTIAL', 'PARTIAL_ON_HOLD']),
            'HOLD' => $query->where('delivery_orders.status', 'HOLD_OOS_CONFLICT'),
            default => $query->where('delivery_orders.status', $status),
        };

        if ($sortKey === 'customer') {
            $query
                ->leftJoin('sales_orders', 'sales_orders.id', '=', 'delivery_orders.sales_order_id')
                ->leftJoin('customers', 'customers.id', '=', 'sales_orders.customer_id')
                ->orderByRaw("COALESCE(customers.name, '') {$sortDir}");
        } elseif ($sortKey === 'fulfillment') {
            $lineAggregate = DB::table('delivery_order_lines')
                ->select('delivery_order_id')
                ->selectRaw('COALESCE(SUM(requested_qty), 0) as requested_total')
                ->selectRaw('COALESCE(SUM(dispatched_qty), 0) as dispatched_total')
                ->where('tenant_id', $tenant->id)
                ->groupBy('delivery_order_id');

            $query
                ->leftJoinSub($lineAggregate, 'do_line_agg', 'do_line_agg.delivery_order_id', '=', 'delivery_orders.id')
                ->orderByRaw("CASE WHEN COALESCE(do_line_agg.requested_total, 0) > 0 THEN COALESCE(do_line_agg.dispatched_total, 0)::numeric / do_line_agg.requested_total::numeric ELSE 0 END {$sortDir}")
                ->orderByRaw("COALESCE(do_line_agg.dispatched_total, 0) {$sortDir}");
        } elseif ($sortKey === 'dispatched_by') {
            $query
                ->leftJoin('users as dispatchers', 'dispatchers.id', '=', 'delivery_orders.dispatched_by')
                ->orderByRaw("COALESCE(dispatchers.full_name, '') {$sortDir}");
        } else {
            match ($sortKey) {
                'do_number' => $query->orderBy('delivery_orders.do_number', $sortDir),
                'dispatched_at' => $query->orderByRaw("COALESCE(delivery_orders.dispatched_at, delivery_orders.created_at) {$sortDir}"),
                'status' => $query->orderBy('delivery_orders.status', $sortDir),
                default => $query->orderByDesc('delivery_orders.created_at'),
            };
        }

        if ($sortKey !== 'do_number') {
            $query->orderByDesc('delivery_orders.do_number');
        }

        return [
            'query' => $query,
            'status_counts' => $statusCounts,
        ];
    }

    /** @return array<string, mixed> */
    public function detailPayload(DeliveryOrder $do, User $actor, Tenant $tenant): array
    {
        return [
            'data' => $this->formatDeliveryOrderDetail($do, $actor, $tenant),
        ];
    }

    /** @return array<string, mixed> */
    public function formatDeliveryOrderDetail(DeliveryOrder $do, User $actor, Tenant $tenant): array
    {
        return array_merge($this->formatDeliveryOrder($do), [
            'branch_code' => $do->branch?->code,
            'customer_id' => $do->salesOrder?->customer?->id,
            'customer_code' => $do->salesOrder?->customer?->code,
            'customer_location_name' => $do->salesOrder?->customer?->location_name,
            'customer_email' => $do->salesOrder?->customer?->contact_email,
            'customer_phone' => $do->salesOrder?->customer?->phone_number,
            'customer_address' => $do->salesOrder?->customer?->address,
            'trace' => $this->traceService->forDeliveryOrder($do, $actor, $tenant),
        ]);
    }

    /** @return array<string, mixed> */
    public function formatDeliveryOrder(DeliveryOrder $do): array
    {
        return [
            'id' => $do->id,
            'branch_id' => $do->branch_id,
            'branch_name' => $do->branch?->name,
            'sales_order_id' => $do->sales_order_id,
            'so_number' => $do->salesOrder?->so_number,
            'customer_name' => $do->salesOrder?->customer?->name,
            'customer_pic_name' => $do->salesOrder?->customer?->pic_name,
            'customer_avatar_data_url' => $do->salesOrder?->customer?->avatar_data_url,
            'do_number' => $do->do_number,
            'status' => $do->status,
            'courier_name' => $do->courier_name,
            'tracking_number' => $do->tracking_number,
            'notes' => $do->notes,
            'dispatched_by_name' => $do->dispatcher?->full_name,
            'dispatched_by_avatar_data_url' => $do->dispatcher?->avatar_data_url,
            'dispatched_at' => $do->dispatched_at?->toIso8601String(),
            'created_at' => $do->created_at?->toIso8601String(),
            'lines' => $do->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'sales_order_line_id' => $l->sales_order_line_id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'uom_name' => $l->uom_name,
                'batch_id' => $l->batch_id,
                'batch_number' => $l->batch?->batch_number,
                'expiry_date' => $l->batch?->expiry_date?->toDateString(),
                'bin_id' => $l->bin_id,
                'bin_code' => $l->bin?->bin_code,
                'batch_allocations' => $l->batch_allocations_json ?? [],
                'requested_qty' => (float) $l->requested_qty,
                'dispatched_qty' => (float) $l->dispatched_qty,
                'backorder_qty' => (float) $l->backorder_qty,
                'invoiced_qty' => (float) ($l->invoiced_qty ?? 0),
                'remaining_to_invoice_qty' => max(0.0, round((float) $l->dispatched_qty - (float) ($l->invoiced_qty ?? 0), 4)),
                'unit_cost_snapshot' => (float) $l->unit_cost_snapshot,
            ])->values()->all(),
        ];
    }
}
