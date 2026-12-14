<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\ManagePurchaseRfqAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\AwardPurchaseRfqRequest;
use App\Http\Requests\Purchasing\RecordRfqVendorQuoteRequest;
use App\Http\Requests\Purchasing\StorePurchaseRfqRequest;
use App\Http\Requests\Purchasing\UpdatePurchaseRfqRequest;
use App\Http\Resources\Purchasing\PurchaseOrderResource;
use App\Http\Resources\Purchasing\PurchaseRfqResource;
use App\Models\Branch;
use App\Models\PurchaseRfq;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Purchasing\PurchaseRfqPdfGenerator;
use App\Services\Purchasing\PurchasingRequisitionRfqCsvGenerator;
use App\Services\Purchasing\PurchasingRequisitionRfqLookup;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class PurchaseRfqController extends Controller
{
    private const VIEW_PERMISSIONS = ['purchasing.view', 'purchasing.create_po', 'purchasing.receive_grn', 'purchasing.verify_3way'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly PurchasingRequisitionRfqLookup $lookup,
        private readonly ManagePurchaseRfqAction $manageRfq,
        private readonly PurchaseRfqResource $resource,
        private readonly PurchaseOrderResource $poResource,
        private readonly PurchaseRfqPdfGenerator $pdfGenerator,
        private readonly PurchasingRequisitionRfqCsvGenerator $csvGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $ctx = $this->authorizeList($request);

        return $ctx instanceof JsonResponse ? $ctx : response()->json($this->resource->indexPayload($request, $ctx[0], $ctx[1]));
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        $ctx = $this->authorizeList($request);

        return $ctx instanceof JsonResponse ? $ctx : $this->csvGenerator->rfqsResponse($this->resource->exportRows($request, $ctx[0], $ctx[1]), $ctx[1]);
    }

    public function show(Request $request, string $rfqId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->lookup->authorizeAndFindRfq($tenant, $actor, $rfqId, self::VIEW_PERMISSIONS, false, false, PurchaseRfqResource::relations());

        return ! $resolved['ok']
            ? $this->respondFailure($resolved, $request, $actor, 'purchase_rfq', $rfqId)
            : response()->json($this->resource->detailPayload($resolved['rfq'], $tenant));
    }

    public function downloadPdf(Request $request, string $rfqId): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->lookup->authorizeAndFindRfq($tenant, $actor, $rfqId, self::VIEW_PERMISSIONS, false);

        return ! $resolved['ok']
            ? $this->respondFailure($resolved, $request, $actor, 'purchase_rfq', $rfqId)
            : response($this->pdfGenerator->generate($tenant, $resolved['rfq']), Response::HTTP_OK, [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => 'attachment; filename="'.A4PdfHelper::sanitizePdfFilename((string) $resolved['rfq']->rfq_number, 'purchase-rfq').'"',
            ]);
    }

    public function store(StorePurchaseRfqRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $auth = $this->accessGuard->authorize($tenant, $actor, ['purchasing.create_po'], isset($data['branch_id']) ? (string) $data['branch_id'] : null, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_rfq');
        }
        $result = $this->manageRfq->create($tenant, $auth['branch'], $actor, $data, $request->ip());

        return $result['ok']
            ? response()->json(['data' => $this->resource->formatMutationRfq($result['rfq'], $tenant)], Response::HTTP_CREATED)
            : $this->respondFailure($result, $request, $actor, 'purchase_rfq');
    }

    public function update(UpdatePurchaseRfqRequest $request, string $rfqId): JsonResponse
    {
        return $this->runMutation($request, $rfqId, fn (Tenant $t, Branch $b, User $u, PurchaseRfq $rfq): array => $this->manageRfq->updateDraft($t, $u, $rfq, $request->validated(), $request->ip()));
    }

    public function open(Request $request, string $rfqId): JsonResponse
    {
        return $this->runMutation($request, $rfqId, fn (Tenant $t, Branch $b, User $u, PurchaseRfq $rfq): array => $this->manageRfq->open($t, $u, $rfq, $request->ip()));
    }

    public function cancel(Request $request, string $rfqId): JsonResponse
    {
        return $this->runMutation($request, $rfqId, fn (Tenant $t, Branch $b, User $u, PurchaseRfq $rfq): array => $this->manageRfq->cancel($t, $u, $rfq, $request->ip()));
    }

    public function recordQuote(RecordRfqVendorQuoteRequest $request, string $rfqId): JsonResponse
    {
        return $this->runMutation($request, $rfqId, fn (Tenant $t, Branch $b, User $u, PurchaseRfq $rfq): array => $this->manageRfq->recordQuote($t, $u, $rfq, $request->validated(), $request->ip()));
    }

    public function award(AwardPurchaseRfqRequest $request, string $rfqId): JsonResponse
    {
        $key = $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null;

        return $this->runMutation($request, $rfqId, fn (Tenant $t, Branch $b, User $u, PurchaseRfq $rfq): array => $this->manageRfq->award($t, $b, $u, $rfq, $request->validated(), $key, $request->ip()), fn (array $r, Tenant $t): array => ['purchase_order' => $this->poResource->formatMutationOrder($r['po'], $t)]);
    }

    /** @param callable(Tenant, Branch, User, PurchaseRfq): array<string, mixed> $action @param null|callable(array<string, mixed>, Tenant): array<string, mixed> $extraFields */
    private function runMutation(Request $request, string $rfqId, callable $action, ?callable $extraFields = null): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->lookup->authorizeAndFindRfq($tenant, $actor, $rfqId, ['purchasing.create_po'], true, true);
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'purchase_rfq', $rfqId);
        }
        $result = $action($tenant, $resolved['branch'], $actor, $resolved['rfq']);
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_rfq', $resolved['rfq']->id);
        }
        $payload = ['data' => $this->resource->formatMutationRfq($result['rfq'], $tenant)];

        return response()->json($extraFields !== null ? array_merge($payload, $extraFields($result, $tenant)) : $payload);
    }

    /** @return array{0: Tenant, 1: ?Branch}|JsonResponse */
    private function authorizeList(Request $request): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);

        return ! $auth['ok'] ? $this->respondFailure($auth, $request, $actor, 'purchase_rfq') : [$tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null];
    }
}
