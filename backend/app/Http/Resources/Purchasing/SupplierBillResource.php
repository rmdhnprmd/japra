<?php

declare(strict_types=1);

namespace App\Http\Resources\Purchasing;

use App\Models\Branch;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Purchasing\PurchasingDocumentTraceService;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

final class SupplierBillResource
{
    public function __construct(
        private readonly OffsetPaginator $paginator,
        private readonly PurchasingDocumentTraceService $traceService,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
    ) {}

    /** @return list<string> */
    public static function relations(): array
    {
        return [
            'branch:id,code,name',
            'supplier:id,code,name,pic_name,payment_terms_days,avatar_data_url',
            'purchaseOrder:id,tenant_id,branch_id,supplier_id,po_number,status,total_amount,created_by,approved_by,submitted_at,approved_at,created_at',
            'creator:id,full_name,avatar_data_url',
            'verifier:id,full_name',
            'approver:id,full_name',
            'payer:id,full_name',
            'lines',
            'fixedAssets:id,supplier_bill_id,supplier_bill_line_id,asset_code,asset_tag,name,status,acquisition_cost',
        ];
    }

    /** @return array<string, mixed> */
    public function indexPayload(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [$baseQuery, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        if ($request->query->has('page') || $request->query->has('per_page')) {
            $statusCounts = $this->paginator->countByStatus($baseQuery);
            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));
            $bills = collect($page->items());

            return [
                'data' => $bills->map(fn (SupplierBill $b): array => $this->formatBill($b))->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
                'status_counts' => $statusCounts,
            ];
        }

        $bills = $query->limit(150)->get();

        return [
            'data' => $bills->map(fn (SupplierBill $b): array => $this->formatBill($b))->values()->all(),
        ];
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant, ?Branch $branch): array
    {
        [, $query] = $this->buildFilteredQueries($request, $tenant, $branch);

        return $query->limit(2000)
            ->get()
            ->map(fn (SupplierBill $b): array => $this->formatBill($b))
            ->values()
            ->all();
    }

    /**
     * @return array{
     *   0: Builder<SupplierBill>,
     *   1: Builder<SupplierBill>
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

        $baseQuery = SupplierBill::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($search !== '', static function ($query) use ($search): void {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $query->where(static function ($sub) use ($like): void {
                    $sub->where('bill_number', 'ilike', $like)
                        ->orWhere('vendor_invoice_no', 'ilike', $like)
                        ->orWhere('tax_invoice_no', 'ilike', $like)
                        ->orWhere('notes', 'ilike', $like)
                        ->orWhereHas('purchaseOrder', static fn ($pq) => $pq->where('po_number', 'ilike', $like))
                        ->orWhereHas('supplier', static function ($sq) use ($like): void {
                            $sq->where('code', 'ilike', $like)
                                ->orWhere('name', 'ilike', $like)
                                ->orWhere('pic_name', 'ilike', $like);
                        })
                        ->orWhereHas('creator', static fn ($uq) => $uq->where('full_name', 'ilike', $like))
                        ->orWhereHas('branch', static fn ($bq) => $bq->where('name', 'ilike', $like)->orWhere('code', 'ilike', $like))
                        ->orWhereHas('lines', static fn ($lq) => $lq->where('description', 'ilike', $like));
                });
            });

        $query = (clone $baseQuery)
            ->with(self::relations())
            ->when($statusFilter !== null, static fn ($q) => $q->where('status', $statusFilter));

        match ($sortKey) {
            'number' => $query->orderBy('bill_number', $sortDir),
            'supplier' => $query->orderBy(
                Supplier::withTrashed()->select('name')->whereColumn('suppliers.id', 'supplier_bills.supplier_id')->limit(1),
                $sortDir,
            ),
            'due_date' => $query->orderBy('due_date', $sortDir),
            'creator' => $query->orderBy(
                User::select('full_name')->whereColumn('users.id', 'supplier_bills.created_by')->limit(1),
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

    /** @return array<string, mixed> */
    public function detailPayload(SupplierBill $bill, Tenant $tenant, User $actor): array
    {
        return [
            'data' => [
                ...$this->formatBill($bill),
                'trace' => $this->traceService->forSupplierBill($bill, $actor),
                'audit_timeline' => $this->auditTimelineLoader->loadForSubject(
                    $tenant->id,
                    ['SUPPLIER_BILL', 'SUPPLIER_BILL_VERIFY', 'AP_SETTLEMENT'],
                    $bill->id,
                ),
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function formatMutationBill(SupplierBill $bill): array
    {
        $bill->load(self::relations());

        return $this->formatBill($bill);
    }

    /** @return array<string, mixed> */
    public function formatBill(SupplierBill $b): array
    {
        return [
            'id' => $b->id,
            'branch_id' => $b->branch_id,
            'branch_code' => $b->branch?->code,
            'branch_name' => $b->branch?->name,
            'supplier_id' => $b->supplier_id,
            'supplier_code' => $b->supplier?->code,
            'supplier_name' => $b->supplier?->name,
            'supplier_pic_name' => $b->supplier?->pic_name,
            'supplier_payment_terms_days' => $b->supplier?->payment_terms_days !== null
                ? (int) $b->supplier->payment_terms_days
                : null,
            'supplier_avatar_data_url' => $b->supplier?->avatar_data_url,
            'purchase_order_id' => $b->purchase_order_id,
            'po_number' => $b->purchaseOrder?->po_number,
            'bill_number' => $b->bill_number,
            'vendor_invoice_no' => $b->vendor_invoice_no,
            'tax_invoice_no' => $b->tax_invoice_no,
            'is_vat_creditable' => (bool) ($b->is_vat_creditable ?? true),
            'attachment_key' => $b->attachment_key,
            'status' => $b->status,
            'total_amount' => (float) $b->total_amount,
            'currency_code' => $b->currency_code ?? 'IDR',
            'exchange_rate' => (float) ($b->exchange_rate ?? 1.0),
            'foreign_amount' => (float) ($b->foreign_amount ?? $b->total_amount),
            'base_amount' => (float) ($b->base_amount ?? $b->total_amount),
            'cost_center_id' => $b->cost_center_id,
            'department_id' => $b->department_id,
            'project_id' => $b->project_id,
            'paid_amount' => (float) $b->paid_amount,
            'debited_amount' => (float) $b->debited_amount,
            'pph_tax_mapping_id' => $b->pph_tax_mapping_id,
            'pph_tax_category' => $b->pph_tax_category,
            'pph_tax_object_code' => $b->pph_tax_object_code,
            'pph_tax_rate' => $b->pph_tax_rate !== null ? (float) $b->pph_tax_rate : null,
            'pph_dpp_amount' => (float) ($b->pph_dpp_amount ?? 0.0),
            'pph_withheld_amount' => (float) ($b->pph_withheld_amount ?? 0.0),
            'net_payable_amount' => $b->netPayableAmount(),
            'pph_certificate_number' => $b->pph_certificate_number,
            'pph_certificate_date' => $b->pph_certificate_date?->toDateString(),
            'withholding_tax_certificate_id' => $b->withholding_tax_certificate_id,
            'open_amount' => $b->openBalance(),
            'due_date' => $b->due_date?->toDateString(),
            'notes' => $b->notes,
            'created_by_name' => $b->creator?->full_name,
            'created_by_avatar_data_url' => $b->creator?->avatar_data_url,
            'verified_by_name' => $b->verifier?->full_name,
            'verified_at' => $b->verified_at?->toIso8601String(),
            'approved_by_name' => $b->approver?->full_name,
            'approved_at' => $b->approved_at?->toIso8601String(),
            'paid_by_name' => $b->payer?->full_name,
            'paid_at' => $b->paid_at?->toIso8601String(),
            'last_payment_reference' => $b->last_payment_reference,
            'submitted_at' => $b->submitted_at?->toIso8601String(),
            'created_at' => $b->created_at?->toIso8601String(),
            'lines' => $b->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'purchase_order_line_id' => $l->purchase_order_line_id,
                'product_id' => $l->product_id,
                'project_id' => $l->project_id,
                'line_category' => $l->line_category ?? 'INVENTORY',
                'is_asset_capex' => (bool) ($l->is_asset_capex ?? false),
                'capex_asset_coa_code' => $l->capex_asset_coa_code,
                'description' => $l->description,
                'qty' => (float) $l->qty,
                'unit_price' => (float) $l->unit_price,
                'tax_rate' => (float) $l->tax_rate,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
            'capex_lines_count' => $b->lines->filter(static fn ($l): bool => (bool) ($l->is_asset_capex ?? false) || $l->line_category === 'ASSET_CAPEX')->count(),
            'capitalized_assets_count' => $b->relationLoaded('fixedAssets') ? $b->fixedAssets->count() : 0,
            'capitalized_assets' => $b->relationLoaded('fixedAssets')
                ? $b->fixedAssets->map(static fn ($fa): array => [
                    'id' => $fa->id,
                    'supplier_bill_line_id' => $fa->supplier_bill_line_id,
                    'asset_code' => $fa->asset_code,
                    'asset_tag' => $fa->asset_tag,
                    'name' => $fa->name,
                    'status' => $fa->status,
                    'acquisition_cost' => round((float) $fa->acquisition_cost, 4),
                ])->values()->all()
                : [],
        ];
    }
}
