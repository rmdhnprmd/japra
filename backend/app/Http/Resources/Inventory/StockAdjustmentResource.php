<?php

declare(strict_types=1);

namespace App\Http\Resources\Inventory;

use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\StockAdjustment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\InventoryDocumentTraceService;
use Illuminate\Http\Request;

final class StockAdjustmentResource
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
            'lines.batch:id,batch_number,expiry_date',
            'lines.bin:id,bin_code,name',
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
            'lines.batch:id,batch_number,expiry_date',
            'lines.bin:id,bin_code,name',
        ];
    }

    /** @return array<string, mixed> */
    public function indexPayload(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $status = strtoupper(trim((string) $request->query('status', '')));
        $reasonCode = strtoupper(trim((string) $request->query('reason_code', '')));
        $q = trim((string) $request->query('q', ''));
        $perPage = min(100, max(5, (int) $request->query('per_page', 25)));

        $paginator = StockAdjustment::query()
            ->with(self::listRelations())
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($query) => $query->where('branch_id', $branch->id))
            ->when($status !== '' && $status !== 'ALL', static fn ($query) => $query->where('status', $status))
            ->when($reasonCode !== '' && $reasonCode !== 'ALL', static fn ($query) => $query->where('reason_code', $reasonCode))
            ->when($q !== '', static function ($query) use ($q): void {
                $pattern = '%'.addcslashes($q, '%_\\').'%';
                $query->where(static function ($sub) use ($pattern): void {
                    $sub->where('adjustment_number', 'ilike', $pattern)
                        ->orWhere('notes', 'ilike', $pattern)
                        ->orWhereHas('branch', static fn ($b) => $b->where('name', 'ilike', $pattern)->orWhere('code', 'ilike', $pattern))
                        ->orWhereHas('creator', static fn ($u) => $u->where('full_name', 'ilike', $pattern))
                        ->orWhereHas('lines.product', static fn ($p) => $p->where('sku', 'ilike', $pattern)->orWhere('name', 'ilike', $pattern));
                });
            })
            ->orderByDesc('created_at')
            ->paginate($perPage);

        return [
            'data' => collect($paginator->items())
                ->map(fn (StockAdjustment $a): array => $this->formatAdjustment($a))
                ->values()
                ->all(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
                'has_more' => $paginator->hasMorePages(),
            ],
        ];
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $status = strtoupper(trim((string) $request->query('status', '')));
        $reasonCode = strtoupper(trim((string) $request->query('reason_code', '')));
        $q = trim((string) $request->query('q', ''));

        $items = StockAdjustment::query()
            ->with(self::listRelations())
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($query) => $query->where('branch_id', $branch->id))
            ->when($status !== '' && $status !== 'ALL', static fn ($query) => $query->where('status', $status))
            ->when($reasonCode !== '' && $reasonCode !== 'ALL', static fn ($query) => $query->where('reason_code', $reasonCode))
            ->when($q !== '', static function ($query) use ($q): void {
                $pattern = '%'.addcslashes($q, '%_\\').'%';
                $query->where(static function ($sub) use ($pattern): void {
                    $sub->where('adjustment_number', 'ilike', $pattern)
                        ->orWhere('notes', 'ilike', $pattern)
                        ->orWhereHas('lines.product', static fn ($p) => $p->where('sku', 'ilike', $pattern)->orWhere('name', 'ilike', $pattern));
                });
            })
            ->orderByDesc('created_at')
            ->limit(5000)
            ->get();

        return $items->map(fn (StockAdjustment $a): array => $this->formatAdjustment($a))->values()->all();
    }

    /** @return array<string, mixed> */
    public function detailPayload(StockAdjustment $adjustment, ?User $actor = null): array
    {
        return [
            'data' => $this->formatAdjustment($adjustment, true, $actor),
        ];
    }

    /** @return array<string, mixed> */
    public function formatAdjustment(StockAdjustment $a, bool $includeDetail = false, ?User $actor = null): array
    {
        $payload = [
            'id' => $a->id,
            'branch_id' => $a->branch_id,
            'branch_name' => $a->branch?->name,
            'adjustment_number' => $a->adjustment_number,
            'adjustment_date' => $a->adjustment_date?->toDateString(),
            'reason_code' => $a->reason_code,
            'status' => $a->status,
            'total_value_impact' => (float) $a->total_value_impact,
            'notes' => $a->notes,
            'submitted_at' => $a->submitted_at?->toIso8601String(),
            'approved_at' => $a->approved_at?->toIso8601String(),
            'cancelled_at' => $a->cancelled_at?->toIso8601String(),
            'created_at' => $a->created_at?->toIso8601String(),
            'created_by_name' => $a->creator?->full_name,
            'approved_by_name' => $a->approver?->full_name,
            'lines' => $a->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'base_uom' => $l->product?->base_uom,
                'batch_id' => $l->batch_id,
                'batch_number' => $l->batch_number ?? $l->batch?->batch_number,
                'expiry_date' => $l->expiry_date ?? $l->batch?->expiry_date?->toDateString(),
                'bin_id' => $l->bin_id,
                'bin_code' => $l->bin?->bin_code,
                'qty_delta' => (float) $l->qty_delta,
                'unit_cost' => (float) $l->unit_cost,
                'value_impact' => (float) $l->value_impact,
                'notes' => $l->notes,
            ])->values()->all(),
        ];

        if ($includeDetail) {
            $payload['branch_code'] = $a->branch?->code;
            $payload['branch_unit_name'] = $a->branch?->businessUnit?->name;

            $approval = ApprovalItem::query()
                ->with('decider:id,full_name')
                ->where('tenant_id', $a->tenant_id)
                ->where('subject_type', 'STOCK_ADJUSTMENT')
                ->where('subject_id', $a->id)
                ->orderByDesc('created_at')
                ->first();

            $payload['approval_item_id'] = $approval?->id;
            $payload['approval_status'] = $approval?->status;
            $payload['decision_notes'] = $approval?->decision_notes;

            if ($payload['approved_by_name'] === null && $approval?->decider?->full_name !== null) {
                $payload['approved_by_name'] = $approval->decider->full_name;
            }

            $payload['trace'] = $this->documentTrace->forStockAdjustment($a, $actor);
        }

        return $payload;
    }
}
