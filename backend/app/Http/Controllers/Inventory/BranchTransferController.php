<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Actions\Inventory\CreateBranchTransferAction;
use App\Actions\Inventory\DispatchBranchTransferAction;
use App\Actions\Inventory\ReceiveBranchTransferAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\ReceiveBranchTransferRequest;
use App\Http\Requests\Inventory\StoreBranchTransferRequest;
use App\Http\Resources\Inventory\BranchTransferResource;
use App\Models\Branch;
use App\Models\BranchTransfer;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Inventory\BranchTransferPdfGenerator;
use App\Services\Inventory\InventoryExportCsvGenerator;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class BranchTransferController extends Controller
{
    private const LIST_PERMISSIONS = ['inventory.view', 'inventory.branch_transfer'];

    private const DETAIL_PERMISSIONS = ['inventory.view', 'inventory.branch_transfer', 'inventory.dispatch_outbound', 'inventory.receive_stock'];

    private const CREATE_PERMISSIONS = ['inventory.branch_transfer'];

    private const DISPATCH_PERMISSIONS = ['inventory.branch_transfer', 'inventory.dispatch_outbound'];

    private const RECEIVE_PERMISSIONS = ['inventory.branch_transfer', 'inventory.receive_stock'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly CreateBranchTransferAction $createTransfer,
        private readonly DispatchBranchTransferAction $dispatchTransfer,
        private readonly ReceiveBranchTransferAction $receiveTransfer,
        private readonly BranchTransferResource $resource,
        private readonly InventoryExportCsvGenerator $csvGenerator,
        private readonly BranchTransferPdfGenerator $pdfGenerator,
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

        return $this->csvGenerator->transfersResponse($this->resource->exportRows($request, $tenant, $branch), $branch);
    }

    public function show(Request $request, string $transferId): JsonResponse
    {
        $resolved = $this->authorizeShow($request, $transferId, BranchTransferResource::detailRelations());
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        return response()->json($this->resource->detailPayload($resolved['transfer'], $resolved['actor']));
    }

    public function downloadPdf(Request $request, string $transferId): HttpResponse|JsonResponse
    {
        $resolved = $this->authorizeShow($request, $transferId, ['originBranch.businessUnit', 'destinationBranch.businessUnit', 'creator', 'dispatcher', 'receiver', 'resolver', 'lines.product']);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $bytes = $this->pdfGenerator->generate($resolved['tenant'], $resolved['transfer']);
        $filename = A4PdfHelper::sanitizePdfFilename((string) $resolved['transfer']->transfer_number, 'branch-transfer');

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
            return $this->respondFailure($auth, $request, $actor, 'branch_transfer');
        }

        return [$tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null];
    }

    /**
     * @param  list<string>  $relations
     * @return array{tenant: Tenant, actor: User, transfer: BranchTransfer}|JsonResponse
     */
    private function authorizeShow(Request $request, string $transferId, array $relations): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $transfer = $this->findTransfer($tenant, $transferId, $relations);
        if (! $transfer instanceof BranchTransfer) {
            return $this->transferNotFound();
        }

        $actor->loadMissing('roles');
        $requestedBranchId = null;
        if (! $actor->isTenantAdmin()) {
            $requestedBranchId = $actor->branch_id === $transfer->destination_branch_id
                ? $transfer->destination_branch_id
                : $transfer->origin_branch_id;
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::DETAIL_PERMISSIONS,
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'branch_transfer', $transfer->id);
        }

        return ['tenant' => $tenant, 'actor' => $actor, 'transfer' => $transfer];
    }

    public function store(StoreBranchTransferRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::CREATE_PERMISSIONS,
            requestedBranchId: isset($data['origin_branch_id']) ? (string) $data['origin_branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'branch_transfer');
        }

        /** @var Branch $originBranch */
        $originBranch = $auth['branch'];
        $result = $this->createTransfer->execute($tenant, $originBranch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'branch_transfer');
        }

        return response()->json(['data' => $result['transfer']], Response::HTTP_CREATED);
    }

    public function dispatch(Request $request, string $transferId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $transfer = $this->findTransfer($tenant, $transferId);
        if (! $transfer instanceof BranchTransfer) {
            return $this->transferNotFound();
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::DISPATCH_PERMISSIONS,
            requestedBranchId: $transfer->origin_branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'branch_transfer', $transfer->id);
        }

        $result = $this->dispatchTransfer->execute($tenant, $actor, $transfer, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'branch_transfer', $transfer->id);
        }

        return response()->json(['data' => $result['transfer']]);
    }

    public function receive(ReceiveBranchTransferRequest $request, string $transferId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $transfer = $this->findTransfer($tenant, $transferId);
        if (! $transfer instanceof BranchTransfer) {
            return $this->transferNotFound();
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::RECEIVE_PERMISSIONS,
            requestedBranchId: $transfer->destination_branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'branch_transfer', $transfer->id);
        }

        $result = $this->receiveTransfer->execute($tenant, $actor, $transfer, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'branch_transfer', $transfer->id);
        }

        return response()->json(['data' => $result['transfer']]);
    }

    /** @param list<string> $with */
    private function findTransfer(Tenant $tenant, string $transferId, array $with = []): ?BranchTransfer
    {
        if (! Uuid::isValid($transferId)) {
            return null;
        }

        return BranchTransfer::query()
            ->when($with !== [], static fn ($query) => $query->with($with))
            ->where('tenant_id', $tenant->id)
            ->find($transferId);
    }

    private function transferNotFound(): JsonResponse
    {
        return response()->json(['error' => 'TRANSFER_NOT_FOUND', 'message' => 'Branch transfer not found.'], Response::HTTP_NOT_FOUND);
    }
}
