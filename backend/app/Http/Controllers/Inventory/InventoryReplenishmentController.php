<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Actions\Inventory\CreateDraftPrFromReorderAction;
use App\Actions\Inventory\CreateDraftTransferFromReorderAction;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Services\Inventory\InventoryExportCsvGenerator;
use App\Services\Inventory\InventoryReplenishmentService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class InventoryReplenishmentController extends Controller
{
    private const VIEW_PERMISSIONS = ['inventory.view', 'inventory.manage_products', 'inventory.stock_opname'];

    private const PR_PERMISSIONS = ['purchasing.create_po', 'inventory.manage_products', 'inventory.stock_opname'];

    private const TRANSFER_PERMISSIONS = ['inventory.branch_transfer'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly InventoryReplenishmentService $replenishment,
        private readonly CreateDraftPrFromReorderAction $createDraftPr,
        private readonly CreateDraftTransferFromReorderAction $createDraftTransfer,
        private readonly InventoryExportCsvGenerator $csvGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'inventory_replenishment');
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'] instanceof Branch ? $auth['branch'] : null;

        return response()->json($this->replenishment->list($tenant, $branch, [
            'status' => $request->query('status'),
            'q' => $request->query('q'),
            'page' => (int) $request->query('page', 1),
            'per_page' => (int) $request->query('per_page', 25),
        ]));
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: [...self::VIEW_PERMISSIONS, 'inventory.export'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'inventory_replenishment');
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'] instanceof Branch ? $auth['branch'] : null;
        $payload = $this->replenishment->list($tenant, $branch, [
            'status' => $request->query('status'),
            'q' => $request->query('q'),
            'page' => 1,
            'per_page' => 5000,
        ]);

        return $this->csvGenerator->replenishmentResponse($payload['data'], $branch);
    }

    public function createDraftPr(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'priority' => ['nullable', 'string', 'in:LOW,NORMAL,HIGH,URGENT'],
            'needed_by_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.product_id' => ['required', 'uuid'],
            'items.*.qty' => ['required', 'numeric', 'gt:0'],
            'items.*.preferred_supplier_id' => ['nullable', 'uuid'],
        ]);

        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::PR_PERMISSIONS,
            requestedBranchId: isset($validated['branch_id']) ? (string) $validated['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_requisition');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->createDraftPr->execute($tenant, $branch, $actor, $validated, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_requisition');
        }

        return response()->json([
            'data' => [
                'id' => $result['requisition']->id,
                'pr_number' => $result['requisition']->pr_number,
                'status' => $result['requisition']->status,
            ],
        ], Response::HTTP_CREATED);
    }

    public function createDraftTransfer(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'source_branch_id' => ['required', 'uuid'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.product_id' => ['required', 'uuid'],
            'items.*.qty' => ['required', 'numeric', 'gt:0'],
        ]);

        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::TRANSFER_PERMISSIONS,
            requestedBranchId: isset($validated['branch_id']) ? (string) $validated['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'branch_transfer');
        }

        /** @var Branch $destinationBranch */
        $destinationBranch = $auth['branch'];
        $result = $this->createDraftTransfer->execute($tenant, $destinationBranch, $actor, $validated, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'branch_transfer');
        }

        return response()->json([
            'data' => [
                'id' => $result['transfer']->id,
                'transfer_number' => $result['transfer']->transfer_number,
                'status' => $result['transfer']->status,
            ],
        ], Response::HTTP_CREATED);
    }
}
