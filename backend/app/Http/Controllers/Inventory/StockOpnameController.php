<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Actions\Inventory\ManageStockOpnameAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\StoreOpnameLinesRequest;
use App\Http\Requests\Inventory\StoreStockOpnameRequest;
use App\Http\Resources\Inventory\StockOpnameResource;
use App\Models\Branch;
use App\Models\StockOpname;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\InventoryExportCsvGenerator;
use App\Services\Inventory\StockOpnamePdfGenerator;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class StockOpnameController extends Controller
{
    private const LIST_PERMISSIONS = ['inventory.view', 'inventory.stock_opname'];

    private const DETAIL_PERMISSIONS = ['inventory.view', 'inventory.stock_opname', 'inventory.reconcile_offline'];

    private const MUTATE_PERMISSIONS = ['inventory.stock_opname'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageStockOpnameAction $manageOpname,
        private readonly StockOpnameResource $resource,
        private readonly InventoryExportCsvGenerator $csvGenerator,
        private readonly StockOpnamePdfGenerator $pdfGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $ctx = $this->authorizeList($request);

        return $ctx instanceof JsonResponse ? $ctx : response()->json($this->resource->indexPayload($ctx[0], $ctx[1]));
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        $ctx = $this->authorizeList($request);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }
        [$tenant, $branch] = $ctx;

        return $this->csvGenerator->opnamesResponse($this->resource->exportRows($request, $tenant, $branch), $branch);
    }

    public function show(Request $request, string $opnameId): JsonResponse
    {
        $resolved = $this->authorizeShow($request, $opnameId, StockOpnameResource::detailRelations());
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        return response()->json($this->resource->detailPayload($resolved['opname'], $resolved['actor']));
    }

    public function downloadPdf(Request $request, string $opnameId): HttpResponse|JsonResponse
    {
        $resolved = $this->authorizeShow($request, $opnameId, ['branch.businessUnit', 'creator', 'approver', 'lines.product']);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $bytes = $this->pdfGenerator->generate($resolved['tenant'], $resolved['opname']);
        $filename = A4PdfHelper::sanitizePdfFilename((string) $resolved['opname']->opname_number, 'stock-opname');

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    /** @return array{0: Tenant, 1: ?Branch}|JsonResponse */
    private function authorizeList(Request $request): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::LIST_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_opname');
        }

        return [$tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null];
    }

    /**
     * @param  list<string>  $relations
     * @return array{tenant: Tenant, actor: User, opname: StockOpname}|JsonResponse
     */
    private function authorizeShow(Request $request, string $opnameId, array $relations): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $opname = $this->findOpname($tenant, $opnameId, $relations);
        if (! $opname instanceof StockOpname) {
            return $this->opnameNotFound();
        }

        $actor->loadMissing('roles');
        $requestedBranchId = $actor->isTenantAdmin() ? null : $opname->branch_id;

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::DETAIL_PERMISSIONS,
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_opname', $opname->id);
        }

        return ['tenant' => $tenant, 'actor' => $actor, 'opname' => $opname];
    }

    public function store(StoreStockOpnameRequest $request): JsonResponse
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
            return $this->respondFailure($auth, $request, $actor, 'stock_opname');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $opname = $this->manageOpname->start($tenant, $branch, $actor, $data['notes'] ?? null, $request->ip());

        return response()->json(['data' => $opname], Response::HTTP_CREATED);
    }

    public function recordLines(StoreOpnameLinesRequest $request, string $opnameId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $opname = $this->findOpname($tenant, $opnameId);
        if (! $opname instanceof StockOpname) {
            return $this->opnameNotFound();
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MUTATE_PERMISSIONS,
            requestedBranchId: $opname->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_opname', $opname->id);
        }

        $result = $this->manageOpname->recordLines($tenant, $actor, $opname, $request->validated()['lines'], $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'stock_opname', $opname->id);
        }

        return response()->json(['data' => $result['opname']]);
    }

    public function submit(Request $request, string $opnameId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $opname = $this->findOpname($tenant, $opnameId);
        if (! $opname instanceof StockOpname) {
            return $this->opnameNotFound();
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MUTATE_PERMISSIONS,
            requestedBranchId: $opname->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_opname', $opname->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageOpname->submit($tenant, $branch, $actor, $opname, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'stock_opname', $opname->id);
        }

        return response()->json([
            'data' => $result['opname'],
            'approval_item_id' => $result['approval_item']->id,
        ]);
    }

    public function cancel(Request $request, string $opnameId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $opname = $this->findOpname($tenant, $opnameId);
        if (! $opname instanceof StockOpname) {
            return $this->opnameNotFound();
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MUTATE_PERMISSIONS,
            requestedBranchId: $opname->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'stock_opname', $opname->id);
        }

        $result = $this->manageOpname->cancel($tenant, $actor, $opname, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'stock_opname', $opname->id);
        }

        return response()->json(['data' => $result['opname']]);
    }

    /** @param list<string> $with */
    private function findOpname(Tenant $tenant, string $opnameId, array $with = []): ?StockOpname
    {
        if (! Uuid::isValid($opnameId)) {
            return null;
        }

        return StockOpname::query()
            ->when($with !== [], static fn ($query) => $query->with($with))
            ->where('tenant_id', $tenant->id)
            ->find($opnameId);
    }

    private function opnameNotFound(): JsonResponse
    {
        return response()->json(['error' => 'OPNAME_NOT_FOUND', 'message' => 'Stock opname not found.'], Response::HTTP_NOT_FOUND);
    }
}
