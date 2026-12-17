<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Actions\Inventory\ManageStockAdjustmentAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\StoreStockAdjustmentRequest;
use App\Http\Requests\Inventory\UpdateStockAdjustmentRequest;
use App\Http\Resources\Inventory\StockAdjustmentResource;
use App\Models\Branch;
use App\Models\StockAdjustment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\InventoryExportCsvGenerator;
use App\Services\Inventory\StockAdjustmentPdfGenerator;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class StockAdjustmentController extends Controller
{
    private const LIST_PERMISSIONS = ['inventory.view', 'inventory.stock_opname', 'inventory.manage_products'];

    private const MUTATE_PERMISSIONS = ['inventory.stock_opname', 'inventory.manage_products'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageStockAdjustmentAction $manageAdjustment,
        private readonly StockAdjustmentResource $resource,
        private readonly InventoryExportCsvGenerator $csvGenerator,
        private readonly StockAdjustmentPdfGenerator $pdfGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $ctx = $this->authorizeList($request, self::LIST_PERMISSIONS);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        return response()->json($this->resource->indexPayload($request, $ctx[0], $ctx[1]));
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        $ctx = $this->authorizeList($request, [...self::LIST_PERMISSIONS, 'inventory.export']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }
        [$tenant, $branch] = $ctx;

        return $this->csvGenerator->adjustmentsResponse($this->resource->exportRows($request, $tenant, $branch), $branch);
    }

    public function show(Request $request, string $adjustmentId): JsonResponse
    {
        $resolved = $this->authorizeShow($request, $adjustmentId, StockAdjustmentResource::detailRelations());
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        return response()->json($this->resource->detailPayload($resolved['adjustment'], $resolved['actor']));
    }

    public function downloadPdf(Request $request, string $adjustmentId): HttpResponse|JsonResponse
    {
        $resolved = $this->authorizeShow($request, $adjustmentId, ['branch.businessUnit', 'creator', 'approver', 'lines.product']);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $bytes = $this->pdfGenerator->generate($resolved['tenant'], $resolved['adjustment']);
        $filename = A4PdfHelper::sanitizePdfFilename((string) $resolved['adjustment']->adjustment_number, 'stock-adjustment');

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function store(StoreStockAdjustmentRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MUTATE_PERMISSIONS,
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_adjustment');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageAdjustment->createDraft($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'stock_adjustment');
        }

        return response()->json([
            'data' => $this->resource->formatAdjustment($result['adjustment'], true, $actor),
        ], Response::HTTP_CREATED);
    }

    public function update(UpdateStockAdjustmentRequest $request, string $adjustmentId): JsonResponse
    {
        $resolved = $this->authorizeMutationTarget($request, $adjustmentId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $result = $this->manageAdjustment->updateDraft(
            $resolved['tenant'],
            $resolved['actor'],
            $resolved['adjustment'],
            $request->validated(),
            $request->ip(),
        );

        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $resolved['actor'], 'stock_adjustment', $resolved['adjustment']->id);
        }

        return response()->json([
            'data' => $this->resource->formatAdjustment($result['adjustment'], true, $resolved['actor']),
        ]);
    }

    public function submit(Request $request, string $adjustmentId): JsonResponse
    {
        $resolved = $this->authorizeMutationTarget($request, $adjustmentId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $result = $this->manageAdjustment->submit(
            $resolved['tenant'],
            $resolved['branch'],
            $resolved['actor'],
            $resolved['adjustment'],
            $request->ip(),
        );

        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $resolved['actor'], 'stock_adjustment', $resolved['adjustment']->id);
        }

        return response()->json([
            'data' => $this->resource->formatAdjustment($result['adjustment'], true, $resolved['actor']),
            'approval_item_id' => $result['approval_item']->id,
        ]);
    }

    public function cancel(Request $request, string $adjustmentId): JsonResponse
    {
        $resolved = $this->authorizeMutationTarget($request, $adjustmentId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $result = $this->manageAdjustment->cancel(
            $resolved['tenant'],
            $resolved['actor'],
            $resolved['adjustment'],
            $request->ip(),
        );

        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $resolved['actor'], 'stock_adjustment', $resolved['adjustment']->id);
        }

        return response()->json([
            'data' => $this->resource->formatAdjustment($result['adjustment'], true, $resolved['actor']),
        ]);
    }

    /**
     * @param  list<string>  $permissions
     * @return array{0: Tenant, 1: ?Branch}|JsonResponse
     */
    private function authorizeList(Request $request, array $permissions): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $permissions,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_adjustment');
        }

        return [$tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null];
    }

    /**
     * @param  list<string>  $relations
     * @return array{tenant: Tenant, actor: User, adjustment: StockAdjustment}|JsonResponse
     */
    private function authorizeShow(Request $request, string $adjustmentId, array $relations): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $adjustment = $this->findAdjustment($tenant, $adjustmentId, $relations);
        if (! $adjustment instanceof StockAdjustment) {
            return $this->notFoundResponse();
        }

        $actor->loadMissing('roles');
        $requestedBranchId = $actor->isTenantAdmin() ? null : $adjustment->branch_id;

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::LIST_PERMISSIONS,
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_adjustment', $adjustment->id);
        }

        return ['tenant' => $tenant, 'actor' => $actor, 'adjustment' => $adjustment];
    }

    /**
     * @return array{tenant: Tenant, actor: User, branch: Branch, adjustment: StockAdjustment}|JsonResponse
     */
    private function authorizeMutationTarget(Request $request, string $adjustmentId): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $adjustment = $this->findAdjustment($tenant, $adjustmentId);
        if (! $adjustment instanceof StockAdjustment) {
            return $this->notFoundResponse();
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MUTATE_PERMISSIONS,
            requestedBranchId: $adjustment->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_adjustment', $adjustment->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];

        return [
            'tenant' => $tenant,
            'actor' => $actor,
            'branch' => $branch,
            'adjustment' => $adjustment,
        ];
    }

    /** @param list<string> $relations */
    private function findAdjustment(Tenant $tenant, string $adjustmentId, array $relations = []): ?StockAdjustment
    {
        if (! Uuid::isValid($adjustmentId)) {
            return null;
        }

        return StockAdjustment::query()
            ->when($relations !== [], static fn ($q) => $q->with($relations))
            ->where('tenant_id', $tenant->id)
            ->find($adjustmentId);
    }

    private function notFoundResponse(): JsonResponse
    {
        return response()->json([
            'error' => 'STOCK_ADJUSTMENT_NOT_FOUND',
            'message' => 'Stock adjustment was not found.',
        ], Response::HTTP_NOT_FOUND);
    }
}
