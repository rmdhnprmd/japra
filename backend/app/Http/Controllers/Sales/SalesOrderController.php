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
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Sales\SalesDocumentListSupport;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Sales\SalesDocumentTraceService;
use App\Services\Sales\SalesOrderPdfGenerator;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use App\Services\Workspace\BrandIdentityResolver;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class SalesOrderController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageSalesOrderAction $manageSo,
        private readonly BrandIdentityResolver $brandResolver,
        private readonly SalesOrderPdfGenerator $pdfGenerator,
        private readonly SalesDocumentTraceService $traceService,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
        private readonly SalesDocumentListSupport $listSupport,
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
        $deliverableOnly = filter_var($request->query('deliverable_only', false), FILTER_VALIDATE_BOOLEAN);
        $params = $this->listSupport->extractListParams($request);

        $baseQuery = SalesOrder::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($query) => $query->where('branch_id', $branch->id))
            ->when($deliverableOnly, static fn ($query) => $query->whereIn('status', ['CONFIRMED', 'PARTIALLY_DELIVERED']))
            ->when($params['q'] !== '', function ($query) use ($params): void {
                $q = $params['q'];
                $like = '%'.$q.'%';
                $query->where(function ($sub) use ($like, $q): void {
                    $sub->where('so_number', 'ilike', $like)
                        ->orWhere('notes', 'ilike', $like);
                    $this->listSupport->orCommonRelationSearch($sub, $q);
                });
            });

        $query = (clone $baseQuery)
            ->with($this->orderRelations())
            ->when($params['status'] !== null, static fn ($query) => $query->where('status', $params['status']));

        $this->listSupport->applySort(
            query: $query,
            table: 'sales_orders',
            numberColumn: 'so_number',
            sortKey: $params['sort_key'],
            sortDir: $params['sort_dir'],
        );

        return $this->listSupport->respondList(
            request: $request,
            baseQuery: $baseQuery,
            query: $query,
            serializer: fn (SalesOrder $so): array => $this->serializeOrder($tenant, $so),
        );
    }

    public function show(Request $request, string $soId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $so = SalesOrder::query()
            ->with($this->orderRelations())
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

        $payload = $this->serializeOrder($tenant, $so);
        $payload['trace'] = $this->traceService->forSalesOrder($so, $actor);
        $payload['audit_timeline'] = $this->auditTimelineLoader->loadForSubject(
            $tenant->id,
            ['SO', 'SALES_ORDER'],
            $so->id,
        );

        return response()->json(['data' => $payload]);
    }

    /** @return list<string> */
    private function orderRelations(): array
    {
        return [
            'branch:id,business_unit_id,code,name,address,phone_number',
            'branch.businessUnit:id,name,brand_name,logo_data_url',
            'customer:id,code,name,pic_name,location_name,avatar_data_url,credit_limit,contact_email,phone_number,tax_id_npwp,payment_terms_days,address',
            'creator:id,full_name,avatar_data_url,signature_data_url',
            'creator.roles:id,code,name,base_built_in_code',
            'approver:id,full_name,signature_data_url',
            'approver.roles:id,code,name,base_built_in_code',
            'salesQuotation:id,quotation_number',
            'lines.product:id,sku,name,base_uom',
        ];
    }

    /** @return array<string, mixed> */
    private function formatMutationOrder(SalesOrder $so, Tenant $tenant): array
    {
        $so->load($this->orderRelations());

        return $this->serializeOrder($tenant, $so);
    }

    /** @return array<string, mixed> */
    private function serializeOrder(Tenant $tenant, SalesOrder $so): array
    {
        $so->loadMissing([
            'branch.businessUnit',
            'customer',
            'creator.roles',
            'approver.roles',
            'salesQuotation',
            'lines.product',
        ]);
        $brandPayload = $this->brandResolver->resolveApiPayload($tenant, $so->branch);

        return [
            'id' => $so->id,
            'branch_id' => $so->branch_id,
            ...$brandPayload,
            'customer_id' => $so->customer_id,
            ...SalesDocumentSupportService::serializeCustomerParty($so->customer, includeCode: true, includeContact: true),
            'customer_payment_terms_days' => $so->customer?->payment_terms_days,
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
            ...SalesDocumentSupportService::serializeCreatorParty($so->created_by, $so->creator, includeRoleLabel: true),
            'creator_signature' => DigitalSignaturePolicy::resolveCreatorSignature($so->creator_signature, $so->status, $so->creator),
            'creator_signed_at' => $so->creator_signed_at?->toIso8601String(),
            'approved_by' => $so->approved_by,
            'approved_by_name' => $so->approver?->full_name,
            'approved_by_role_label' => PermissionCatalog::primaryShortRoleLabelForUser($so->approver),
            'approver_signature' => DigitalSignaturePolicy::resolveApproverSignature($so->approver_signature, $so->status, $so->approver),
            'approved_at' => $so->approved_at?->toIso8601String(),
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

        return response()->json(['data' => $this->formatMutationOrder($result['order'], $tenant)], Response::HTTP_CREATED);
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

        return response()->json(['data' => $this->formatMutationOrder($result['order'], $tenant)]);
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
            'data' => $this->formatMutationOrder($result['order'], $tenant),
            'approval_item_id' => $result['approval_item_id'],
        ]);
    }

    public function cancel(Request $request, string $soId): JsonResponse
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

        $result = $this->manageSo->cancel($tenant, $actor, $so, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_order', $so->id);
        }

        return response()->json(['data' => $this->formatMutationOrder($result['order'], $tenant)]);
    }

    public function downloadPdf(Request $request, string $soId): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $so = SalesOrder::query()->where('tenant_id', $tenant->id)->find($soId);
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

        $bytes = $this->pdfGenerator->generate($tenant, $so);
        $filename = A4PdfHelper::sanitizePdfFilename($so->so_number, 'sales-order');

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }
}
