<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\ManagePurchaseOrderAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\StorePurchaseOrderRequest;
use App\Http\Requests\Purchasing\UpdatePurchaseOrderRequest;
use App\Http\Resources\Purchasing\PurchaseOrderResource;
use App\Models\Branch;
use App\Models\PurchaseOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Purchasing\PurchasingExportCsvGenerator;
use App\Services\Purchasing\PurchasingScopedDocumentLookup;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class PurchaseOrderController extends Controller
{
    private const VIEW_PERMISSIONS = ['purchasing.view', 'purchasing.create_po', 'purchasing.receive_grn', 'purchasing.verify_3way'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManagePurchaseOrderAction $managePo,
        private readonly PurchaseOrderResource $resource,
        private readonly PurchasingScopedDocumentLookup $documentLookup,
        private readonly PurchasingExportCsvGenerator $csvGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $ctx = $this->authorizeList($request);

        return $ctx instanceof JsonResponse ? $ctx : response()->json($this->resource->indexPayload($request, $ctx[0], $ctx[1]));
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        $ctx = $this->authorizeList($request);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }
        [$tenant, $branch] = $ctx;

        return $this->csvGenerator->ordersResponse($this->resource->exportRows($request, $tenant, $branch), $branch);
    }

    public function show(Request $request, string $poId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->documentLookup->authorizeAndFindPurchaseOrder($tenant, $actor, $poId, self::VIEW_PERMISSIONS, false, false, PurchaseOrderResource::relations());
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'purchase_order', $poId);
        }

        return response()->json($this->resource->detailPayload($resolved['po'], $tenant, $actor));
    }

    public function store(StorePurchaseOrderRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $auth = $this->accessGuard->authorize($tenant, $actor, ['purchasing.create_po'], isset($data['branch_id']) ? (string) $data['branch_id'] : null, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $idempotencyKey = $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null;
        $result = $this->managePo->create($tenant, $branch, $actor, $data, $idempotencyKey, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_order');
        }

        return response()->json(['data' => $this->resource->formatMutationOrder($result['po'], $tenant)], Response::HTTP_CREATED);
    }

    public function update(UpdatePurchaseOrderRequest $request, string $poId): JsonResponse
    {
        return $this->runOrderMutation($request, $poId, fn (Tenant $t, Branch $b, User $u, PurchaseOrder $po): array => $this->managePo->updateDraft($t, $u, $po, $request->validated(), $request->ip()));
    }

    public function submit(Request $request, string $poId): JsonResponse
    {
        return $this->runOrderMutation($request, $poId, fn (Tenant $t, Branch $b, User $u, PurchaseOrder $po): array => $this->managePo->submit($t, $b, $u, $po, $request->ip()), static fn (array $r): array => ['approval_item_id' => $r['approval_item']->id]);
    }

    public function cancel(Request $request, string $poId): JsonResponse
    {
        return $this->runOrderMutation($request, $poId, fn (Tenant $t, Branch $b, User $u, PurchaseOrder $po): array => $this->managePo->cancel($t, $u, $po, $request->ip()));
    }

    public function close(Request $request, string $poId): JsonResponse
    {
        return $this->runOrderMutation($request, $poId, fn (Tenant $t, Branch $b, User $u, PurchaseOrder $po): array => $this->managePo->close($t, $u, $po, $request->ip()));
    }

    /**
     * @param  callable(Tenant, Branch, User, PurchaseOrder): array<string, mixed>  $action
     * @param  null|callable(array<string, mixed>): array<string, mixed>  $extraFields
     */
    private function runOrderMutation(Request $request, string $poId, callable $action, ?callable $extraFields = null): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $resolved = $this->documentLookup->authorizeAndFindPurchaseOrder($tenant, $actor, $poId, ['purchasing.create_po'], true, true);
        if (! $resolved['ok']) {
            return $this->respondFailure($resolved, $request, $actor, 'purchase_order', $poId);
        }

        /** @var Branch $branch */
        $branch = $resolved['branch'];
        $result = $action($tenant, $branch, $actor, $resolved['po']);
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_order', $resolved['po']->id);
        }

        $payload = ['data' => $this->resource->formatMutationOrder($result['po'], $tenant)];
        if ($extraFields !== null) {
            $payload = array_merge($payload, $extraFields($result));
        }

        return response()->json($payload);
    }

    /** @return array{0: Tenant, 1: ?Branch}|JsonResponse */
    private function authorizeList(Request $request): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order');
        }

        return [$tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null];
    }
}
