<?php

declare(strict_types=1);

namespace App\Http\Resources\Inventory;

use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\StockOpname;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\InventoryDocumentTraceService;
use Illuminate\Http\Request;

final class StockOpnameResource
{
    public function __construct(
        private readonly InventoryDocumentTraceService $documentTrace,
    ) {}

    /** @return list<string> */
    public static function listRelations(): array
    {
        return [
            'branch:id,code,name',
            'creator:id,full_name',
            'approver:id,full_name',
            'lines.product:id,sku,name,base_uom',
        ];
    }

    /** @return list<string> */
    public static function detailRelations(): array
    {
        return [
            'branch:id,code,name,business_unit_id,timezone',
            'branch.businessUnit:id,name,unit_type',
            'creator:id,full_name,avatar_data_url',
            'approver:id,full_name,avatar_data_url',
            'lines.product:id,sku,name,base_uom',
        ];
    }

    /** @return array<string, mixed> */
    public function indexPayload(Tenant $tenant, ?Branch $branch): array
    {
        $opnames = StockOpname::query()
            ->with(self::listRelations())
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return [
            'data' => $opnames->map(fn (StockOpname $o): array => $this->formatOpname($o))->values()->all(),
        ];
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $status = strtoupper(trim((string) $request->query('status', '')));
        $q = trim((string) $request->query('q', ''));

        $opnames = StockOpname::query()
            ->with(self::listRelations())
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($query) => $query->where('branch_id', $branch->id))
            ->when($status !== '' && $status !== 'ALL', static fn ($query) => $query->where('status', $status))
            ->when($q !== '', static function ($query) use ($q): void {
                $pattern = '%'.addcslashes($q, '%_\\').'%';
                $query->where(static function ($sub) use ($pattern): void {
                    $sub->where('opname_number', 'ilike', $pattern)
                        ->orWhere('notes', 'ilike', $pattern)
                        ->orWhereHas('branch', static fn ($b) => $b->where('name', 'ilike', $pattern)->orWhere('code', 'ilike', $pattern))
                        ->orWhereHas('creator', static fn ($u) => $u->where('full_name', 'ilike', $pattern))
                        ->orWhereHas('lines.product', static fn ($p) => $p->where('sku', 'ilike', $pattern)->orWhere('name', 'ilike', $pattern));
                });
            })
            ->orderByDesc('created_at')
            ->limit(5000)
            ->get();

        return $opnames->map(fn (StockOpname $o): array => $this->formatOpname($o))->values()->all();
    }

    /** @return array<string, mixed> */
    public function detailPayload(StockOpname $opname, ?User $actor = null): array
    {
        return [
            'data' => $this->formatOpname($opname, true, $actor),
        ];
    }

    /** @return array<string, mixed> */
    public function formatOpname(StockOpname $o, bool $includeDetail = false, ?User $actor = null): array
    {
        $payload = [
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
        ];

        if ($includeDetail) {
            $payload['branch_code'] = $o->branch?->code;
            $payload['branch_unit_name'] = $o->branch?->businessUnit?->name;
            $payload['created_at'] = $o->created_at?->toIso8601String();

            $decidedApproval = in_array($o->status, ['APPROVED', 'REJECTED'], true)
                ? ApprovalItem::query()
                    ->with('decider:id,full_name')
                    ->where('tenant_id', $o->tenant_id)
                    ->where('subject_type', 'STOCK_OPNAME')
                    ->where('subject_id', $o->id)
                    ->whereNotNull('decided_at')
                    ->orderByDesc('decided_at')
                    ->first()
                : null;

            $decidedAt = $decidedApproval?->decided_at?->toIso8601String();
            $payload['approved_at'] = $o->status === 'APPROVED' ? $decidedAt : null;
            $payload['decided_at'] = $decidedAt;

            if ($payload['approved_by_name'] === null && $decidedApproval?->decider?->full_name !== null) {
                $payload['approved_by_name'] = $decidedApproval->decider->full_name;
            }

            $payload['trace'] = $this->documentTrace->forStockOpname($o, $actor);
        }

        return $payload;
    }
}
