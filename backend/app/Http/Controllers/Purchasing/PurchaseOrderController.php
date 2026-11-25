<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\ManagePurchaseOrderAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\StorePurchaseOrderRequest;
use App\Http\Requests\Purchasing\UpdatePurchaseOrderRequest;
use App\Models\Branch;
use App\Models\PurchaseOrder;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class PurchaseOrderController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManagePurchaseOrderAction $managePo,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.view', 'purchasing.create_po', 'purchasing.receive_grn', 'purchasing.verify_3way'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order');
        }

        $branch = $auth['branch'];
        $statusFilter = $request->query('status') ? strtoupper((string) $request->query('status')) : null;
        $receivableOnly = filter_var($request->query('receivable_only', false), FILTER_VALIDATE_BOOLEAN);

        $orders = PurchaseOrder::query()
            ->with(['branch:id,code,name', 'supplier:id,code,name', 'creator:id,full_name', 'approver:id,full_name', 'lines.product:id,sku,name,base_uom'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($statusFilter !== null, static fn ($q) => $q->where('status', $statusFilter))
            ->when($receivableOnly, static fn ($q) => $q->whereIn('status', ['APPROVED', 'PARTIALLY_RECEIVED']))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        return response()->json([
            'data' => $orders->map(static fn (PurchaseOrder $po): array => [
                'id' => $po->id,
                'branch_id' => $po->branch_id,
                'branch_name' => $po->branch?->name,
                'supplier_id' => $po->supplier_id,
                'supplier_code' => $po->supplier?->code,
                'supplier_name' => $po->supplier?->name,
                'po_number' => $po->po_number,
                'status' => $po->status,
                'total_amount' => (float) $po->total_amount,
                'expected_delivery_date' => $po->expected_delivery_date?->toDateString(),
                'notes' => $po->notes,
                'created_by' => $po->created_by,
                'created_by_name' => $po->creator?->full_name,
                'approved_by_name' => $po->approver?->full_name,
                'submitted_at' => $po->submitted_at?->toIso8601String(),
                'created_at' => $po->created_at?->toIso8601String(),
                'lines' => $po->lines->map(static fn ($l): array => [
                    'id' => $l->id,
                    'product_id' => $l->product_id,
                    'sku' => $l->product?->sku,
                    'product_name' => $l->product?->name,
                    'uom_name' => $l->uom_name,
                    'conversion_to_base' => (float) $l->conversion_to_base,
                    'ordered_qty' => (float) $l->ordered_qty,
                    'received_qty' => (float) $l->received_qty,
                    'remaining_qty' => max(0.0, round((float) $l->ordered_qty - (float) $l->received_qty, 4)),
                    'unit_price' => (float) $l->unit_price,
                    'tax_rate' => (float) $l->tax_rate,
                    'line_total' => (float) $l->line_total,
                ])->values()->all(),
            ])->values()->all(),
        ]);
    }

    public function store(StorePurchaseOrderRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.create_po'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $po = $this->managePo->create(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            data: $data,
            idempotencyKey: $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null,
            ipAddress: $request->ip(),
        );

        return response()->json(['data' => $po], Response::HTTP_CREATED);
    }

    public function update(UpdatePurchaseOrderRequest $request, string $poId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $po = PurchaseOrder::query()->where('tenant_id', $tenant->id)->find($poId);
        if (! $po instanceof PurchaseOrder) {
            return response()->json(['error' => 'PO_NOT_FOUND', 'message' => 'Purchase Order not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.create_po'],
            requestedBranchId: $po->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order', $po->id);
        }

        $result = $this->managePo->updateDraft($tenant, $actor, $po, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_order', $po->id);
        }

        return response()->json(['data' => $result['po']]);
    }

    public function submit(Request $request, string $poId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $po = PurchaseOrder::query()->where('tenant_id', $tenant->id)->find($poId);
        if (! $po instanceof PurchaseOrder) {
            return response()->json(['error' => 'PO_NOT_FOUND', 'message' => 'Purchase Order not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.create_po'],
            requestedBranchId: $po->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'purchase_order', $po->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->managePo->submit($tenant, $branch, $actor, $po, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'purchase_order', $po->id);
        }

        return response()->json([
            'data' => $result['po'],
            'approval_item_id' => $result['approval_item']->id,
        ]);
    }
}
