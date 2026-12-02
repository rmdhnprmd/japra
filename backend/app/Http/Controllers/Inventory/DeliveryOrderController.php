<?php

declare(strict_types=1);

namespace App\Http\Controllers\Inventory;

use App\Actions\Inventory\DispatchDeliveryOrderAction;
use App\Actions\Sales\ManageCreditNoteAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\DispatchDeliveryOrderRequest;
use App\Http\Requests\Inventory\ReceiveSalesReturnRequest;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\DeliveryOrder;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class DeliveryOrderController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly DispatchDeliveryOrderAction $dispatchAction,
        private readonly ManageCreditNoteAction $creditNoteAction,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.view', 'inventory.dispatch_outbound', 'inventory.receive_stock'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'delivery_order');
        }

        $branch = $auth['branch'];
        $orders = DeliveryOrder::query()
            ->with(['branch:id,code,name', 'salesOrder.customer:id,code,name', 'dispatcher:id,full_name', 'lines.product:id,sku,name,base_uom'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        return response()->json([
            'data' => $orders->map(static fn (DeliveryOrder $do): array => [
                'id' => $do->id,
                'branch_id' => $do->branch_id,
                'branch_name' => $do->branch?->name,
                'sales_order_id' => $do->sales_order_id,
                'so_number' => $do->salesOrder?->so_number,
                'customer_name' => $do->salesOrder?->customer?->name,
                'do_number' => $do->do_number,
                'status' => $do->status,
                'courier_name' => $do->courier_name,
                'tracking_number' => $do->tracking_number,
                'notes' => $do->notes,
                'dispatched_by_name' => $do->dispatcher?->full_name,
                'dispatched_at' => $do->dispatched_at?->toIso8601String(),
                'created_at' => $do->created_at?->toIso8601String(),
                'lines' => $do->lines->map(static fn ($l): array => [
                    'id' => $l->id,
                    'product_id' => $l->product_id,
                    'sku' => $l->product?->sku,
                    'product_name' => $l->product?->name,
                    'uom_name' => $l->uom_name,
                    'requested_qty' => (float) $l->requested_qty,
                    'dispatched_qty' => (float) $l->dispatched_qty,
                    'backorder_qty' => (float) $l->backorder_qty,
                    'unit_cost_snapshot' => (float) $l->unit_cost_snapshot,
                ])->values()->all(),
            ])->values()->all(),
        ]);
    }

    public function dispatch(DispatchDeliveryOrderRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.dispatch_outbound'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'delivery_order');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->dispatchAction->execute(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            data: $data,
            idempotencyKey: $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null,
            ipAddress: $request->ip(),
        );

        if (! $result['ok']) {
            if (isset($result['conflicts'])) {
                return response()->json([
                    'error' => $result['error'],
                    'message' => $result['message'],
                    'conflicts' => $result['conflicts'],
                ], $result['status']);
            }

            return $this->respondFailure($result, $request, $actor, 'delivery_order');
        }

        return response()->json([
            'data' => $result['delivery_order'],
            'cogs_total' => $result['cogs_total'],
        ], Response::HTTP_CREATED);
    }

    public function receiveReturn(ReceiveSalesReturnRequest $request, string $creditNoteId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($creditNoteId)) {
            return response()->json(['error' => 'CN_NOT_FOUND', 'message' => 'Credit Note not found.'], Response::HTTP_NOT_FOUND);
        }

        $cn = CreditNote::query()->where('tenant_id', $tenant->id)->find($creditNoteId);
        if (! $cn instanceof CreditNote) {
            return response()->json(['error' => 'CN_NOT_FOUND', 'message' => 'Credit Note not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['inventory.receive_stock'],
            requestedBranchId: $cn->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'credit_note', $cn->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->creditNoteAction->receiveReturn($tenant, $branch, $actor, $cn, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'credit_note', $cn->id);
        }

        return response()->json(['data' => $result['credit_note']]);
    }
}
