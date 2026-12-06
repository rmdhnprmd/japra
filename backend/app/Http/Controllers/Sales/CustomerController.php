<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\UpsertCustomerAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\StoreCustomerRequest;
use App\Http\Requests\Sales\UpdateCustomerRequest;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\SalesQuotation;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

final class CustomerController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly UpsertCustomerAction $upsertCustomer,
        private readonly SalesDocumentSupportService $support,
        private readonly OffsetPaginator $paginator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.view', 'sales.create_order', 'sales.create_invoice', 'sales.verify_ar'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer');
        }

        $q = trim((string) $request->query('q', ''));
        $sortKey = strtolower(trim((string) $request->query('sort', '')));
        $sortDir = strtolower(trim((string) $request->query('dir', 'asc'))) === 'desc' ? 'desc' : 'asc';

        $query = Customer::query()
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

        if ($request->query->has('page') || $request->query->has('per_page')) {
            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));

            return response()->json([
                'data' => collect($page->items())->map(fn (Customer $c): array => $this->serializeCustomer($c, $tenant->id))->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
            ]);
        }

        $customers = $query->limit(200)->get();

        return response()->json([
            'data' => $customers->map(fn (Customer $c): array => $this->serializeCustomer($c, $tenant->id))->values()->all(),
        ]);
    }

    /**
     * Distinct location labels already used in this workspace (e.g. Head Office, Branch Office, Warehouse).
     */
    public function locationNames(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.view', 'sales.create_order', 'sales.create_invoice', 'sales.verify_ar'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer');
        }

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

        return response()->json(['data' => $names]);
    }

    public function show(Request $request, string $customerId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.view', 'sales.create_order', 'sales.create_invoice', 'sales.verify_ar'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer', $customerId);
        }

        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($customerId);
        if (! $customer instanceof Customer) {
            return response()->json(
                ['error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'],
                Response::HTTP_NOT_FOUND,
            );
        }

        $quotationsCount = SalesQuotation::query()
            ->where('tenant_id', $tenant->id)
            ->where('customer_id', $customer->id)
            ->count();

        $ordersCount = SalesOrder::query()
            ->where('tenant_id', $tenant->id)
            ->where('customer_id', $customer->id)
            ->count();

        $invoiceStats = DB::table('sales_invoices')
            ->where('tenant_id', $tenant->id)
            ->where('customer_id', $customer->id)
            ->selectRaw("
                COUNT(*) as invoices_count,
                SUM(CASE WHEN status IN ('ISSUED', 'PARTIALLY_PAID') THEN 1 ELSE 0 END) as open_invoices_count,
                COALESCE(SUM(CASE WHEN status <> 'VOID' THEN total_amount ELSE 0 END), 0) as total_invoiced_amount,
                COALESCE(SUM(paid_amount), 0) as total_paid_amount
            ")
            ->first();

        $recentOrders = SalesOrder::query()
            ->with('branch:id,name')
            ->where('tenant_id', $tenant->id)
            ->where('customer_id', $customer->id)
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

        return response()->json([
            'data' => [
                ...$this->serializeCustomer($customer, $tenant->id),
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
            ],
        ]);
    }

    public function store(StoreCustomerRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer');
        }

        $result = $this->upsertCustomer->create($tenant, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'customer');
        }

        $c = $result['customer'];

        return response()->json([
            'data' => $this->serializeCustomer($c, $tenant->id, 0.0),
        ], Response::HTTP_CREATED);
    }

    public function update(UpdateCustomerRequest $request, string $customerId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($customerId);
        if (! $customer instanceof Customer) {
            return response()->json(['error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer', $customer->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->upsertCustomer->update($tenant, $branch, $actor, $customer, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'customer', $customer->id);
        }

        $c = $result['customer'];

        return response()->json([
            'data' => $this->serializeCustomer($c, $tenant->id),
            'credit_limit_approval_submitted' => $result['credit_limit_approval_submitted'],
            'approval_item_id' => $result['approval_item_id'],
        ]);
    }

    public function destroy(Request $request, string $customerId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->query('branch_id')
            ? (string) $request->query('branch_id')
            : ($request->input('branch_id') ? (string) $request->input('branch_id') : null);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: $requestedBranchId,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'customer', $customerId);
        }

        $customer = Customer::query()->where('tenant_id', $tenant->id)->find($customerId);
        if (! $customer instanceof Customer) {
            return response()->json(
                ['error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'],
                Response::HTTP_NOT_FOUND,
            );
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->upsertCustomer->delete($tenant, $branch, $actor, $customer, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'customer', $customer->id);
        }

        return response()->json([
            'status' => 'deleted',
            'customer_id' => $customerId,
        ]);
    }

    /** @return array<string, mixed> */
    private function serializeCustomer(Customer $c, string $tenantId, ?float $openAr = null): array
    {
        $resolvedOpenAr = $openAr ?? $this->support->openArExposure($tenantId, $c->id);
        $limit = (float) $c->credit_limit;

        return [
            'id' => $c->id,
            'code' => $c->code,
            'name' => $c->name,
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
            'address' => $c->address,
            'pending_credit_limit' => $c->pending_credit_limit !== null ? (float) $c->pending_credit_limit : null,
            'credit_limit_change_status' => $c->credit_limit_change_status,
            'is_sample_data' => (bool) $c->is_sample_data,
        ];
    }
}
