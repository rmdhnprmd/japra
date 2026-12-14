<?php

declare(strict_types=1);

namespace App\Http\Resources\Purchasing;

use App\Models\Branch;
use App\Models\PurchaseRfq;
use App\Models\Tenant;
use App\Services\Purchasing\PurchaseRfqComparisonService;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use App\Services\Workspace\BrandIdentityResolver;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

final class PurchaseRfqResource
{
    public function __construct(
        private readonly BrandIdentityResolver $brandResolver,
        private readonly OffsetPaginator $paginator,
        private readonly PurchaseRfqComparisonService $comparisonService,
    ) {}

    /** @return list<string> */
    public static function relations(): array
    {
        return [
            'branch:id,business_unit_id,code,name,address,phone_number',
            'branch.businessUnit:id,name,brand_name,logo_data_url',
            'purchaseRequisition:id,pr_number,status,priority',
            'creator:id,full_name,avatar_data_url',
            'awardedSupplier:id,code,name,pic_name',
            'awardedPurchaseOrder:id,po_number,status,total_amount',
            'awardedBy:id,full_name',
            'lines.product:id,sku,name,base_uom',
            'vendors.supplier:id,code,name,pic_name,contact_email,phone_number,payment_terms_days',
            'vendors.lineQuotes',
        ];
    }

    /** @return array<string, mixed> */
    public function indexPayload(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [$branchScopeQuery, $baseQuery, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        if ($request->query->has('page') || $request->query->has('per_page')) {
            $statusCounts = $this->paginator->countByStatus($baseQuery);
            $summaryRow = (clone $branchScopeQuery)
                ->toBase()
                ->selectRaw('COUNT(*) as total_count')
                ->selectRaw("SUM(CASE WHEN status = 'DRAFT' THEN 1 ELSE 0 END) as draft_count")
                ->selectRaw("SUM(CASE WHEN status IN ('OPEN', 'EVALUATING') THEN 1 ELSE 0 END) as active_count")
                ->selectRaw("SUM(CASE WHEN status = 'AWARDED' THEN 1 ELSE 0 END) as awarded_count")
                ->first();

            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));

            return [
                'data' => collect($page->items())->map(fn (PurchaseRfq $rfq): array => $this->formatRfq($rfq, $tenant, includeComparison: false))->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
                'status_counts' => $statusCounts,
                'summary' => [
                    'total_count' => (int) ($summaryRow->total_count ?? 0),
                    'draft_count' => (int) ($summaryRow->draft_count ?? 0),
                    'active_count' => (int) ($summaryRow->active_count ?? 0),
                    'awarded_count' => (int) ($summaryRow->awarded_count ?? 0),
                ],
            ];
        }

        return [
            'data' => $query->limit(150)->get()->map(fn (PurchaseRfq $rfq): array => $this->formatRfq($rfq, $tenant, includeComparison: false))->values()->all(),
        ];
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [, , $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        return $query->limit(2000)->get()->map(fn (PurchaseRfq $rfq): array => $this->formatRfq($rfq, $tenant, includeComparison: false))->values()->all();
    }

    /** @return array<string, mixed> */
    public function detailPayload(PurchaseRfq $rfq, Tenant $tenant): array
    {
        return ['data' => $this->formatRfq($rfq, $tenant, includeComparison: true)];
    }

    /** @return array<string, mixed> */
    public function formatMutationRfq(PurchaseRfq $rfq, Tenant $tenant): array
    {
        $rfq->load(self::relations());

        return $this->formatRfq($rfq, $tenant, includeComparison: true);
    }

    /** @return array<string, mixed> */
    public function formatRfq(PurchaseRfq $rfq, Tenant $tenant, bool $includeComparison = false): array
    {
        $brandPayload = $this->brandResolver->resolveApiPayload($tenant, $rfq->branch);
        $quotedCount = $rfq->vendors->whereIn('quote_status', ['QUOTED', 'AWARDED'])->count();

        $payload = [
            'id' => $rfq->id,
            'branch_id' => $rfq->branch_id,
            ...$brandPayload,
            'purchase_requisition_id' => $rfq->purchase_requisition_id,
            'pr_number' => $rfq->purchaseRequisition?->pr_number,
            'rfq_number' => $rfq->rfq_number,
            'title' => $rfq->title,
            'status' => $rfq->status,
            'submission_deadline' => $rfq->submission_deadline?->toDateString(),
            'awarded_supplier_id' => $rfq->awarded_supplier_id,
            'awarded_supplier_code' => $rfq->awardedSupplier?->code,
            'awarded_supplier_name' => $rfq->awardedSupplier?->name,
            'awarded_purchase_order_id' => $rfq->awarded_purchase_order_id,
            'awarded_po_number' => $rfq->awardedPurchaseOrder?->po_number,
            'awarded_by_name' => $rfq->awardedBy?->full_name,
            'awarded_at' => $rfq->awarded_at?->toIso8601String(),
            'award_reason' => $rfq->award_reason,
            'notes' => $rfq->notes,
            'created_by' => $rfq->created_by,
            'created_by_name' => $rfq->creator?->full_name,
            'created_at' => $rfq->created_at?->toIso8601String(),
            'invited_vendor_count' => $rfq->vendors->count(),
            'quoted_vendor_count' => $quotedCount,
            'can_edit' => $rfq->status === 'DRAFT',
            'can_open' => $rfq->status === 'DRAFT',
            'can_record_quote' => in_array($rfq->status, ['OPEN', 'EVALUATING'], true),
            'can_award' => in_array($rfq->status, ['OPEN', 'EVALUATING'], true) && $quotedCount > 0,
            'can_cancel' => in_array($rfq->status, ['DRAFT', 'OPEN', 'EVALUATING'], true),
            'lines' => $rfq->lines->map(static fn ($line): array => [
                'id' => $line->id,
                'product_id' => $line->product_id,
                'sku' => $line->product?->sku,
                'product_name' => $line->product?->name,
                'base_uom' => $line->product?->base_uom,
                'qty_requested' => (float) $line->qty_requested,
                'target_unit_price' => $line->target_unit_price !== null ? (float) $line->target_unit_price : null,
                'notes' => $line->notes,
            ])->values()->all(),
            'vendors' => $rfq->vendors->map(static fn ($v): array => [
                'id' => $v->id,
                'supplier_id' => $v->supplier_id,
                'supplier_code' => $v->supplier?->code,
                'supplier_name' => $v->supplier?->name,
                'supplier_pic_name' => $v->supplier?->pic_name,
                'supplier_email' => $v->supplier?->contact_email,
                'supplier_phone' => $v->supplier?->phone_number,
                'quote_status' => $v->quote_status,
                'quote_reference' => $v->quote_reference,
                'quoted_total' => $v->quoted_total !== null ? (float) $v->quoted_total : null,
                'lead_time_days' => $v->lead_time_days,
                'payment_terms_notes' => $v->payment_terms_notes,
                'valid_until' => $v->valid_until?->toDateString(),
                'quoted_at' => $v->quoted_at?->toIso8601String(),
                'notes' => $v->notes,
                'line_quotes' => $v->lineQuotes->map(static fn ($q): array => [
                    'id' => $q->id,
                    'rfq_line_id' => $q->purchase_rfq_line_id,
                    'quoted_unit_price' => (float) $q->quoted_unit_price,
                    'quoted_line_total' => (float) $q->quoted_line_total,
                    'notes' => $q->notes,
                ])->values()->all(),
            ])->values()->all(),
        ];

        if ($includeComparison) {
            $payload['comparison'] = $this->comparisonService->build($rfq);
        }

        return $payload;
    }

    /**
     * @return array{0: Builder<PurchaseRfq>, 1: Builder<PurchaseRfq>, 2: Builder<PurchaseRfq>}
     */
    private function buildFilteredQueries(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $statusFilter = $request->query('status') ? strtoupper(trim((string) $request->query('status'))) : null;
        if ($statusFilter === '' || $statusFilter === 'ALL') {
            $statusFilter = null;
        }
        $prId = $request->query('purchase_requisition_id') ? trim((string) $request->query('purchase_requisition_id')) : null;
        $search = trim((string) ($request->query('search', $request->query('q', ''))));

        $branchScopeQuery = PurchaseRfq::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id));

        $baseQuery = (clone $branchScopeQuery)
            ->when($prId !== null && $prId !== '', static fn ($q) => $q->where('purchase_requisition_id', $prId))
            ->when($search !== '', static function ($query) use ($search): void {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $query->where(static function ($sub) use ($like): void {
                    $sub->where('rfq_number', 'ilike', $like)
                        ->orWhere('title', 'ilike', $like)
                        ->orWhereHas('purchaseRequisition', static fn ($pq) => $pq->where('pr_number', 'ilike', $like))
                        ->orWhereHas('vendors.supplier', static fn ($sq) => $sq->where('name', 'ilike', $like)->orWhere('code', 'ilike', $like))
                        ->orWhereHas('lines.product', static fn ($pq) => $pq->where('sku', 'ilike', $like)->orWhere('name', 'ilike', $like));
                });
            });

        $query = (clone $baseQuery)
            ->with(self::relations())
            ->when($statusFilter !== null, static fn ($q) => $q->where('status', $statusFilter))
            ->orderByDesc('created_at');

        return [$branchScopeQuery, $baseQuery, $query];
    }
}
