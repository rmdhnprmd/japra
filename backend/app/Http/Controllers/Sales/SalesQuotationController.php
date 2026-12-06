<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\ManageSalesQuotationAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\CreateSalesQuotationWhatsappLinkRequest;
use App\Http\Requests\Sales\SendSalesQuotationEmailRequest;
use App\Http\Requests\Sales\StoreSalesQuotationRequest;
use App\Http\Requests\Sales\UpdateSalesQuotationRequest;
use App\Models\Branch;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\SalesDocumentListSupport;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Sales\SalesDocumentTraceService;
use App\Services\Workspace\BrandIdentityResolver;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class SalesQuotationController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageSalesQuotationAction $manageQuotation,
        private readonly BrandIdentityResolver $brandResolver,
        private readonly SalesDocumentTraceService $traceService,
        private readonly SalesDocumentListSupport $listSupport,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['sales.view', 'sales.create_order'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_quotation');
        }

        $branch = $auth['branch'];
        $params = $this->listSupport->extractListParams($request);

        $baseQuery = SalesQuotation::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($query) => $query->where('branch_id', $branch->id))
            ->when($params['q'] !== '', function ($query) use ($params): void {
                $q = $params['q'];
                $like = '%'.$q.'%';
                $query->where(function ($sub) use ($like, $q): void {
                    $sub->where('quotation_number', 'ilike', $like)
                        ->orWhere('notes', 'ilike', $like);
                    $this->listSupport->orCommonRelationSearch($sub, $q);
                });
            });

        $query = (clone $baseQuery)
            ->with($this->quotationRelations())
            ->when($params['status'] !== null, static fn ($query) => $query->where('status', $params['status']));

        $this->listSupport->applySort(
            query: $query,
            table: 'sales_quotations',
            numberColumn: 'quotation_number',
            sortKey: $params['sort_key'],
            sortDir: $params['sort_dir'],
            nullableDateColumns: ['valid_until' => 'valid_until'],
        );

        return $this->listSupport->respondList(
            request: $request,
            baseQuery: $baseQuery,
            query: $query,
            serializer: fn (SalesQuotation $sq): array => $this->serializeQuotation($tenant, $sq),
        );
    }

    public function show(Request $request, string $quotationId): JsonResponse
    {
        $resolved = $this->findAndAuthorize($request, $quotationId, ['sales.view', 'sales.create_order'], false);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$actor, $tenant, $sq] = $resolved;

        $payload = $this->serializeQuotation($tenant, $sq);
        $payload['trace'] = $this->traceService->forQuotation($sq, $actor);

        return response()->json(['data' => $payload]);
    }

    public function store(StoreSalesQuotationRequest $request): JsonResponse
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
            return $this->respondFailure($auth, $request, $actor, 'sales_quotation');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageQuotation->create($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_quotation');
        }

        return response()->json(['data' => $this->serializeQuotation($tenant, $result['quotation'])], Response::HTTP_CREATED);
    }

    public function update(UpdateSalesQuotationRequest $request, string $quotationId): JsonResponse
    {
        $resolved = $this->findAndAuthorize($request, $quotationId, ['sales.create_order'], true);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$actor, $tenant, $sq] = $resolved;

        $result = $this->manageQuotation->update($tenant, $actor, $sq, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_quotation', $sq->id);
        }

        return response()->json(['data' => $this->serializeQuotation($tenant, $result['quotation'])]);
    }

    public function cancel(Request $request, string $quotationId): JsonResponse
    {
        $resolved = $this->findAndAuthorize($request, $quotationId, ['sales.create_order'], true);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$actor, $tenant, $sq] = $resolved;

        $result = $this->manageQuotation->cancel($tenant, $actor, $sq, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_quotation', $sq->id);
        }

        return response()->json(['data' => $this->serializeQuotation($tenant, $result['quotation'])]);
    }

    public function convert(Request $request, string $quotationId): JsonResponse
    {
        $resolved = $this->findAndAuthorize($request, $quotationId, ['sales.create_order'], true);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$actor, $tenant, $sq] = $resolved;

        $paymentTerms = strtoupper((string) $request->input('payment_terms_type', 'CASH'));
        if (! in_array($paymentTerms, ['CASH', 'CREDIT'], true)) {
            $paymentTerms = 'CASH';
        }

        $result = $this->manageQuotation->convertToSalesOrder($tenant, $actor, $sq, $paymentTerms, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_quotation', $sq->id);
        }

        return response()->json([
            'quotation' => $result['quotation'],
            'sales_order' => $result['sales_order'],
        ], Response::HTTP_CREATED);
    }

    public function downloadPdf(Request $request, string $quotationId): HttpResponse|JsonResponse
    {
        $resolved = $this->findAndAuthorize($request, $quotationId, ['sales.view', 'sales.create_order'], false);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [, $tenant, $sq] = $resolved;

        $result = $this->manageQuotation->generatePdf($tenant, $sq);

        return response($result['bytes'], Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$result['filename'].'"',
        ]);
    }

    public function sendEmail(SendSalesQuotationEmailRequest $request, string $quotationId): JsonResponse
    {
        $resolved = $this->findAndAuthorize($request, $quotationId, ['sales.create_order'], true);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$actor, $tenant, $sq] = $resolved;

        $result = $this->manageQuotation->sendEmail($tenant, $actor, $sq, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_quotation', $sq->id);
        }

        return response()->json([
            'data' => $this->serializeQuotation($tenant, $result['quotation']),
            'recipient_email' => $result['recipient_email'],
        ]);
    }

    public function createWhatsappLink(CreateSalesQuotationWhatsappLinkRequest $request, string $quotationId): JsonResponse
    {
        $resolved = $this->findAndAuthorize($request, $quotationId, ['sales.create_order'], true);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$actor, $tenant, $sq] = $resolved;

        $result = $this->manageQuotation->createWhatsappLink($tenant, $actor, $sq, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_quotation', $sq->id);
        }

        return response()->json([
            'data' => $this->serializeQuotation($tenant, $result['quotation']),
            'signed_pdf_url' => $result['signed_pdf_url'],
            'expires_at' => $result['expires_at'],
            'whatsapp_url' => $result['whatsapp_url'],
            'message_text' => $result['message_text'],
            'recipient_phone' => $result['recipient_phone'],
            'filename' => $result['filename'],
        ]);
    }

    /**
     * @return list<string>
     */
    private function quotationRelations(): array
    {
        return [
            'branch:id,business_unit_id,code,name,address,phone_number',
            'branch.businessUnit:id,name,brand_name,logo_data_url',
            'customer:id,code,name,pic_name,location_name,avatar_data_url,contact_email,phone_number,tax_id_npwp,payment_terms_days,address',
            'creator:id,full_name,avatar_data_url,signature_data_url',
            'creator.roles:id,code,name,base_built_in_code',
            'lines.product:id,sku,name,base_uom',
        ];
    }

    /**
     * @param  list<string>  $requiredPermissions
     * @return array{0: User, 1: Tenant, 2: SalesQuotation}|JsonResponse
     */
    private function findAndAuthorize(
        Request $request,
        string $quotationId,
        array $requiredPermissions,
        bool $isMutation,
    ): array|JsonResponse {
        [$actor, $tenant] = $this->resolveTenant($request);
        $sq = SalesQuotation::query()->where('tenant_id', $tenant->id)->find($quotationId);
        if (! $sq instanceof SalesQuotation) {
            return response()->json(['error' => 'QUOTATION_NOT_FOUND', 'message' => 'Sales Quotation not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $requiredPermissions,
            requestedBranchId: $sq->branch_id,
            isMutation: $isMutation,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_quotation', $sq->id);
        }

        return [$actor, $tenant, $sq];
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeQuotation(Tenant $tenant, SalesQuotation $sq): array
    {
        $sq->loadMissing([
            'branch.businessUnit',
            'customer',
            'creator.roles',
            'lines.product',
        ]);
        $brandPayload = $this->brandResolver->resolveApiPayload($tenant, $sq->branch);

        return [
            'id' => $sq->id,
            'branch_id' => $sq->branch_id,
            ...$brandPayload,
            'customer_id' => $sq->customer_id,
            ...SalesDocumentSupportService::serializeCustomerParty($sq->customer, includeCode: true, includeContact: true),
            'customer_payment_terms_days' => $sq->customer?->payment_terms_days,
            'quotation_number' => $sq->quotation_number,
            'status' => $sq->status,
            'valid_until' => $sq->valid_until?->toDateString(),
            'total_amount' => (float) $sq->total_amount,
            'notes' => $sq->notes,
            'rejection_reason' => $sq->rejection_reason,
            'converted_sales_order_id' => $sq->converted_sales_order_id,
            ...SalesDocumentSupportService::serializeCreatorParty($sq->created_by, $sq->creator, includeRoleLabel: true),
            'creator_signature' => DigitalSignaturePolicy::resolveCreatorSignature($sq->creator_signature, $sq->status, $sq->creator),
            'creator_signed_at' => $sq->creator_signed_at?->toIso8601String(),
            'sent_at' => $sq->sent_at?->toIso8601String(),
            'last_emailed_at' => $sq->last_emailed_at?->toIso8601String(),
            'last_emailed_to' => $sq->last_emailed_to,
            'last_whatsapp_sent_at' => $sq->last_whatsapp_sent_at?->toIso8601String(),
            'last_whatsapp_sent_to' => $sq->last_whatsapp_sent_to,
            'created_at' => $sq->created_at?->toIso8601String(),
            'lines' => $sq->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'uom_name' => $l->uom_name,
                'conversion_to_base' => (float) $l->conversion_to_base,
                'qty' => (float) $l->qty,
                'unit_price' => (float) $l->unit_price,
                'discount_amount' => (float) $l->discount_amount,
                'tax_rate' => (float) $l->tax_rate,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
        ];
    }
}
