<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\RecordGrnAction;
use App\Actions\Purchasing\ReverseGrnAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\ReverseGrnRequest;
use App\Http\Requests\Purchasing\StoreGrnRequest;
use App\Models\Branch;
use App\Models\GoodsReceivedNote;
use App\Services\Purchasing\PurchasingDocumentTraceService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class GrnController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly RecordGrnAction $recordGrn,
        private readonly ReverseGrnAction $reverseGrn,
        private readonly PurchasingDocumentTraceService $traceService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.receive_grn', 'purchasing.verify_3way', 'inventory.receive_stock', 'inventory.view'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'goods_received_note');
        }

        $branch = $auth['branch'];
        $statusFilter = $request->query('status') ? strtoupper(trim((string) $request->query('status'))) : null;
        if ($statusFilter === 'ALL') {
            $statusFilter = null;
        }

        $grns = GoodsReceivedNote::query()
            ->with($this->grnRelations())
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($statusFilter !== null, static fn ($q) => $q->where('status', $statusFilter))
            ->orderByDesc('received_at')
            ->limit(150)
            ->get();

        return response()->json([
            'data' => $grns->map(fn (GoodsReceivedNote $g): array => $this->formatGrn($g))->values()->all(),
        ]);
    }

    public function show(Request $request, string $grnId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.receive_grn', 'purchasing.verify_3way', 'inventory.receive_stock', 'inventory.view'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'goods_received_note', $grnId);
        }

        $branch = $auth['branch'];
        $grn = GoodsReceivedNote::query()
            ->with($this->grnRelations())
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->find($grnId);

        if (! $grn instanceof GoodsReceivedNote) {
            return response()->json(['error' => 'GRN_NOT_FOUND', 'message' => 'Goods Received Note not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json([
            'data' => [
                ...$this->formatGrn($grn),
                'trace' => $this->traceService->forGrn($grn, $actor),
            ],
        ]);
    }

    /** @return list<string> */
    private function grnRelations(): array
    {
        return [
            'branch:id,code,name',
            'purchaseOrder:id,tenant_id,branch_id,supplier_id,po_number,status,total_amount,created_by,approved_by,submitted_at,approved_at,created_at',
            'purchaseOrder.supplier:id,name',
            'receiver:id,full_name',
            'reverser:id,full_name',
            'lines.product:id,sku,name,base_uom',
        ];
    }

    /** @return array<string, mixed> */
    private function formatGrn(GoodsReceivedNote $g): array
    {
        return [
            'id' => $g->id,
            'branch_id' => $g->branch_id,
            'branch_name' => $g->branch?->name,
            'purchase_order_id' => $g->purchase_order_id,
            'po_number' => $g->purchaseOrder?->po_number,
            'supplier_name' => $g->purchaseOrder?->supplier?->name,
            'grn_number' => $g->grn_number,
            'vendor_delivery_no' => $g->vendor_delivery_no,
            'status' => $g->status,
            'notes' => $g->notes,
            'received_by_name' => $g->receiver?->full_name,
            'received_at' => $g->received_at?->toIso8601String(),
            'reversed_by_name' => $g->reverser?->full_name,
            'reversed_at' => $g->reversed_at?->toIso8601String(),
            'reversal_reason' => $g->reversal_reason,
            'lines' => $g->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'purchase_order_line_id' => $l->purchase_order_line_id,
                'product_id' => $l->product_id,
                'sku' => $l->product?->sku,
                'product_name' => $l->product?->name,
                'uom_name' => $l->uom_name,
                'received_qty' => (float) $l->received_qty,
                'damaged_qty' => (float) $l->damaged_qty,
                'unit_cost' => (float) $l->unit_cost,
                'line_total' => (float) $l->line_total,
            ])->values()->all(),
        ];
    }

    /** @return array<string, mixed> */
    private function formatMutationGrn(GoodsReceivedNote $grn): array
    {
        $grn->load($this->grnRelations());

        return $this->formatGrn($grn);
    }

    public function store(StoreGrnRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.receive_grn', 'inventory.receive_stock'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'goods_received_note');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->recordGrn->execute($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'goods_received_note', (string) $data['purchase_order_id']);
        }

        return response()->json([
            'data' => $this->formatMutationGrn($result['grn']),
            'cogs_variance_total' => $result['cogs_variance_total'],
        ], Response::HTTP_CREATED);
    }

    public function reverse(ReverseGrnRequest $request, string $grnId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $grn = GoodsReceivedNote::query()->where('tenant_id', $tenant->id)->find($grnId);
        if (! $grn instanceof GoodsReceivedNote) {
            return response()->json(['error' => 'GRN_NOT_FOUND', 'message' => 'Goods Received Note not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.receive_grn', 'inventory.receive_stock'],
            requestedBranchId: $grn->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'goods_received_note', $grn->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->reverseGrn->execute(
            $tenant,
            $branch,
            $actor,
            $grn,
            (string) $request->validated('reason'),
            $request->ip(),
        );

        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'goods_received_note', $grn->id);
        }

        return response()->json([
            'data' => $this->formatMutationGrn($result['grn']),
            'reversal_journal_number' => $result['reversal_journal_number'],
        ]);
    }
}
