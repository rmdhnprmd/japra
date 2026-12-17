<?php

declare(strict_types=1);

namespace App\Http\Resources\Purchasing;

use App\Models\Branch;
use App\Models\GoodsReceivedNoteLine;
use App\Models\PurchaseOrder;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Purchasing\PurchasingDocumentTraceService;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use App\Services\Workspace\BrandIdentityResolver;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

final class PurchaseOrderResource
{
    public function __construct(
        private readonly BrandIdentityResolver $brandResolver,
        private readonly OffsetPaginator $paginator,
        private readonly PurchasingDocumentTraceService $traceService,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
    ) {}

    /** @return list<string> */
    public static function relations(): array
    {
        return [
            'branch:id,business_unit_id,code,name,address,phone_number',
            'branch.businessUnit:id,name,brand_name,logo_data_url',
            'supplier:id,code,name,pic_name,avatar_data_url,contact_email,phone_number,tax_id_npwp,payment_terms_days',
            'purchaseRequisition:id,pr_number',
            'purchaseRfq:id,rfq_number',
            'creator:id,full_name,phone_number,avatar_data_url,signature_data_url',
            'creator.roles:id,code,name,base_built_in_code',
            'approver:id,full_name,signature_data_url',
            'approver.roles:id,code,name,base_built_in_code',
            'lines.product:id,sku,name,base_uom',
        ];
    }

    /** @return array<string, mixed> */
    public function indexPayload(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [$branchScopeQuery, $baseQuery, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        if ($request->query->has('page') || $request->query->has('per_page')) {
            $statusCounts = $this->paginator->countByStatus($baseQuery);

            $openCond = "status IN ('PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED')";
            $awaitingCond = "status IN ('APPROVED', 'PARTIALLY_RECEIVED')";
            $summaryRow = (clone $branchScopeQuery)
                ->toBase()
                ->selectRaw('COUNT(*) as total_count')
                ->selectRaw("SUM(CASE WHEN {$openCond} THEN 1 ELSE 0 END) as open_count")
                ->selectRaw("COALESCE(SUM(CASE WHEN {$openCond} THEN total_amount ELSE 0 END), 0) as open_commitment")
                ->selectRaw("SUM(CASE WHEN status = 'PENDING_APPROVAL' THEN 1 ELSE 0 END) as pending_approval_count")
                ->selectRaw("COALESCE(SUM(CASE WHEN status = 'PENDING_APPROVAL' THEN total_amount ELSE 0 END), 0) as pending_approval_amount")
                ->selectRaw("SUM(CASE WHEN {$awaitingCond} THEN 1 ELSE 0 END) as awaiting_receipt_count")
                ->selectRaw("COALESCE(SUM(CASE WHEN {$awaitingCond} THEN total_amount ELSE 0 END), 0) as awaiting_receipt_amount")
                ->selectRaw("SUM(CASE WHEN status = 'PARTIALLY_RECEIVED' THEN 1 ELSE 0 END) as partially_received_count")
                ->selectRaw("SUM(CASE WHEN status = 'DRAFT' THEN 1 ELSE 0 END) as draft_count")
                ->selectRaw("COALESCE(SUM(CASE WHEN status = 'DRAFT' THEN total_amount ELSE 0 END), 0) as draft_amount")
                ->first();

            $summary = [
                'total_count' => (int) ($summaryRow->total_count ?? 0),
                'open_count' => (int) ($summaryRow->open_count ?? 0),
                'open_commitment' => round((float) ($summaryRow->open_commitment ?? 0), 2),
                'pending_approval_count' => (int) ($summaryRow->pending_approval_count ?? 0),
                'pending_approval_amount' => round((float) ($summaryRow->pending_approval_amount ?? 0), 2),
                'awaiting_receipt_count' => (int) ($summaryRow->awaiting_receipt_count ?? 0),
                'awaiting_receipt_amount' => round((float) ($summaryRow->awaiting_receipt_amount ?? 0), 2),
                'partially_received_count' => (int) ($summaryRow->partially_received_count ?? 0),
                'draft_count' => (int) ($summaryRow->draft_count ?? 0),
                'draft_amount' => round((float) ($summaryRow->draft_amount ?? 0), 2),
            ];

            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));
            $orders = collect($page->items());
            $damagedByLine = $this->loadDamagedByLine($tenant->id, $orders->flatMap(static fn (PurchaseOrder $po) => $po->lines->pluck('id'))->all());

            return [
                'data' => $orders->map(fn (PurchaseOrder $po): array => $this->formatOrder($po, $tenant, $damagedByLine))->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
                'status_counts' => $statusCounts,
                'summary' => $summary,
            ];
        }

        $orders = $query->limit(150)->get();
        $damagedByLine = $this->loadDamagedByLine($tenant->id, $orders->flatMap(static fn (PurchaseOrder $po) => $po->lines->pluck('id'))->all());

        return [
            'data' => $orders->map(fn (PurchaseOrder $po): array => $this->formatOrder($po, $tenant, $damagedByLine))->values()->all(),
        ];
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [, , $query] = $this->buildFilteredQueries($request, $tenant, $branch);
        $orders = $query->limit(2000)->get();
        $damagedByLine = $this->loadDamagedByLine($tenant->id, $orders->flatMap(static fn (PurchaseOrder $po) => $po->lines->pluck('id'))->all());

        return $orders->map(fn (PurchaseOrder $po): array => $this->formatOrder($po, $tenant, $damagedByLine))->values()->all();
    }

    /**
     * @return array{
     *   0: Builder<PurchaseOrder>,
     *   1: Builder<PurchaseOrder>,
     *   2: Builder<PurchaseOrder>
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
        $receivableOnly = filter_var($request->query('receivable_only', false), FILTER_VALIDATE_BOOLEAN);

        $branchScopeQuery = PurchaseOrder::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id));

        $baseQuery = (clone $branchScopeQuery)
            ->when($receivableOnly, static fn ($q) => $q->whereIn('status', ['APPROVED', 'PARTIALLY_RECEIVED']))
            ->when($search !== '', static function ($query) use ($search): void {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $query->where(static function ($sub) use ($like): void {
                    $sub->where('po_number', 'ilike', $like)
                        ->orWhere('notes', 'ilike', $like)
                        ->orWhereHas('supplier', static function ($sq) use ($like): void {
                            $sq->where('code', 'ilike', $like)
                                ->orWhere('name', 'ilike', $like)
                                ->orWhere('pic_name', 'ilike', $like);
                        })
                        ->orWhereHas('creator', static fn ($uq) => $uq->where('full_name', 'ilike', $like))
                        ->orWhereHas('branch', static fn ($bq) => $bq->where('name', 'ilike', $like)->orWhere('code', 'ilike', $like))
                        ->orWhereHas('lines.product', static fn ($pq) => $pq->where('sku', 'ilike', $like)->orWhere('name', 'ilike', $like));
                });
            });

        $query = (clone $baseQuery)
            ->with(self::relations())
            ->when($statusFilter !== null, static fn ($q) => $q->where('status', $statusFilter));

        match ($sortKey) {
            'number' => $query->orderBy('po_number', $sortDir),
            'supplier' => $query->orderBy(
                Supplier::withTrashed()->select('name')->whereColumn('suppliers.id', 'purchase_orders.supplier_id')->limit(1),
                $sortDir,
            ),
            'creator' => $query->orderBy(
                User::select('full_name')->whereColumn('users.id', 'purchase_orders.created_by')->limit(1),
                $sortDir,
            ),
            'total' => $query->orderBy('total_amount', $sortDir),
            'status' => $query->orderBy('status', $sortDir),
            default => $query->orderByDesc('created_at'),
        };

        if ($sortKey !== '') {
            $query->orderByDesc('created_at');
        }

        return [$branchScopeQuery, $baseQuery, $query];
    }

    /** @return array<string, mixed> */
    public function detailPayload(PurchaseOrder $po, Tenant $tenant, User $actor): array
    {
        $damagedByLine = $this->loadDamagedByLine($tenant->id, $po->lines->pluck('id')->all());

        return [
            'data' => [
                ...$this->formatOrder($po, $tenant, $damagedByLine),
                'trace' => $this->traceService->forPurchaseOrder($po, $actor),
                'audit_timeline' => $this->auditTimelineLoader->loadForSubject(
                    $tenant->id,
                    ['PO', 'PURCHASE_ORDER'],
                    $po->id,
                ),
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function formatMutationOrder(PurchaseOrder $po, Tenant $tenant): array
    {
        $po->load(self::relations());
        $damagedByLine = $this->loadDamagedByLine($tenant->id, $po->lines->pluck('id')->all());

        return $this->formatOrder($po, $tenant, $damagedByLine);
    }

    /**
     * @param  array<string, float|int|string>  $damagedByLine
     * @return array<string, mixed>
     */
    public function formatOrder(PurchaseOrder $po, Tenant $tenant, array $damagedByLine): array
    {
        $brandPayload = $this->brandResolver->resolveApiPayload($tenant, $po->branch);

        return [
            'id' => $po->id,
            'branch_id' => $po->branch_id,
            ...$brandPayload,
            'supplier_id' => $po->supplier_id,
            'supplier_code' => $po->supplier?->code,
            'supplier_name' => $po->supplier?->name,
            'supplier_pic_name' => $po->supplier?->pic_name,
            'supplier_avatar_data_url' => $po->supplier?->avatar_data_url,
            'supplier_email' => $po->supplier?->contact_email,
            'supplier_phone' => $po->supplier?->phone_number,
            'supplier_npwp' => $po->supplier?->tax_id_npwp,
            'supplier_payment_terms_days' => $po->supplier?->payment_terms_days,
            'purchase_requisition_id' => $po->purchase_requisition_id,
            'pr_number' => $po->purchaseRequisition?->pr_number,
            'purchase_rfq_id' => $po->purchase_rfq_id,
            'rfq_number' => $po->purchaseRfq?->rfq_number,
            'project_id' => $po->project_id,
            'po_number' => $po->po_number,
            'status' => $po->status,
            'total_amount' => (float) $po->total_amount,
            'currency_code' => $po->currency_code ?? 'IDR',
            'exchange_rate' => (float) ($po->exchange_rate ?? 1.0),
            'foreign_amount' => (float) ($po->foreign_amount ?? $po->total_amount),
            'base_amount' => (float) ($po->base_amount ?? $po->total_amount),
            'expected_delivery_date' => $po->expected_delivery_date?->toDateString(),
            'notes' => $po->notes,
            'created_by' => $po->created_by,
            'created_by_name' => $po->creator?->full_name,
            'created_by_phone' => $po->creator?->phone_number,
            'created_by_avatar_data_url' => $po->creator?->avatar_data_url,
            'created_by_role_label' => PermissionCatalog::primaryShortRoleLabelForUser($po->creator),
            'creator_signature' => DigitalSignaturePolicy::resolveCreatorSignature($po->creator_signature, $po->status, $po->creator),
            'creator_signed_at' => $po->creator_signed_at?->toIso8601String(),
            'approved_by_name' => $po->approver?->full_name,
            'approved_by_role_label' => PermissionCatalog::primaryShortRoleLabelForUser($po->approver),
            'approver_signature' => DigitalSignaturePolicy::resolveApproverSignature($po->approver_signature, $po->status, $po->approver),
            'approved_at' => $po->approved_at?->toIso8601String(),
            'submitted_at' => $po->submitted_at?->toIso8601String(),
            'last_emailed_at' => $po->last_emailed_at?->toIso8601String(),
            'last_emailed_to' => $po->last_emailed_to,
            'last_whatsapp_sent_at' => $po->last_whatsapp_sent_at?->toIso8601String(),
            'last_whatsapp_sent_to' => $po->last_whatsapp_sent_to,
            'created_at' => $po->created_at?->toIso8601String(),
            'lines' => $po->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'project_id' => $l->project_id,
                'line_category' => $l->line_category ?? 'INVENTORY',
                'is_asset_capex' => (bool) ($l->is_asset_capex ?? false),
                'capex_asset_coa_code' => $l->capex_asset_coa_code,
                'uom_name' => $l->uom_name,
                'conversion_to_base' => (float) $l->conversion_to_base,
                'ordered_qty' => (float) $l->ordered_qty,
                'received_qty' => (float) $l->received_qty,
                'damaged_qty' => (float) ($damagedByLine[$l->id] ?? 0.0),
                'remaining_qty' => max(0.0, round((float) $l->ordered_qty - (float) $l->received_qty, 4)),
                'unit_price' => (float) $l->unit_price,
                'tax_rate' => (float) $l->tax_rate,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
        ];
    }

    /**
     * @param  list<string>  $lineIds
     * @return array<string, float|int|string>
     */
    private function loadDamagedByLine(string $tenantId, array $lineIds): array
    {
        if ($lineIds === []) {
            return [];
        }

        return GoodsReceivedNoteLine::query()
            ->join('goods_received_notes as grn', 'grn.id', '=', 'goods_received_note_lines.goods_received_note_id')
            ->where('goods_received_note_lines.tenant_id', $tenantId)
            ->where('grn.status', 'POSTED')
            ->whereIn('goods_received_note_lines.purchase_order_line_id', $lineIds)
            ->groupBy('goods_received_note_lines.purchase_order_line_id')
            ->selectRaw('goods_received_note_lines.purchase_order_line_id, COALESCE(SUM(goods_received_note_lines.damaged_qty), 0) as damaged_total')
            ->pluck('damaged_total', 'purchase_order_line_id')
            ->all();
    }
}
