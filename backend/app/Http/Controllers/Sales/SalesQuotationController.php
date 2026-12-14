<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\ManageSalesQuotationAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\ConvertSalesQuotationRequest;
use App\Http\Requests\Sales\CreateSalesQuotationWhatsappLinkRequest;
use App\Http\Requests\Sales\SendSalesQuotationEmailRequest;
use App\Http\Requests\Sales\StoreSalesQuotationRequest;
use App\Http\Requests\Sales\UpdateSalesQuotationRequest;
use App\Http\Resources\Sales\SalesQuotationResource;
use App\Models\Branch;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\SalesExportCsvGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class SalesQuotationController extends Controller
{
    private const VIEW_PERMISSIONS = ['sales.view', 'sales.create_order'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageSalesQuotationAction $manageQuotation,
        private readonly SalesQuotationResource $resource,
        private readonly SalesExportCsvGenerator $csvGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);

        return $auth['ok'] ? $this->resource->indexResponse($request, $tenant, $auth['branch']) : $this->respondFailure($auth, $request, $actor, 'sales_quotation');
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_quotation');
        }
        $branch = $auth['branch'] instanceof Branch ? $auth['branch'] : null;

        return $this->csvGenerator->quotationsResponse($this->resource->exportRows($request, $tenant, $branch), $branch);
    }

    public function show(Request $request, string $quotationId): JsonResponse
    {
        $resolved = $this->findAndAuthorize($request, $quotationId, self::VIEW_PERMISSIONS, false);

        return $resolved instanceof JsonResponse ? $resolved : response()->json($this->resource->detailPayload($resolved[2], $resolved[1], $resolved[0]));
    }

    public function store(StoreSalesQuotationRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $auth = $this->accessGuard->authorize($tenant, $actor, ['sales.create_order'], isset($data['branch_id']) ? (string) $data['branch_id'] : null, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_quotation');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageQuotation->create($tenant, $branch, $actor, $data, $request->ip());

        return $result['ok']
            ? response()->json(['data' => $this->resource->serializeQuotation($tenant, $result['quotation'])], Response::HTTP_CREATED)
            : $this->respondFailure($result, $request, $actor, 'sales_quotation');
    }

    public function update(UpdateSalesQuotationRequest $request, string $quotationId): JsonResponse
    {
        return $this->runQuotationMutation($request, $quotationId, fn (Tenant $t, User $u, SalesQuotation $sq): array => $this->manageQuotation->update($t, $u, $sq, $request->validated(), $request->ip()));
    }

    public function cancel(Request $request, string $quotationId): JsonResponse
    {
        return $this->runQuotationMutation($request, $quotationId, fn (Tenant $t, User $u, SalesQuotation $sq): array => $this->manageQuotation->cancel($t, $u, $sq, $request->ip()));
    }

    public function convert(ConvertSalesQuotationRequest $request, string $quotationId): JsonResponse
    {
        $paymentTerms = (string) ($request->validated()['payment_terms_type'] ?? 'CASH');

        return $this->runQuotationMutation($request, $quotationId, fn (Tenant $t, User $u, SalesQuotation $sq): array => $this->manageQuotation->convertToSalesOrder($t, $u, $sq, $paymentTerms, $request->ip()), fn (Tenant $t, array $r): array => $this->resource->convertPayload($t, $r['quotation'], $r['sales_order']), Response::HTTP_CREATED);
    }

    public function downloadPdf(Request $request, string $quotationId): HttpResponse|JsonResponse
    {
        $resolved = $this->findAndAuthorize($request, $quotationId, self::VIEW_PERMISSIONS, false);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [, $tenant, $sq] = $resolved;
        $result = $this->manageQuotation->generatePdf($tenant, $sq);

        return response($result['bytes'], Response::HTTP_OK, ['Content-Type' => 'application/pdf', 'Content-Disposition' => 'attachment; filename="'.$result['filename'].'"']);
    }

    public function sendEmail(SendSalesQuotationEmailRequest $request, string $quotationId): JsonResponse
    {
        return $this->runQuotationMutation($request, $quotationId, fn (Tenant $t, User $u, SalesQuotation $sq): array => $this->manageQuotation->sendEmail($t, $u, $sq, $request->validated(), $request->ip()), fn (Tenant $t, array $r): array => ['data' => $this->resource->serializeQuotation($t, $r['quotation']), 'recipient_email' => $r['recipient_email']]);
    }

    public function createWhatsappLink(CreateSalesQuotationWhatsappLinkRequest $request, string $quotationId): JsonResponse
    {
        return $this->runQuotationMutation($request, $quotationId, fn (Tenant $t, User $u, SalesQuotation $sq): array => $this->manageQuotation->createWhatsappLink($t, $u, $sq, $request->validated(), $request->ip()), fn (Tenant $t, array $r): array => $this->resource->whatsappPayload($t, $r));
    }

    /**
     * @param  callable(Tenant, User, SalesQuotation): array<string, mixed>  $action
     * @param  null|callable(Tenant, array<string, mixed>): array<string, mixed>  $formatter
     */
    private function runQuotationMutation(Request $request, string $quotationId, callable $action, ?callable $formatter = null, int $status = Response::HTTP_OK): JsonResponse
    {
        $resolved = $this->findAndAuthorize($request, $quotationId, ['sales.create_order'], true);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$actor, $tenant, $sq] = $resolved;
        $result = $action($tenant, $actor, $sq);
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'sales_quotation', $sq->id);
        }

        return response()->json($formatter !== null ? $formatter($tenant, $result) : ['data' => $this->resource->serializeQuotation($tenant, $result['quotation'])], $status);
    }

    /**
     * @param  list<string>  $requiredPermissions
     * @return array{0: User, 1: Tenant, 2: SalesQuotation}|JsonResponse
     */
    private function findAndAuthorize(Request $request, string $quotationId, array $requiredPermissions, bool $isMutation): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->query('branch_id') ?? $request->input('branch_id');
        $auth = $this->accessGuard->authorize($tenant, $actor, $requiredPermissions, $requestedBranchId ? (string) $requestedBranchId : null, $isMutation, $isMutation && $actor->acting_as_bm_branch_id !== null);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_quotation', $quotationId);
        }

        $branch = $auth['branch'];
        $sq = SalesQuotation::query()->where('tenant_id', $tenant->id)->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))->find($quotationId);

        return $sq instanceof SalesQuotation
            ? [$actor, $tenant, $sq]
            : response()->json(['error' => 'QUOTATION_NOT_FOUND', 'message' => 'Sales Quotation not found.'], Response::HTTP_NOT_FOUND);
    }
}
