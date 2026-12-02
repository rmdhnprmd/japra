<?php

declare(strict_types=1);

namespace App\Actions\Manufacturing;

use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Manufacturing Work Order lifecycle: list, detail, create, release, cancel.
 */
final class ManageWorkOrderAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function overview(Tenant $tenant, ?string $branchId = null, ?string $status = null): array
    {
        $query = DB::table('manufacturing_work_orders as wo')
            ->join('manufacturing_boms as b', 'b.id', '=', 'wo.bom_id')
            ->join('products as fp', 'fp.id', '=', 'wo.finished_product_id')
            ->leftJoin('branches as br', 'br.id', '=', 'wo.branch_id')
            ->where('wo.tenant_id', $tenant->id)
            ->orderByDesc('wo.created_at');

        if ($branchId !== null && $branchId !== '') {
            $query->where('wo.branch_id', $branchId);
        }
        if ($status !== null && $status !== '') {
            $query->where('wo.status', strtoupper($status));
        }

        $rows = $query->limit(100)->get([
            'wo.id',
            'wo.branch_id',
            'br.name as branch_name',
            'wo.wo_number',
            'wo.bom_id',
            'b.bom_code',
            'b.name as bom_name',
            'wo.finished_product_id',
            'fp.sku as finished_product_sku',
            'fp.name as finished_product_name',
            'wo.planned_qty',
            'wo.completed_qty',
            'wo.scrap_qty',
            'wo.status',
            'wo.scheduled_date',
            'wo.started_at',
            'wo.completed_at',
            'wo.total_material_cost',
            'wo.total_overhead_cost',
            'wo.total_labor_cost',
            'wo.total_scrap_cost',
            'wo.total_fg_cost',
            'wo.notes',
            'wo.created_at',
        ]);

        $statusCounts = DB::table('manufacturing_work_orders')
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->selectRaw('status, COUNT(*)::int AS total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $bomCount = (int) DB::table('manufacturing_boms')
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->count();

        return [
            'summary' => [
                'active_boms' => $bomCount,
                'draft_orders' => (int) ($statusCounts['DRAFT'] ?? 0),
                'released_orders' => (int) ($statusCounts['RELEASED'] ?? 0),
                'in_progress_orders' => (int) ($statusCounts['IN_PROGRESS'] ?? 0),
                'completed_orders' => (int) ($statusCounts['COMPLETED'] ?? 0),
            ],
            'work_orders' => $rows->map(static fn ($r): array => [
                'id' => (string) $r->id,
                'branch_id' => (string) $r->branch_id,
                'branch_name' => $r->branch_name,
                'wo_number' => (string) $r->wo_number,
                'bom_id' => (string) $r->bom_id,
                'bom_code' => (string) $r->bom_code,
                'bom_name' => (string) $r->bom_name,
                'finished_product_id' => (string) $r->finished_product_id,
                'finished_product_sku' => (string) $r->finished_product_sku,
                'finished_product_name' => (string) $r->finished_product_name,
                'planned_qty' => (float) $r->planned_qty,
                'completed_qty' => (float) $r->completed_qty,
                'scrap_qty' => (float) $r->scrap_qty,
                'status' => (string) $r->status,
                'scheduled_date' => (string) $r->scheduled_date,
                'started_at' => $r->started_at ? (string) $r->started_at : null,
                'completed_at' => $r->completed_at ? (string) $r->completed_at : null,
                'total_material_cost' => (float) $r->total_material_cost,
                'total_overhead_cost' => (float) $r->total_overhead_cost,
                'total_labor_cost' => (float) $r->total_labor_cost,
                'total_scrap_cost' => (float) $r->total_scrap_cost,
                'total_fg_cost' => (float) $r->total_fg_cost,
                'notes' => $r->notes,
                'created_at' => (string) $r->created_at,
            ])->values()->all(),
        ];
    }

    /**
     * @return ?array<string, mixed>
     */
    public function show(Tenant $tenant, string $woId): ?array
    {
        $wo = DB::table('manufacturing_work_orders as wo')
            ->join('manufacturing_boms as b', 'b.id', '=', 'wo.bom_id')
            ->join('products as fp', 'fp.id', '=', 'wo.finished_product_id')
            ->leftJoin('branches as br', 'br.id', '=', 'wo.branch_id')
            ->where('wo.tenant_id', $tenant->id)
            ->where('wo.id', $woId)
            ->first([
                'wo.*',
                'b.bom_code',
                'b.name as bom_name',
                'b.output_qty as bom_output_qty',
                'b.standard_overhead_cost',
                'b.standard_labor_cost',
                'fp.sku as finished_product_sku',
                'fp.name as finished_product_name',
                'br.name as branch_name',
            ]);

        if ($wo === null) {
            return null;
        }

        $ratio = (float) $wo->planned_qty / max((float) $wo->bom_output_qty, 0.0001);

        $bomItems = DB::table('manufacturing_bom_items as i')
            ->join('products as cp', 'cp.id', '=', 'i.component_product_id')
            ->where('i.tenant_id', $tenant->id)
            ->where('i.bom_id', $wo->bom_id)
            ->get([
                'i.component_product_id',
                'cp.sku as component_sku',
                'cp.name as component_name',
                'i.qty_required',
                'i.scrap_pct',
            ]);

        $consumptions = DB::table('manufacturing_wo_consumptions as c')
            ->join('products as cp', 'cp.id', '=', 'c.component_product_id')
            ->where('c.tenant_id', $tenant->id)
            ->where('c.work_order_id', $wo->id)
            ->orderByDesc('c.consumed_at')
            ->get([
                'c.id',
                'c.component_product_id',
                'cp.sku as component_sku',
                'cp.name as component_name',
                'c.qty_consumed',
                'c.unit_cost',
                'c.total_cost',
                'c.stock_movement_id',
                'c.journal_entry_id',
                'c.consumed_at',
            ]);

        $consumedByProduct = $consumptions->groupBy('component_product_id')
            ->map(static fn ($rows): float => (float) $rows->sum('qty_consumed'));

        $outputs = DB::table('manufacturing_wo_outputs as o')
            ->where('o.tenant_id', $tenant->id)
            ->where('o.work_order_id', $wo->id)
            ->orderByDesc('o.received_at')
            ->get([
                'o.id',
                'o.good_qty',
                'o.scrap_qty',
                'o.unit_cost',
                'o.fg_total_cost',
                'o.scrap_cost',
                'o.overhead_cost',
                'o.labor_cost',
                'o.stock_movement_id',
                'o.journal_entry_id',
                'o.received_at',
            ]);

        return [
            'id' => (string) $wo->id,
            'branch_id' => (string) $wo->branch_id,
            'branch_name' => $wo->branch_name,
            'wo_number' => (string) $wo->wo_number,
            'bom_id' => (string) $wo->bom_id,
            'bom_code' => (string) $wo->bom_code,
            'bom_name' => (string) $wo->bom_name,
            'finished_product_id' => (string) $wo->finished_product_id,
            'finished_product_sku' => (string) $wo->finished_product_sku,
            'finished_product_name' => (string) $wo->finished_product_name,
            'planned_qty' => (float) $wo->planned_qty,
            'completed_qty' => (float) $wo->completed_qty,
            'scrap_qty' => (float) $wo->scrap_qty,
            'status' => (string) $wo->status,
            'scheduled_date' => (string) $wo->scheduled_date,
            'total_material_cost' => (float) $wo->total_material_cost,
            'total_overhead_cost' => (float) $wo->total_overhead_cost,
            'total_labor_cost' => (float) $wo->total_labor_cost,
            'total_scrap_cost' => (float) $wo->total_scrap_cost,
            'total_fg_cost' => (float) $wo->total_fg_cost,
            'notes' => $wo->notes,
            'required_materials' => $bomItems->map(static function ($item) use ($ratio, $consumedByProduct): array {
                $expected = round((float) $item->qty_required * $ratio * (1 + ((float) $item->scrap_pct / 100)), 4);
                $consumed = round((float) ($consumedByProduct->get($item->component_product_id) ?? 0.0), 4);

                return [
                    'component_product_id' => (string) $item->component_product_id,
                    'component_sku' => (string) $item->component_sku,
                    'component_name' => (string) $item->component_name,
                    'expected_qty' => $expected,
                    'consumed_qty' => $consumed,
                    'remaining_qty' => max(0.0, round($expected - $consumed, 4)),
                ];
            })->values()->all(),
            'consumptions' => $consumptions->map(static fn ($c): array => [
                'id' => (string) $c->id,
                'component_product_id' => (string) $c->component_product_id,
                'component_sku' => (string) $c->component_sku,
                'component_name' => (string) $c->component_name,
                'qty_consumed' => (float) $c->qty_consumed,
                'unit_cost' => (float) $c->unit_cost,
                'total_cost' => (float) $c->total_cost,
                'stock_movement_id' => $c->stock_movement_id ? (string) $c->stock_movement_id : null,
                'journal_entry_id' => $c->journal_entry_id ? (string) $c->journal_entry_id : null,
                'consumed_at' => (string) $c->consumed_at,
            ])->values()->all(),
            'outputs' => $outputs->map(static fn ($o): array => [
                'id' => (string) $o->id,
                'good_qty' => (float) $o->good_qty,
                'scrap_qty' => (float) $o->scrap_qty,
                'unit_cost' => (float) $o->unit_cost,
                'fg_total_cost' => (float) $o->fg_total_cost,
                'scrap_cost' => (float) $o->scrap_cost,
                'overhead_cost' => (float) $o->overhead_cost,
                'labor_cost' => (float) $o->labor_cost,
                'stock_movement_id' => $o->stock_movement_id ? (string) $o->stock_movement_id : null,
                'journal_entry_id' => $o->journal_entry_id ? (string) $o->journal_entry_id : null,
                'received_at' => (string) $o->received_at,
            ])->values()->all(),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function create(Tenant $tenant, User $actor, array $data): array
    {
        $bom = DB::table('manufacturing_boms')
            ->where('tenant_id', $tenant->id)
            ->where('id', $data['bom_id'])
            ->first();

        if ($bom === null || $bom->status !== 'ACTIVE') {
            return [
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'error' => 'BOM_NOT_ACTIVE',
                    'message' => 'Work Orders can only be created from an ACTIVE Bill of Materials.',
                ],
            ];
        }

        $woId = Uuid::v7()->toRfc4122();
        $woNumber = $this->numberGenerator->next($tenant->id, 'manufacturing_work_orders', 'wo_number', 'WO');
        $branchId = (string) ($data['branch_id'] ?? $bom->branch_id);

        DB::table('manufacturing_work_orders')->insert([
            'id' => $woId,
            'tenant_id' => $tenant->id,
            'branch_id' => $branchId,
            'wo_number' => $woNumber,
            'bom_id' => $bom->id,
            'finished_product_id' => $bom->finished_product_id,
            'planned_qty' => number_format((float) $data['planned_qty'], 4, '.', ''),
            'status' => 'DRAFT',
            'scheduled_date' => $data['scheduled_date'] ?? now()->toDateString(),
            'notes' => $data['notes'] ?? null,
            'created_by' => $actor->id,
            'is_sample_data' => false,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branchId,
            actorId: $actor->id,
            eventType: 'MFG_WO_CREATED',
            targetType: 'MANUFACTURING_WORK_ORDER',
            targetId: $woId,
            auditMetadata: ['wo_number' => $woNumber, 'bom_id' => $bom->id, 'planned_qty' => (float) $data['planned_qty']],
        );

        return [
            'http_status' => Response::HTTP_CREATED,
            'body' => ['work_order' => $this->show($tenant, $woId)],
        ];
    }

    /**
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function transition(Tenant $tenant, User $actor, string $woId, string $targetStatus): array
    {
        $wo = DB::table('manufacturing_work_orders')
            ->where('tenant_id', $tenant->id)
            ->where('id', $woId)
            ->first();

        if ($wo === null) {
            return ['http_status' => Response::HTTP_NOT_FOUND, 'body' => ['error' => 'WORK_ORDER_NOT_FOUND']];
        }

        if ($targetStatus === 'RELEASED' && $wo->status !== 'DRAFT') {
            return [
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => ['error' => 'INVALID_WO_TRANSITION', 'message' => 'Only DRAFT work orders can be released.'],
            ];
        }

        if ($targetStatus === 'CANCELLED' && ! in_array($wo->status, ['DRAFT', 'RELEASED'], true)) {
            return [
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => ['error' => 'INVALID_WO_TRANSITION', 'message' => 'Only DRAFT or RELEASED work orders can be cancelled.'],
            ];
        }

        $updates = ['status' => $targetStatus, 'updated_at' => now()];
        if ($targetStatus === 'RELEASED') {
            $updates['released_by'] = $actor->id;
        }

        DB::table('manufacturing_work_orders')
            ->where('tenant_id', $tenant->id)
            ->where('id', $woId)
            ->update($updates);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: (string) $wo->branch_id,
            actorId: $actor->id,
            eventType: $targetStatus === 'RELEASED' ? 'MFG_WO_RELEASED' : 'MFG_WO_CANCELLED',
            targetType: 'MANUFACTURING_WORK_ORDER',
            targetId: $woId,
            auditMetadata: ['wo_number' => $wo->wo_number, 'status' => $targetStatus],
        );

        return ['http_status' => Response::HTTP_OK, 'body' => ['work_order' => $this->show($tenant, $woId)]];
    }
}
