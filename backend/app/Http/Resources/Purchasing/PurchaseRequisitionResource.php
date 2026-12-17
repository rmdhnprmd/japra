<?php

declare(strict_types=1);

namespace App\Http\Resources\Purchasing;

use App\Models\Branch;
use App\Models\PurchaseRequisition;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Purchasing\PurchasingRequisitionTraceBuilder;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use App\Services\Workspace\BrandIdentityResolver;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

final class PurchaseRequisitionResource
{
    public function __construct(
        private readonly BrandIdentityResolver $brandResolver,
        private readonly OffsetPaginator $paginator,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
        private readonly PurchasingRequisitionTraceBuilder $traceBuilder,
    ) {}

    /** @return list<string> */
    public static function relations(): array
    {
        return [
            'branch:id,business_unit_id,code,name,address,phone_number',
            'branch.businessUnit:id,name,brand_name,logo_data_url',
            'requester:id,full_name,phone_number,avatar_data_url,signature_data_url',
            'requester.roles:id,code,name,base_built_in_code',
            'approver:id,full_name,signature_data_url',
            'approver.roles:id,code,name,base_built_in_code',
            'lines.product:id,sku,name,base_uom',
            'lines.preferredSupplier:id,code,name',
            'rfqs:id,purchase_requisition_id,rfq_number,title,status,awarded_purchase_order_id',
            'purchaseOrders:id,purchase_requisition_id,po_number,status,total_amount,supplier_id',
            'purchaseOrders.supplier:id,code,name',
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
                ->selectRaw("SUM(CASE WHEN status = 'PENDING_APPROVAL' THEN 1 ELSE 0 END) as pending_approval_count")
                ->selectRaw("SUM(CASE WHEN status = 'APPROVED' THEN 1 ELSE 0 END) as approved_count")
                ->selectRaw("COALESCE(SUM(CASE WHEN status IN ('PENDING_APPROVAL', 'APPROVED') THEN estimated_total ELSE 0 END), 0) as open_estimated_total")
                ->first();

            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));

            return [
                'data' => collect($page->items())->map(fn (PurchaseRequisition $pr): array => $this->formatRequisition($pr, $tenant))->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
                'status_counts' => $statusCounts,
                'summary' => [
                    'total_count' => (int) ($summaryRow->total_count ?? 0),
                    'draft_count' => (int) ($summaryRow->draft_count ?? 0),
                    'pending_approval_count' => (int) ($summaryRow->pending_approval_count ?? 0),
                    'approved_count' => (int) ($summaryRow->approved_count ?? 0),
                    'open_estimated_total' => round((float) ($summaryRow->open_estimated_total ?? 0), 2),
                ],
            ];
        }

        return [
            'data' => $query->limit(150)->get()->map(fn (PurchaseRequisition $pr): array => $this->formatRequisition($pr, $tenant))->values()->all(),
        ];
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [, , $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        return $query->limit(2000)->get()->map(fn (PurchaseRequisition $pr): array => $this->formatRequisition($pr, $tenant))->values()->all();
    }

    /** @return array<string, mixed> */
    public function detailPayload(PurchaseRequisition $pr, Tenant $tenant, ?User $actor = null): array
    {
        return [
            'data' => [
                ...$this->formatRequisition($pr, $tenant),
                'trace' => $this->traceBuilder->build($pr, $actor, $tenant),
                'audit_timeline' => $this->auditTimelineLoader->loadForSubject($tenant->id, ['PURCHASE_REQUISITION'], $pr->id),
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function formatMutationRequisition(PurchaseRequisition $pr, Tenant $tenant): array
    {
        $pr->load(self::relations());

        return $this->formatRequisition($pr, $tenant);
    }

    /** @return array<string, mixed> */
    public function formatRequisition(PurchaseRequisition $pr, Tenant $tenant): array
    {
        $brandPayload = $this->brandResolver->resolveApiPayload($tenant, $pr->branch);

        return [
            'id' => $pr->id,
            'branch_id' => $pr->branch_id,
            ...$brandPayload,
            'pr_number' => $pr->pr_number,
            'status' => $pr->status,
            'priority' => $pr->priority,
            'needed_by_date' => $pr->needed_by_date?->toDateString(),
            'estimated_total' => (float) $pr->estimated_total,
            'department_or_cost_center' => $pr->department_or_cost_center,
            'justification' => $pr->justification,
            'notes' => $pr->notes,
            'requested_by' => $pr->requested_by,
            'requested_by_name' => $pr->requester?->full_name,
            'requested_by_avatar_data_url' => $pr->requester?->avatar_data_url,
            'requested_by_role_label' => PermissionCatalog::primaryShortRoleLabelForUser($pr->requester),
            'requester_signature' => DigitalSignaturePolicy::resolveCreatorSignature($pr->requester_signature, $pr->status, $pr->requester),
            'requester_signed_at' => $pr->requester_signed_at?->toIso8601String(),
            'approved_by_name' => $pr->approver?->full_name,
            'approved_by_role_label' => PermissionCatalog::primaryShortRoleLabelForUser($pr->approver),
            'approver_signature' => DigitalSignaturePolicy::resolveApproverSignature($pr->approver_signature, $pr->status, $pr->approver),
            'approved_at' => $pr->approved_at?->toIso8601String(),
            'submitted_at' => $pr->submitted_at?->toIso8601String(),
            'converted_at' => $pr->converted_at?->toIso8601String(),
            'created_at' => $pr->created_at?->toIso8601String(),
            'can_edit' => $pr->status === 'DRAFT',
            'can_submit' => $pr->status === 'DRAFT',
            'can_cancel' => $pr->status === 'DRAFT',
            'can_convert_to_po' => $pr->status === 'APPROVED',
            'lines' => $pr->lines->map(static fn ($line): array => [
                'id' => $line->id,
                'product_id' => $line->product_id,
                'sku' => $line->product?->sku,
                'product_name' => $line->product?->name,
                'base_uom' => $line->product?->base_uom,
                'qty_requested' => (float) $line->qty_requested,
                'estimated_unit_price' => (float) $line->estimated_unit_price,
                'estimated_line_total' => (float) $line->estimated_line_total,
                'preferred_supplier_id' => $line->preferred_supplier_id,
                'preferred_supplier_code' => $line->preferredSupplier?->code,
                'preferred_supplier_name' => $line->preferredSupplier?->name,
                'notes' => $line->notes,
            ])->values()->all(),
            'rfqs' => $pr->rfqs->map(static fn ($rfq): array => [
                'id' => $rfq->id,
                'rfq_number' => $rfq->rfq_number,
                'title' => $rfq->title,
                'status' => $rfq->status,
                'awarded_purchase_order_id' => $rfq->awarded_purchase_order_id,
            ])->values()->all(),
            'purchase_orders' => $pr->purchaseOrders->map(static fn ($po): array => [
                'id' => $po->id,
                'po_number' => $po->po_number,
                'status' => $po->status,
                'total_amount' => (float) $po->total_amount,
                'supplier_id' => $po->supplier_id,
                'supplier_name' => $po->supplier?->name,
            ])->values()->all(),
        ];
    }

    /**
     * @return array{0: Builder<PurchaseRequisition>, 1: Builder<PurchaseRequisition>, 2: Builder<PurchaseRequisition>}
     */
    private function buildFilteredQueries(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        $statusFilter = $request->query('status') ? strtoupper(trim((string) $request->query('status'))) : null;
        if ($statusFilter === '' || $statusFilter === 'ALL') {
            $statusFilter = null;
        }
        $priorityFilter = $request->query('priority') ? strtoupper(trim((string) $request->query('priority'))) : null;
        if ($priorityFilter === '' || $priorityFilter === 'ALL') {
            $priorityFilter = null;
        }
        $search = trim((string) ($request->query('search', $request->query('q', ''))));

        $branchScopeQuery = PurchaseRequisition::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id));

        $baseQuery = (clone $branchScopeQuery)
            ->when($priorityFilter !== null, static fn ($q) => $q->where('priority', $priorityFilter))
            ->when($search !== '', static function ($query) use ($search): void {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $query->where(static function ($sub) use ($like): void {
                    $sub->where('pr_number', 'ilike', $like)
                        ->orWhere('department_or_cost_center', 'ilike', $like)
                        ->orWhere('justification', 'ilike', $like)
                        ->orWhereHas('requester', static fn ($uq) => $uq->where('full_name', 'ilike', $like))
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
