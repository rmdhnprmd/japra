<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Actions\Inventory\CreateBranchTransferAction;
use App\Actions\Inventory\DispatchBranchTransferAction;
use App\Actions\Inventory\ReceiveBranchTransferAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\ReceiveBranchTransferRequest;
use App\Http\Requests\Inventory\StoreBranchTransferRequest;
use App\Models\Branch;
use App\Models\BranchTransfer;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class BranchTransferController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly CreateBranchTransferAction $createTransfer,
        private readonly DispatchBranchTransferAction $dispatchTransfer,
        private readonly ReceiveBranchTransferAction $receiveTransfer,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.view', 'inventory.branch_transfer'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'branch_transfer');
        }

        $branch = $auth['branch'];
        $transfers = BranchTransfer::query()
            ->with([
                'originBranch:id,code,name,business_unit_id',
                'destinationBranch:id,code,name,business_unit_id',
                'creator:id,full_name',
                'dispatcher:id,full_name',
                'receiver:id,full_name',
                'lines.product:id,sku,name,base_uom',
            ])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static function ($q) use ($branch): void {
                $q->where(static function ($sub) use ($branch): void {
                    $sub->where('origin_branch_id', $branch->id)
                        ->orWhere('destination_branch_id', $branch->id);
                });
            })
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        $destinationBranches = Branch::query()
            ->with('businessUnit:id,name,unit_type')
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->orderBy('name')
            ->get()
            ->map(static fn (Branch $b): array => [
                'id' => $b->id,
                'code' => $b->code,
                'name' => $b->name,
                'unit_name' => $b->businessUnit?->name ?? 'Unit',
                'unit_type' => $b->businessUnit?->unit_type,
            ])
            ->values()
            ->all();

        return response()->json([
            'destination_branches' => $destinationBranches,
            'data' => $transfers->map(static fn (BranchTransfer $t): array => [
                'id' => $t->id,
                'transfer_number' => $t->transfer_number,
                'transfer_scope' => $t->transfer_scope,
                'status' => $t->status,
                'origin_branch_id' => $t->origin_branch_id,
                'origin_branch_name' => $t->originBranch?->name,
                'destination_branch_id' => $t->destination_branch_id,
                'destination_branch_name' => $t->destinationBranch?->name,
                'bap_attachment_key' => $t->bap_attachment_key,
                'notes' => $t->notes,
                'shortage_resolution' => $t->shortage_resolution,
                'over_receive_resolution' => $t->over_receive_resolution,
                'resolution_notes' => $t->resolution_notes,
                'dispatched_by_id' => $t->dispatched_by,
                'dispatched_by_name' => $t->dispatcher?->full_name,
                'received_by_name' => $t->receiver?->full_name,
                'dispatched_at' => $t->dispatched_at?->toIso8601String(),
                'received_at' => $t->received_at?->toIso8601String(),
                'created_at' => $t->created_at?->toIso8601String(),
                'lines' => $t->lines->map(static fn ($l): array => [
                    'id' => $l->id,
                    'product_id' => $l->product_id,
                    'sku' => $l->product?->sku,
                    'product_name' => $l->product?->name,
                    'base_uom' => $l->product?->base_uom,
                    'requested_qty' => (float) $l->requested_qty,
                    'dispatched_qty' => (float) $l->dispatched_qty,
                    'received_qty' => (float) $l->received_qty,
                    'unit_cost_snapshot' => (float) $l->unit_cost_snapshot,
                ])->values()->all(),
            ])->values()->all(),
        ]);
    }

    public function store(StoreBranchTransferRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.branch_transfer'],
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
        if (! Uuid::isValid($transferId)) {
            return response()->json(['error' => 'TRANSFER_NOT_FOUND', 'message' => 'Branch transfer not found.'], Response::HTTP_NOT_FOUND);
        }

        $transfer = BranchTransfer::query()->where('tenant_id', $tenant->id)->find($transferId);
        if (! $transfer instanceof BranchTransfer) {
            return response()->json(['error' => 'TRANSFER_NOT_FOUND', 'message' => 'Branch transfer not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.branch_transfer', 'inventory.dispatch_outbound'],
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
        if (! Uuid::isValid($transferId)) {
            return response()->json(['error' => 'TRANSFER_NOT_FOUND', 'message' => 'Branch transfer not found.'], Response::HTTP_NOT_FOUND);
        }

        $transfer = BranchTransfer::query()->where('tenant_id', $tenant->id)->find($transferId);
        if (! $transfer instanceof BranchTransfer) {
            return response()->json(['error' => 'TRANSFER_NOT_FOUND', 'message' => 'Branch transfer not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.branch_transfer', 'inventory.receive_stock'],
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
}
