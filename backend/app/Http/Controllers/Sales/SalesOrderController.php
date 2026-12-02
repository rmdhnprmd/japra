<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\ManageSalesOrderAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\StoreSalesOrderRequest;
use App\Http\Requests\Sales\SubmitSalesOrderRequest;
use App\Http\Requests\Sales\UpdateSalesOrderRequest;
use App\Models\Branch;
use App\Models\SalesOrder;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\SalesDocumentTraceService;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class SalesOrderController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageSalesOrderAction $manageSo,
        private readonly SalesDocumentTraceService $traceService,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.view', 'sales.create_order', 'sales.create_invoice', 'inventory.dispatch_outbound'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_order');
        }

        $branch = $auth['branch'];
        $statusFilter = $request->query('status') ? strtoupper((string) $request->query('status')) : null;
        $deliverableOnly = filter_var($request->query('deliverable_only', false), FILTER_VALIDATE_BOOLEAN);

        $orders = SalesOrder::query()
            ->with(['branch:id,code,name', 'customer:id,code,name,credit_limit', 'creator:id,full_name', 'approver:id,full_name', 'salesQuotation:id,quotation_number', 'lines.product:id,sku,name,base_uom'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($statusFilter !== null, static fn ($q) => $q->where('status', $statusFilter))
            ->when($deliverableOnly, static fn ($q) => $q->whereIn('status', ['CONFIRMED', 'PARTIALLY_DELIVERED']))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        return response()->json([
            'data' => $orders->map(fn (SalesOrder $so): array => $this->serializeOrder($so))->values()->all(),
        ]);
    }

    public function show(Request $request, string $soId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $so = SalesOrder::query()
            ->with(['branch:id,code,name', 'customer:id,code,name,credit_limit', 'creator:id,full_name', 'approver:id,full_name', 'salesQuotation:id,quotation_number', 'lines.product:id,sku,name,base_uom'])
            ->where('tenant_id', $tenant->id)
            ->find($soId);

        if (! $so instanceof SalesOrder) {
            return response()->json(['error' => 'SO_NOT_FOUND', 'message' => 'Sales Order not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.view', 'sales.create_order', 'sales.create_invoice', 'inventory.dispatch_outbound'],
            requestedBranchId: $so->branch_id,
            isMutation: false,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_order', $so->id);
        }

        $payload = $this->serializeOrder($so);
        $payload['trace'] = $this->traceService->forSalesOrder($so, $actor);
        $payload['audit_timeline'] = $this->auditTimelineLoader->loadForSubject(
            $tenant->id,
            ['SO', 'SALES_ORDER'],
            $so->id,
        );

        return response()->json(['data' => $payload]);
    }

    /** @return array<string, mixed> */
    private function serializeOrder(SalesOrder $so): array
    {
        return [
            'id' => $so->id,
            'branch_id' => $so->branch_id,
            'branch_name' => $so->branch?->name,
            'customer_id' => $so->customer_id,
            'customer_code' => $so->customer?->code,
            'customer_name' => $so->customer?->name,
            'customer_credit_limit' => (float) ($so->customer?->credit_limit ?? 0),
            'sales_quotation_id' => $so->sales_quotation_id,
            'quotation_number' => $so->salesQuotation?->quotation_number,
            'so_number' => $so->so_number,
            'status' => $so->status,
            'payment_terms_type' => $so->payment_terms_type,
            'discount_amount' => (float) $so->discount_amount,
            'has_special_discount' => (bool) $so->has_special_discount,
            'total_amount' => (float) $so->total_amount,
            'notes' => $so->notes,
            'created_by' => $so->created_by,
            'created_by_name' => $so->creator?->full_name,
            'approved_by' => $so->approved_by,
            'approved_by_name' => $so->approver?->full_name,
            'submitted_at' => $so->submitted_at?->toIso8601String(),
            'confirmed_at' => $so->confirmed_at?->toIso8601String(),
            'created_at' => $so->created_at?->toIso8601String(),
            'lines' => $so->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'uom_name' => $l->uom_name,
                'conversion_to_base' => (float) $l->conversion_to_base,
                'ordered_qty' => (float) $l->ordered_qty,
                'delivered_qty' => (float) $l->delivered_qty,
                'remaining_qty' => max(0.0, round((float) $l->ordered_qty - (float) $l->delivered_qty, 4)),
                'unit_price' => (float) $l->unit_price,
                'discount_amount' => (float) $l->discount_amount,
                'tax_rate' => (float) $l->tax_rate,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
        ];
    }

    public function store(StoreSalesOrderRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_order');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageSo->create(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            data: $data,
            idempotencyKey: $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null,
            ipAddress: $request->ip(),
        );

        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_order');
        }

        return response()->json(['data' => $result['order']], Response::HTTP_CREATED);
    }

    public function update(UpdateSalesOrderRequest $request, string $soId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $so = SalesOrder::query()->where('tenant_id', $tenant->id)->find($soId);
        if (! $so instanceof SalesOrder) {
            return response()->json(['error' => 'SO_NOT_FOUND', 'message' => 'Sales Order not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: $so->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_order', $so->id);
        }

        $result = $this->manageSo->updateDraft($tenant, $actor, $so, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_order', $so->id);
        }

        return response()->json(['data' => $result['order']]);
    }

    public function submit(SubmitSalesOrderRequest $request, string $soId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $so = SalesOrder::query()->where('tenant_id', $tenant->id)->find($soId);
        if (! $so instanceof SalesOrder) {
            return response()->json(['error' => 'SO_NOT_FOUND', 'message' => 'Sales Order not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.create_order'],
            requestedBranchId: $so->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_order', $so->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageSo->submit($tenant, $branch, $actor, $so, $request->validated(), $request->ip());
        if (! $result['ok']) {
            if (isset($result['details'])) {
                return response()->json([
                    'error' => $result['error'],
                    'message' => $result['message'],
                    'details' => $result['details'],
                ], $result['status']);
            }

            return $this->respondFailure($result, $request, $actor, 'sales_order', $so->id);
        }

        return response()->json([
            'data' => $result['order'],
            'approval_item_id' => $result['approval_item_id'],
        ]);
    }
}
