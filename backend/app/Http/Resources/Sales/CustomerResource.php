<?php

declare(strict_types=1);

namespace App\Http\Resources\Sales;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Services\Sales\CustomerCreditPoolService;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class CustomerResource
{
    public function __construct(
        private readonly SalesDocumentSupportService $support,
        private readonly OffsetPaginator $paginator,
        private readonly ?CustomerCreditPoolService $creditPool = null,
    ) {}

    /** @return array<string, mixed> */
    public function indexPayload(Request $request, Tenant $tenant): array
    {
        $query = $this->buildFilteredQuery($request, $tenant);
        $deletedCount = Customer::onlyTrashed()->where('tenant_id', $tenant->id)->count();

        if ($request->query->has('page') || $request->query->has('per_page')) {
            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));
            $items = collect($page->items());
            $ids = $items->map(static fn (Customer $c): string => $c->id)->values()->all();
            $exposureMap = $this->support->openArExposureMap($tenant->id, $ids);
            $creditMap = $this->pool()->creditBalanceMap($tenant->id, $ids);

            return [
                'data' => $items->map(fn (Customer $c): array => $this->serializeCustomer($c, $tenant->id, $exposureMap[$c->id] ?? 0.0, $creditMap[$c->id] ?? null))->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
                'deleted_count' => $deletedCount,
            ];
        }

        $customers = $query->limit(200)->get();
        $ids = $customers->pluck('id')->all();
        $exposureMap = $this->support->openArExposureMap($tenant->id, $ids);
        $creditMap = $this->pool()->creditBalanceMap($tenant->id, $ids);

        return [
            'data' => $customers->map(fn (Customer $c): array => $this->serializeCustomer($c, $tenant->id, $exposureMap[$c->id] ?? 0.0, $creditMap[$c->id] ?? null))->values()->all(),
            'deleted_count' => $deletedCount,
        ];
    }

    /** @return list<array<string, mixed>> */
    public function exportRows(Request $request, Tenant $tenant): array
    {
        $customers = $this->buildFilteredQuery($request, $tenant)->limit(2000)->get();
        $ids = $customers->pluck('id')->all();
        $exposureMap = $this->support->openArExposureMap($tenant->id, $ids);
        $creditMap = $this->pool()->creditBalanceMap($tenant->id, $ids);

        return $customers->map(fn (Customer $c): array => $this->serializeCustomer($c, $tenant->id, $exposureMap[$c->id] ?? 0.0, $creditMap[$c->id] ?? null))->values()->all();
    }

    /** @return Builder<Customer> */
    private function buildFilteredQuery(Request $request, Tenant $tenant): Builder
    {
        $q = trim((string) $request->query('q', ''));
        $status = strtolower(trim((string) $request->query('status', 'active')));
        $sortKey = strtolower(trim((string) $request->query('sort', '')));
        $sortDir = strtolower(trim((string) $request->query('dir', 'asc'))) === 'desc' ? 'desc' : 'asc';

        $baseQuery = $status === 'deleted' ? Customer::onlyTrashed() : Customer::query();
        $query = $baseQuery
            ->with('customerGroup:id,code,name,default_discount_percent')
            ->where('tenant_id', $tenant->id)
            ->matchingSearch($q, includeEmail: true);

        match ($sortKey) {
            'code' => $query->orderBy('code', $sortDir),
            'name' => $query->orderBy('name', $sortDir),
            'email' => $query->orderByRaw("contact_email {$sortDir} NULLS LAST"),
            'credit_limit' => $query->orderBy('credit_limit', $sortDir),
            default => $query->orderBy('name', 'asc'),
        };
        if ($sortKey !== '' && $sortKey !== 'name') {
            $query->orderBy('name', 'asc');
        }

        return $query;
    }

    /** @return array<string, list<string>> */
    public function locationNamesPayload(Tenant $tenant): array
    {
        $names = Customer::query()
            ->where('tenant_id', $tenant->id)
            ->whereNotNull('location_name')
            ->where('location_name', '<>', '')
            ->distinct()
            ->orderBy('location_name')
            ->limit(100)
            ->pluck('location_name')
            ->values()
            ->all();

        return ['data' => $names];
    }

    /** @return array<string, mixed> */
    public function detailPayload(Customer $customer, Tenant $tenant, ?Branch $branchScope): array
    {
        $quotationsCount = SalesQuotation::query()
            ->where('tenant_id', $tenant->id)
            ->where('customer_id', $customer->id)
            ->when($branchScope instanceof Branch, static fn ($q) => $q->where('branch_id', $branchScope->id))
            ->count();

        $ordersCount = SalesOrder::query()
            ->where('tenant_id', $tenant->id)
            ->where('customer_id', $customer->id)
            ->when($branchScope instanceof Branch, static fn ($q) => $q->where('branch_id', $branchScope->id))
            ->count();

        $invoiceStats = DB::table('sales_invoices')
            ->where('tenant_id', $tenant->id)
            ->where('customer_id', $customer->id)
            ->when($branchScope instanceof Branch, static fn ($q) => $q->where('branch_id', $branchScope->id))
            ->selectRaw("
                COUNT(*) as invoices_count,
                SUM(CASE WHEN status IN ('ISSUED', 'PARTIALLY_PAID') THEN 1 ELSE 0 END) as open_invoices_count,
                COALESCE(SUM(CASE WHEN status IN ('ISSUED', 'PARTIALLY_PAID', 'PAID') THEN total_amount ELSE 0 END), 0) as total_invoiced_amount,
                COALESCE(SUM(paid_amount), 0) as total_paid_amount
            ")
            ->first();

        $recentOrders = SalesOrder::query()
            ->with('branch:id,name')
            ->where('tenant_id', $tenant->id)
            ->where('customer_id', $customer->id)
            ->when($branchScope instanceof Branch, static fn ($q) => $q->where('branch_id', $branchScope->id))
            ->orderByDesc('created_at')
            ->limit(10)
            ->get()
            ->map(static fn (SalesOrder $so): array => [
                'id' => $so->id,
                'so_number' => $so->so_number,
                'status' => $so->status,
                'payment_terms_type' => $so->payment_terms_type,
                'total_amount' => (float) $so->total_amount,
                'branch_name' => $so->branch?->name,
                'created_at' => $so->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        $recentInvoices = SalesInvoice::query()
            ->where('tenant_id', $tenant->id)
            ->where('customer_id', $customer->id)
            ->when($branchScope instanceof Branch, static fn ($q) => $q->where('branch_id', $branchScope->id))
            ->orderByDesc('created_at')
            ->limit(10)
            ->get()
            ->map(static fn (SalesInvoice $inv): array => [
                'id' => $inv->id,
                'invoice_number' => $inv->invoice_number,
                'status' => $inv->status,
                'total_amount' => (float) $inv->total_amount,
                'paid_amount' => (float) $inv->paid_amount,
                'credited_amount' => (float) $inv->credited_amount,
                'due_date' => $inv->due_date?->toDateString(),
                'created_at' => $inv->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        $recentQuotations = SalesQuotation::query()
            ->where('tenant_id', $tenant->id)
            ->where('customer_id', $customer->id)
            ->when($branchScope instanceof Branch, static fn ($q) => $q->where('branch_id', $branchScope->id))
            ->orderByDesc('created_at')
            ->limit(10)
            ->get()
            ->map(static fn (SalesQuotation $q): array => [
                'id' => $q->id,
                'quotation_number' => $q->quotation_number,
                'status' => $q->status,
                'total_amount' => (float) $q->total_amount,
                'valid_until' => $q->valid_until?->toDateString(),
                'created_at' => $q->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        $branchId = $branchScope?->id;
        $creditLedger = $this->pool()->creditSummaryForCustomer($tenant->id, $customer->id, $branchId);
        $creditStats = [
            'gross_credit' => (float) $creditLedger['gross_credit_balance'],
            'reserved_credit' => (float) $creditLedger['reserved_refund_balance'],
            'available_credit' => (float) $creditLedger['available_credit_balance'],
        ];

        return [
            'data' => [
                ...$this->serializeCustomer($customer, $tenant->id, null, $creditStats),
                'created_at' => $customer->created_at?->toIso8601String(),
                'updated_at' => $customer->updated_at?->toIso8601String(),
                'summary' => [
                    'quotations_count' => $quotationsCount,
                    'orders_count' => $ordersCount,
                    'invoices_count' => (int) ($invoiceStats->invoices_count ?? 0),
                    'open_invoices_count' => (int) ($invoiceStats->open_invoices_count ?? 0),
                    'total_invoiced_amount' => (float) ($invoiceStats->total_invoiced_amount ?? 0),
                    'total_paid_amount' => (float) ($invoiceStats->total_paid_amount ?? 0),
                ],
                'recent_orders' => $recentOrders,
                'recent_invoices' => $recentInvoices,
                'recent_quotations' => $recentQuotations,
                'credit_ledger' => $creditLedger,
            ],
        ];
    }

    /**
     * @param  ?array{gross_credit: float, reserved_credit: float, available_credit: float}  $creditStats
     * @return array<string, mixed>
     */
    public function serializeCustomer(Customer $c, string $tenantId, ?float $openAr = null, ?array $creditStats = null): array
    {
        $c->loadMissing('customerGroup:id,code,name,default_discount_percent');
        $resolvedOpenAr = $openAr ?? $this->support->openArExposure($tenantId, $c->id);
        $resolvedCredit = $creditStats ?? $this->pool()->creditBalanceForCustomer($tenantId, $c->id);
        $limit = (float) $c->credit_limit;

        return [
            'id' => $c->id,
            'code' => $c->code,
            'name' => $c->name,
            'customer_group_id' => $c->customer_group_id,
            'customer_group_code' => $c->customerGroup?->code,
            'customer_group_name' => $c->customerGroup?->name,
            'avatar_data_url' => $c->avatar_data_url,
            'pic_name' => $c->pic_name,
            'location_name' => $c->location_name,
            'contact_email' => $c->contact_email,
            'phone_number' => $c->phone_number,
            'tax_id_npwp' => $c->tax_id_npwp,
            'payment_terms_days' => (int) $c->payment_terms_days,
            'credit_limit' => $limit,
            'open_ar_balance' => $resolvedOpenAr,
            'available_credit' => max(0.0, round($limit - $resolvedOpenAr, 4)),
            'customer_credit_balance' => $resolvedCredit['available_credit'],
            'reserved_credit_balance' => $resolvedCredit['reserved_credit'],
            'address' => $c->address,
            'pending_credit_limit' => $c->pending_credit_limit !== null ? (float) $c->pending_credit_limit : null,
            'credit_limit_change_status' => $c->credit_limit_change_status,
            'is_sample_data' => (bool) $c->is_sample_data,
            'deleted_at' => $c->deleted_at?->toIso8601String(),
        ];
    }

    private function pool(): CustomerCreditPoolService
    {
        return $this->creditPool ?? app(CustomerCreditPoolService::class);
    }
}
