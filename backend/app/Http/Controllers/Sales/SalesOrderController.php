<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\ManageSalesOrderAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\StoreSalesOrderRequest;
use App\Http\Requests\Sales\SubmitSalesOrderRequest;
use App\Http\Requests\Sales\UpdateSalesOrderRequest;
use App\Http\Resources\Sales\SalesOrderResource;
use App\Models\Branch;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\SalesExportCsvGenerator;
use App\Services\Sales\SalesOrderPdfGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class SalesOrderController extends Controller
{
    private const VIEW_PERMISSIONS = ['sales.view', 'sales.create_order', 'sales.create_invoice', 'inventory.dispatch_outbound'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageSalesOrderAction $manageSo,
        private readonly SalesOrderResource $resource,
        private readonly SalesOrderPdfGenerator $pdfGenerator,
        private readonly SalesExportCsvGenerator $csvGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);

        return $auth['ok'] ? $this->resource->indexResponse($request, $tenant, $auth['branch']) : $this->respondFailure($auth, $request, $actor, 'sales_order');
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_order');
        }
        $branch = $auth['branch'] instanceof Branch ? $auth['branch'] : null;

        return $this->csvGenerator->ordersResponse($this->resource->exportRows($request, $tenant, $branch), $branch);
    }

    public function show(Request $request, string $soId): JsonResponse
    {
        $resolved = $this->findAndAuthorizeOrder($request, $soId, self::VIEW_PERMISSIONS, false, SalesOrderResource::relations());

        return $resolved instanceof JsonResponse ? $resolved : response()->json($this->resource->detailPayload($resolved[2], $resolved[1], $resolved[0]));
    }

    public function store(StoreSalesOrderRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $auth = $this->accessGuard->authorize($tenant, $actor, ['sales.create_order'], isset($data['branch_id']) ? (string) $data['branch_id'] : null, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_order');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $idempotencyKey = $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null;
        $result = $this->manageSo->create($tenant, $branch, $actor, $data, $idempotencyKey, $request->ip());

        return $result['ok']
            ? response()->json(['data' => $this->resource->formatMutationOrder($result['order'], $tenant)], Response::HTTP_CREATED)
            : $this->respondFailure($result, $request, $actor, 'sales_order');
    }

    public function update(UpdateSalesOrderRequest $request, string $soId): JsonResponse
    {
        return $this->runOrderMutation($request, $soId, fn (Tenant $t, ?Branch $b, User $u, SalesOrder $so): array => $this->manageSo->updateDraft($t, $u, $so, $request->validated(), $request->ip()));
    }

    public function submit(SubmitSalesOrderRequest $request, string $soId): JsonResponse
    {
        return $this->runOrderMutation($request, $soId, fn (Tenant $t, ?Branch $b, User $u, SalesOrder $so): array => $this->manageSo->submit($t, $b ?? Branch::query()->where('tenant_id', $t->id)->findOrFail($so->branch_id), $u, $so, $request->validated(), $request->ip()), static fn (array $r): array => ['approval_item_id' => $r['approval_item_id']]);
    }

    public function cancel(Request $request, string $soId): JsonResponse
    {
        return $this->runOrderMutation($request, $soId, fn (Tenant $t, ?Branch $b, User $u, SalesOrder $so): array => $this->manageSo->cancel($t, $u, $so, $request->ip()));
    }

    public function downloadPdf(Request $request, string $soId): HttpResponse|JsonResponse
    {
        $resolved = $this->findAndAuthorizeOrder($request, $soId, self::VIEW_PERMISSIONS, false);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [, $tenant, $so] = $resolved;

        $bytes = $this->pdfGenerator->generate($tenant, $so);
        $filename = A4PdfHelper::sanitizePdfFilename($so->so_number, 'sales-order');

        return response($bytes, Response::HTTP_OK, ['Content-Type' => 'application/pdf', 'Content-Disposition' => 'attachment; filename="'.$filename.'"']);
    }

    /**
     * @param  callable(Tenant, ?Branch, User, SalesOrder): array<string, mixed>  $action
     * @param  null|callable(array<string, mixed>): array<string, mixed>  $extraFields
     */
    private function runOrderMutation(Request $request, string $soId, callable $action, ?callable $extraFields = null): JsonResponse
    {
        $resolved = $this->findAndAuthorizeOrder($request, $soId, ['sales.create_order'], true);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$actor, $tenant, $so, $branch] = $resolved;

        $result = $action($tenant, $branch, $actor, $so);
        if (! $result['ok']) {
            return isset($result['details'])
                ? response()->json(['error' => $result['error'], 'message' => $result['message'], 'details' => $result['details']], $result['status'])
                : $this->respondFailure($result, $request, $actor, 'sales_order', $so->id);
        }

        $payload = ['data' => $this->resource->formatMutationOrder($result['order'], $tenant)];

        return response()->json($extraFields !== null ? array_merge($payload, $extraFields($result)) : $payload);
    }

    /**
     * @param  list<string>  $requiredPermissions
     * @param  list<string>  $with
     * @return array{0: User, 1: Tenant, 2: SalesOrder, 3: ?Branch}|JsonResponse
     */
    private function findAndAuthorizeOrder(Request $request, string $soId, array $requiredPermissions, bool $isMutation, array $with = []): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->query('branch_id') ?? $request->input('branch_id');
        $auth = $this->accessGuard->authorize($tenant, $actor, $requiredPermissions, $requestedBranchId ? (string) $requestedBranchId : null, $isMutation, $isMutation && $actor->acting_as_bm_branch_id !== null);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'sales_order', $soId);
        }

        $branch = $auth['branch'];
        $so = SalesOrder::query()->when($with !== [], static fn ($q) => $q->with($with))->where('tenant_id', $tenant->id)->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))->find($soId);
        if (! $so instanceof SalesOrder) {
            return response()->json(['error' => 'SO_NOT_FOUND', 'message' => 'Sales Order not found.'], Response::HTTP_NOT_FOUND);
        }

        return [$actor, $tenant, $so, $branch];
    }
}
