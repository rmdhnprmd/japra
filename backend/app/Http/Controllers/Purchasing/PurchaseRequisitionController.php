<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\ManagePurchaseRequisitionAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\ConvertPurchaseRequisitionToPoRequest;
use App\Http\Requests\Purchasing\StorePurchaseRequisitionRequest;
use App\Http\Requests\Purchasing\UpdatePurchaseRequisitionRequest;
use App\Http\Resources\Purchasing\PurchaseOrderResource;
use App\Http\Resources\Purchasing\PurchaseRequisitionResource;
use App\Models\Branch;
use App\Models\PurchaseRequisition;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Purchasing\PurchaseRequisitionPdfGenerator;
use App\Services\Purchasing\PurchasingRequisitionRfqCsvGenerator;
use App\Services\Purchasing\PurchasingRequisitionRfqLookup;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class PurchaseRequisitionController extends Controller
{
    private const VIEW_PERMISSIONS = ['purchasing.view', 'purchasing.create_po', 'purchasing.receive_grn', 'purchasing.verify_3way'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly PurchasingRequisitionRfqLookup $lookup,
        private readonly ManagePurchaseRequisitionAction $managePr,
        private readonly PurchaseRequisitionResource $resource,
        private readonly PurchaseOrderResource $poResource,
        private readonly PurchaseRequisitionPdfGenerator $pdfGenerator,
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

        return $ctx instanceof JsonResponse ? $ctx : $this->csvGenerator->requisitionsResponse($this->resource->exportRows($request, $ctx[0], $ctx[1]), $ctx[1]);
    }

    public function show(Request $request, string $prId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->lookup->authorizeAndFindRequisition($tenant, $actor, $prId, self::VIEW_PERMISSIONS, false, false, PurchaseRequisitionResource::relations());

        return ! $resolved['ok']
            ? $this->respondFailure($resolved, $request, $actor, 'purchase_requisition', $prId)
            : response()->json($this->resource->detailPayload($resolved['requisition'], $tenant, $actor));
    }

    public function downloadPdf(Request $request, string $prId): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->lookup->authorizeAndFindRequisition($tenant, $actor, $prId, self::VIEW_PERMISSIONS, false);
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'purchase_requisition', $prId);
        }

        return response($this->pdfGenerator->generate($tenant, $resolved['requisition']), Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.A4PdfHelper::sanitizePdfFilename((string) $resolved['requisition']->pr_number, 'purchase-requisition').'"',
        ]);
    }

    public function store(StorePurchaseRequisitionRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $auth = $this->accessGuard->authorize($tenant, $actor, ['purchasing.create_po'], isset($data['branch_id']) ? (string) $data['branch_id'] : null, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_requisition');
        }
        $result = $this->managePr->create($tenant, $auth['branch'], $actor, $data, $request->ip());

        return $result['ok']
            ? response()->json(['data' => $this->resource->formatMutationRequisition($result['requisition'], $tenant)], Response::HTTP_CREATED)
            : $this->respondFailure($result, $request, $actor, 'purchase_requisition');
    }

    public function update(UpdatePurchaseRequisitionRequest $request, string $prId): JsonResponse
    {
        return $this->runMutation($request, $prId, fn (Tenant $t, Branch $b, User $u, PurchaseRequisition $pr): array => $this->managePr->updateDraft($t, $u, $pr, $request->validated(), $request->ip()));
    }

    public function submit(Request $request, string $prId): JsonResponse
    {
        return $this->runMutation($request, $prId, fn (Tenant $t, Branch $b, User $u, PurchaseRequisition $pr): array => $this->managePr->submit($t, $b, $u, $pr, $request->ip()), static fn (array $r): array => ['approval_item_id' => $r['approval_item']->id]);
    }

    public function cancel(Request $request, string $prId): JsonResponse
    {
        return $this->runMutation($request, $prId, fn (Tenant $t, Branch $b, User $u, PurchaseRequisition $pr): array => $this->managePr->cancel($t, $u, $pr, $request->ip()));
    }

    public function convertToPo(ConvertPurchaseRequisitionToPoRequest $request, string $prId): JsonResponse
    {
        $key = $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null;

        return $this->runMutation($request, $prId, fn (Tenant $t, Branch $b, User $u, PurchaseRequisition $pr): array => $this->managePr->convertToPo($t, $b, $u, $pr, $request->validated(), $key, $request->ip()), fn (array $r, Tenant $t): array => ['purchase_order' => $this->poResource->formatMutationOrder($r['po'], $t)]);
    }

    /** @param callable(Tenant, Branch, User, PurchaseRequisition): array<string, mixed> $action @param null|callable(array<string, mixed>, Tenant): array<string, mixed> $extraFields */
    private function runMutation(Request $request, string $prId, callable $action, ?callable $extraFields = null): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->lookup->authorizeAndFindRequisition($tenant, $actor, $prId, ['purchasing.create_po'], true, true);
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'purchase_requisition', $prId);
        }
        $result = $action($tenant, $resolved['branch'], $actor, $resolved['requisition']);
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_requisition', $resolved['requisition']->id);
        }
        $payload = ['data' => $this->resource->formatMutationRequisition($result['requisition'], $tenant)];

        return response()->json($extraFields !== null ? array_merge($payload, $extraFields($result, $tenant)) : $payload);
    }

    /** @return array{0: Tenant, 1: ?Branch}|JsonResponse */
    private function authorizeList(Request $request): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);

        return ! $auth['ok'] ? $this->respondFailure($auth, $request, $actor, 'purchase_requisition') : [$tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null];
    }
}
