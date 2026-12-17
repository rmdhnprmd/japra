<?php

declare(strict_types=1);

namespace App\Http\Resources\Purchasing;

use App\Models\Branch;
use App\Models\GoodsReceivedNote;
use App\Models\PurchaseOrder;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Services\Purchasing\SupplierCreditPoolService;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class SupplierResource
{
    public function __construct(
        private readonly OffsetPaginator $paginator,
        private readonly SupplierCreditPoolService $creditPool,
    ) {}

    /** @return array<string, mixed> */
    public function indexPayload(Request $request, Tenant $tenant, ?Branch $branchScope = null): array
    {
        $query = $this->buildFilteredQuery($request, $tenant);
        $deletedCount = Supplier::onlyTrashed()->where('tenant_id', $tenant->id)->count();

        if ($request->query->has('page') || $request->query->has('per_page')) {
            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));
            $items = collect($page->items());
            $creditMap = $this->creditPool->creditBalanceMap(
                $tenant->id,
                $items->pluck('id')->all(),
                $branchScope?->id,
            );

            return [
                'data' => $items->map(fn (Supplier $s): array => $this->formatSupplier($s, (float) ($creditMap[$s->id]['available_credit'] ?? 0.0)))->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
                'deleted_count' => $deletedCount,
            ];
        }

        $suppliers = $query->limit(200)->get();
        $creditMap = $this->creditPool->creditBalanceMap(
            $tenant->id,
            $suppliers->pluck('id')->all(),
            $branchScope?->id,
        );

        return [
            'data' => $suppliers->map(fn (Supplier $s): array => $this->formatSupplier($s, (float) ($creditMap[$s->id]['available_credit'] ?? 0.0)))->values()->all(),
            'deleted_count' => $deletedCount,
        ];
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant): array
    {
        return $this->buildFilteredQuery($request, $tenant)
            ->limit(2000)
            ->get()
            ->map(fn (Supplier $s): array => $this->formatSupplier($s))
            ->values()
            ->all();
    }

    /** @return Builder<Supplier> */
    private function buildFilteredQuery(Request $request, Tenant $tenant): Builder
    {
        $search = trim((string) $request->query('q', ''));
        $status = strtolower(trim((string) $request->query('status', 'active')));
        $sortKey = strtolower(trim((string) $request->query('sort', '')));
        $sortDir = strtolower(trim((string) $request->query('dir', 'asc'))) === 'desc' ? 'desc' : 'asc';
        $baseQuery = $status === 'deleted' ? Supplier::onlyTrashed() : Supplier::query();

        $query = $baseQuery
            ->where('tenant_id', $tenant->id)
            ->when($search !== '', static function ($q) use ($search): void {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $q->where(static function ($sub) use ($like): void {
                    $sub->where('code', 'ilike', $like)
                        ->orWhere('name', 'ilike', $like)
                        ->orWhere('pic_name', 'ilike', $like)
                        ->orWhere('contact_email', 'ilike', $like)
                        ->orWhere('phone_number', 'ilike', $like);
                });
            });

        match ($sortKey) {
            'code' => $query->orderBy('code', $sortDir),
            'name' => $query->orderBy('name', $sortDir),
            'email' => $query->orderByRaw("contact_email {$sortDir} NULLS LAST"),
            'payment_terms_days' => $query->orderBy('payment_terms_days', $sortDir),
            default => $query->orderBy('name', 'asc'),
        };
        if ($sortKey !== '' && $sortKey !== 'name') {
            $query->orderBy('name', 'asc');
        }

        return $query;
    }

    /** @return array<string, mixed> */
    public function detailPayload(Supplier $supplier, Tenant $tenant, ?Branch $branchScope): array
    {
        $ordersCount = PurchaseOrder::query()
            ->where('tenant_id', $tenant->id)
            ->where('supplier_id', $supplier->id)
            ->when($branchScope instanceof Branch, static fn ($q) => $q->where('branch_id', $branchScope->id))
            ->count();

        $grnsCount = GoodsReceivedNote::query()
            ->where('tenant_id', $tenant->id)
            ->whereHas('purchaseOrder', static fn ($q) => $q->where('tenant_id', $tenant->id)->where('supplier_id', $supplier->id))
            ->when($branchScope instanceof Branch, static fn ($q) => $q->where('branch_id', $branchScope->id))
            ->count();

        $billStats = DB::table('supplier_bills')
            ->where('tenant_id', $tenant->id)
            ->where('supplier_id', $supplier->id)
            ->when($branchScope instanceof Branch, static fn ($q) => $q->where('branch_id', $branchScope->id))
            ->selectRaw("
                COUNT(*) as bills_count,
                SUM(CASE WHEN status IN ('PENDING_VERIFICATION', 'VERIFIED', 'APPROVED', 'PARTIALLY_PAID') THEN 1 ELSE 0 END) as open_bills_count,
                COALESCE(SUM(CASE WHEN status <> 'CANCELLED' THEN total_amount ELSE 0 END), 0) as total_billed_amount,
                COALESCE(SUM(CASE WHEN status <> 'CANCELLED' THEN paid_amount ELSE 0 END), 0) as total_paid_amount,
                COALESCE(SUM(CASE WHEN status IN ('PENDING_VERIFICATION', 'VERIFIED', 'APPROVED', 'PARTIALLY_PAID') THEN GREATEST(total_amount - COALESCE(pph_withheld_amount, 0) - paid_amount - debited_amount, 0) ELSE 0 END), 0) as open_ap_balance
            ")
            ->first();

        $recentOrders = PurchaseOrder::query()
            ->with('branch:id,name')
            ->where('tenant_id', $tenant->id)
            ->where('supplier_id', $supplier->id)
            ->when($branchScope instanceof Branch, static fn ($q) => $q->where('branch_id', $branchScope->id))
            ->orderByDesc('created_at')
            ->limit(10)
            ->get()
            ->map(static fn (PurchaseOrder $po): array => [
                'id' => $po->id,
                'po_number' => $po->po_number,
                'status' => $po->status,
                'total_amount' => (float) $po->total_amount,
                'expected_delivery_date' => $po->expected_delivery_date?->toDateString(),
                'branch_name' => $po->branch?->name,
                'created_at' => $po->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        $recentBills = SupplierBill::query()
            ->with('purchaseOrder:id,po_number')
            ->where('tenant_id', $tenant->id)
            ->where('supplier_id', $supplier->id)
            ->when($branchScope instanceof Branch, static fn ($q) => $q->where('branch_id', $branchScope->id))
            ->orderByDesc('created_at')
            ->limit(10)
            ->get()
            ->map(static fn (SupplierBill $bill): array => [
                'id' => $bill->id,
                'bill_number' => $bill->bill_number,
                'vendor_invoice_no' => $bill->vendor_invoice_no,
                'po_number' => $bill->purchaseOrder?->po_number,
                'status' => $bill->status,
                'total_amount' => (float) $bill->total_amount,
                'paid_amount' => (float) $bill->paid_amount,
                'due_date' => $bill->due_date?->toDateString(),
                'created_at' => $bill->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        $recentGrns = GoodsReceivedNote::query()
            ->with(['branch:id,name', 'purchaseOrder:id,po_number'])
            ->where('tenant_id', $tenant->id)
            ->whereHas('purchaseOrder', static fn ($q) => $q->where('tenant_id', $tenant->id)->where('supplier_id', $supplier->id))
            ->when($branchScope instanceof Branch, static fn ($q) => $q->where('branch_id', $branchScope->id))
            ->orderByDesc('received_at')
            ->limit(10)
            ->get()
            ->map(static fn (GoodsReceivedNote $grn): array => [
                'id' => $grn->id,
                'grn_number' => $grn->grn_number,
                'vendor_delivery_no' => $grn->vendor_delivery_no,
                'po_number' => $grn->purchaseOrder?->po_number,
                'status' => $grn->status,
                'branch_name' => $grn->branch?->name,
                'received_at' => $grn->received_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        $creditStats = $this->creditPool->creditBalanceForSupplier($tenant->id, $supplier->id, $branchScope?->id);

        return [
            'data' => [
                ...$this->formatSupplier($supplier, $creditStats['available_credit']),
                'created_at' => $supplier->created_at?->toIso8601String(),
                'updated_at' => $supplier->updated_at?->toIso8601String(),
                'summary' => [
                    'orders_count' => $ordersCount,
                    'grns_count' => $grnsCount,
                    'bills_count' => (int) ($billStats->bills_count ?? 0),
                    'open_bills_count' => (int) ($billStats->open_bills_count ?? 0),
                    'total_billed_amount' => (float) ($billStats->total_billed_amount ?? 0),
                    'total_paid_amount' => (float) ($billStats->total_paid_amount ?? 0),
                    'open_ap_balance' => (float) ($billStats->open_ap_balance ?? 0),
                    'available_credit_balance' => (float) $creditStats['available_credit'],
                ],
                'recent_orders' => $recentOrders,
                'recent_bills' => $recentBills,
                'recent_grns' => $recentGrns,
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function formatSupplier(Supplier $s, ?float $availableCreditBalance = null): array
    {
        return [
            'id' => $s->id,
            'code' => $s->code,
            'name' => $s->name,
            'avatar_data_url' => $s->avatar_data_url,
            'pic_name' => $s->pic_name,
            'contact_email' => $s->contact_email,
            'phone_number' => $s->phone_number,
            'tax_id_npwp' => $s->tax_id_npwp,
            'address' => $s->address,
            'payment_terms_days' => (int) $s->payment_terms_days,
            'bank_code' => $s->bank_code,
            'bank_account_number' => $s->bank_account_number,
            'bank_account_holder' => $s->bank_account_holder,
            'bank_change_status' => $s->bank_change_status,
            'pending_bank_payload' => $s->pending_bank_payload,
            'available_credit_balance' => $availableCreditBalance ?? 0.0,
            'is_sample_data' => (bool) $s->is_sample_data,
            'deleted_at' => $s->deleted_at?->toIso8601String(),
        ];
    }
}
