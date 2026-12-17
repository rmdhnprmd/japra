<?php

declare(strict_types=1);

namespace App\Http\Resources\Purchasing;

use App\Actions\Purchasing\DebitNoteSupport;
use App\Models\Branch;
use App\Models\DebitNote;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Purchasing\PurchasingDebitNoteTraceBuilder;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

final class DebitNoteResource
{
    public function __construct(
        private readonly OffsetPaginator $paginator,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
        private readonly PurchasingDebitNoteTraceBuilder $traceBuilder,
    ) {}

    /** @return list<string> */
    public static function relations(): array
    {
        return DebitNoteSupport::API_RELATIONS;
    }

    /** @return array<string, mixed> */
    public function indexPayload(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [$baseQuery, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        if ($request->query->has('page') || $request->query->has('per_page')) {
            $statusCounts = $this->paginator->countByStatus($baseQuery);
            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));
            $items = collect($page->items());

            return [
                'data' => $items->map(fn (DebitNote $dn): array => $this->formatDebitNote($dn))->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
                'status_counts' => $statusCounts,
            ];
        }

        $items = $query->limit(150)->get();

        return [
            'data' => $items->map(fn (DebitNote $dn): array => $this->formatDebitNote($dn))->values()->all(),
        ];
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        return $query->limit(2000)
            ->get()
            ->map(fn (DebitNote $dn): array => $this->formatDebitNote($dn))
            ->values()
            ->all();
    }

    /** @return array<string, mixed> */
    public function detailPayload(DebitNote $dn, Tenant $tenant, ?User $actor = null): array
    {
        return [
            'data' => [
                ...$this->formatDebitNote($dn),
                'trace' => $this->traceBuilder->build($dn, $actor, $tenant),
                'audit_timeline' => $this->auditTimelineLoader->loadForSubject(
                    $tenant->id,
                    ['DEBIT_NOTE'],
                    $dn->id,
                ),
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function formatDebitNote(DebitNote $dn): array
    {
        return [
            'id' => $dn->id,
            'branch_id' => $dn->branch_id,
            'branch_code' => $dn->branch?->code,
            'branch_name' => $dn->branch?->name,
            'supplier_id' => $dn->supplier_id,
            'supplier_code' => $dn->supplier?->code,
            'supplier_name' => $dn->supplier?->name,
            'supplier_pic_name' => $dn->supplier?->pic_name,
            'supplier_avatar_data_url' => $dn->supplier?->avatar_data_url,
            'supplier_bill_id' => $dn->supplier_bill_id,
            'bill_number' => $dn->supplierBill?->bill_number,
            'goods_received_note_id' => $dn->goods_received_note_id,
            'grn_number' => $dn->goodsReceivedNote?->grn_number,
            'dn_number' => $dn->dn_number,
            'return_type' => $dn->return_type,
            'reason' => $dn->reason,
            'notes' => $dn->notes,
            'status' => $dn->status,
            'subtotal' => (float) $dn->subtotal,
            'tax_amount' => (float) $dn->tax_amount,
            'total_amount' => (float) $dn->total_amount,
            'ap_debited_amount' => (float) $dn->ap_debited_amount,
            'supplier_credit_amount' => (float) $dn->supplier_credit_amount,
            'supplier_credit_remaining' => (float) $dn->supplier_credit_remaining,
            'inventory_value_removed' => (float) $dn->inventory_value_removed,
            'created_by' => $dn->created_by,
            'created_by_name' => $dn->creator?->full_name,
            'created_by_avatar_data_url' => $dn->creator?->avatar_data_url,
            'approved_by_name' => $dn->approver?->full_name,
            'approved_at' => $dn->approved_at?->toIso8601String(),
            'return_dispatched_by_name' => $dn->returnDispatcher?->full_name,
            'return_dispatched_at' => $dn->return_dispatched_at?->toIso8601String(),
            'posted_by_name' => $dn->poster?->full_name,
            'posted_at' => $dn->posted_at?->toIso8601String(),
            'cancelled_by_name' => $dn->canceller?->full_name,
            'cancelled_at' => $dn->cancelled_at?->toIso8601String(),
            'cancellation_reason' => $dn->cancellation_reason,
            'created_at' => $dn->created_at?->toIso8601String(),
            'lines' => $dn->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'supplier_bill_line_id' => $l->supplier_bill_line_id,
                'description' => $l->description,
                'uom' => $l->uom,
                'conversion_to_base' => (float) $l->conversion_to_base,
                'qty' => (float) $l->qty,
                'unit_price' => (float) $l->unit_price,
                'tax_rate' => (float) $l->tax_rate,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
        ];
    }

    /** @return array{0: Builder<DebitNote>, 1: Builder<DebitNote>} */
    private function buildFilteredQueries(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $statusFilter = $request->query('status') ? strtoupper(trim((string) $request->query('status'))) : null;
        if ($statusFilter === '' || $statusFilter === 'ALL') {
            $statusFilter = null;
        }
        $returnType = $request->query('return_type') ? strtoupper(trim((string) $request->query('return_type'))) : null;
        $search = trim((string) $request->query('q', ''));
        $sortKey = strtolower(trim((string) $request->query('sort', '')));
        $sortDir = strtolower(trim((string) $request->query('dir', 'desc'))) === 'asc' ? 'asc' : 'desc';

        $baseQuery = DebitNote::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($returnType !== null && $returnType !== '' && $returnType !== 'ALL', static fn ($q) => $q->where('return_type', $returnType))
            ->when($search !== '', static function ($query) use ($search): void {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $query->where(static function ($sub) use ($like): void {
                    $sub->where('dn_number', 'ilike', $like)
                        ->orWhere('reason', 'ilike', $like)
                        ->orWhere('notes', 'ilike', $like)
                        ->orWhereHas('supplierBill', static fn ($bq) => $bq->where('bill_number', 'ilike', $like))
                        ->orWhereHas('goodsReceivedNote', static fn ($gq) => $gq->where('grn_number', 'ilike', $like))
                        ->orWhereHas('supplier', static fn ($sq) => $sq->where('code', 'ilike', $like)->orWhere('name', 'ilike', $like))
                        ->orWhereHas('creator', static fn ($uq) => $uq->where('full_name', 'ilike', $like));
                });
            });

        $query = (clone $baseQuery)
            ->with(self::relations())
            ->when($statusFilter !== null, static fn ($q) => $q->where('status', $statusFilter));

        match ($sortKey) {
            'number' => $query->orderBy('dn_number', $sortDir),
            'supplier' => $query->orderBy(
                Supplier::withTrashed()->select('name')->whereColumn('suppliers.id', 'debit_notes.supplier_id')->limit(1),
                $sortDir,
            ),
            'creator' => $query->orderBy(
                User::select('full_name')->whereColumn('users.id', 'debit_notes.created_by')->limit(1),
                $sortDir,
            ),
            'total' => $query->orderBy('total_amount', $sortDir),
            'status' => $query->orderBy('status', $sortDir),
            default => $query->orderByDesc('created_at'),
        };

        if ($sortKey !== '') {
            $query->orderByDesc('created_at');
        }

        return [$baseQuery, $query];
    }
}
