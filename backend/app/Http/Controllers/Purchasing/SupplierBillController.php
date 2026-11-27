<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\ManageSupplierBillAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\StoreSupplierBillRequest;
use App\Http\Requests\Purchasing\UpdateSupplierBillRequest;
use App\Models\Branch;
use App\Models\SupplierBill;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class SupplierBillController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageSupplierBillAction $manageBill,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.view', 'purchasing.create_po', 'purchasing.verify_3way', 'purchasing.pay_bill'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill');
        }

        $branch = $auth['branch'];
        $statusFilter = $request->query('status') ? strtoupper(trim((string) $request->query('status'))) : null;
        if ($statusFilter === 'ALL') {
            $statusFilter = null;
        }

        $bills = SupplierBill::query()
            ->with(['branch:id,code,name', 'supplier:id,code,name', 'purchaseOrder:id,po_number', 'creator:id,full_name', 'lines'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($statusFilter !== null, static fn ($q) => $q->where('status', $statusFilter))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        return response()->json([
            'data' => $bills->map(static fn (SupplierBill $b): array => [
                'id' => $b->id,
                'branch_id' => $b->branch_id,
                'branch_name' => $b->branch?->name,
                'supplier_id' => $b->supplier_id,
                'supplier_name' => $b->supplier?->name,
                'purchase_order_id' => $b->purchase_order_id,
                'po_number' => $b->purchaseOrder?->po_number,
                'bill_number' => $b->bill_number,
                'vendor_invoice_no' => $b->vendor_invoice_no,
                'tax_invoice_no' => $b->tax_invoice_no,
                'attachment_key' => $b->attachment_key,
                'status' => $b->status,
                'total_amount' => (float) $b->total_amount,
                'paid_amount' => (float) $b->paid_amount,
                'due_date' => $b->due_date?->toDateString(),
                'notes' => $b->notes,
                'created_by_name' => $b->creator?->full_name,
                'submitted_at' => $b->submitted_at?->toIso8601String(),
                'created_at' => $b->created_at?->toIso8601String(),
                'lines' => $b->lines->map(static fn ($l): array => [
                    'id' => $l->id,
                    'purchase_order_line_id' => $l->purchase_order_line_id,
                    'product_id' => $l->product_id,
                    'description' => $l->description,
                    'qty' => (float) $l->qty,
                    'unit_price' => (float) $l->unit_price,
                    'tax_rate' => (float) $l->tax_rate,
                    'line_total' => (float) $l->line_total,
                ])->values()->all(),
            ])->values()->all(),
        ]);
    }

    public function store(StoreSupplierBillRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $requiredPerms = empty($data['purchase_order_id'])
            ? ['purchasing.create_po', 'finance.journal_create']
            : ['purchasing.create_po'];

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $requiredPerms,
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $bill = $this->manageBill->create(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            data: $data,
            idempotencyKey: $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null,
            ipAddress: $request->ip(),
        );

        return response()->json(['data' => $bill], Response::HTTP_CREATED);
    }

    public function update(UpdateSupplierBillRequest $request, string $billId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $bill = SupplierBill::query()->where('tenant_id', $tenant->id)->find($billId);
        if (! $bill instanceof SupplierBill) {
            return response()->json(['error' => 'BILL_NOT_FOUND', 'message' => 'Supplier bill not found.'], Response::HTTP_NOT_FOUND);
        }

        $data = $request->validated();
        $resultingPoId = array_key_exists('purchase_order_id', $data)
            ? $data['purchase_order_id']
            : $bill->purchase_order_id;
        $requiredPerms = empty($resultingPoId)
            ? ['purchasing.create_po', 'finance.journal_create']
            : ['purchasing.create_po'];

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $requiredPerms,
            requestedBranchId: $bill->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill', $bill->id);
        }

        $result = $this->manageBill->updateDraft($tenant, $actor, $bill, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'supplier_bill', $bill->id);
        }

        return response()->json(['data' => $result['bill']]);
    }

    public function submit(Request $request, string $billId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $bill = SupplierBill::query()->where('tenant_id', $tenant->id)->find($billId);
        if (! $bill instanceof SupplierBill) {
            return response()->json(['error' => 'BILL_NOT_FOUND', 'message' => 'Supplier bill not found.'], Response::HTTP_NOT_FOUND);
        }

        $requiredPerms = $bill->purchase_order_id === null
            ? ['purchasing.create_po', 'finance.journal_create']
            : ['purchasing.create_po'];

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $requiredPerms,
            requestedBranchId: $bill->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill', $bill->id);
        }

        $result = $this->manageBill->submitForVerification($tenant, $actor, $bill, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'supplier_bill', $bill->id);
        }

        return response()->json(['data' => $result['bill']]);
    }

    public function cancel(Request $request, string $billId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $bill = SupplierBill::query()->where('tenant_id', $tenant->id)->find($billId);
        if (! $bill instanceof SupplierBill) {
            return response()->json(['error' => 'BILL_NOT_FOUND', 'message' => 'Supplier bill not found.'], Response::HTTP_NOT_FOUND);
        }

        $requiredPerms = $bill->purchase_order_id === null
            ? ['purchasing.create_po', 'finance.journal_create']
            : ['purchasing.create_po'];

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $requiredPerms,
            requestedBranchId: $bill->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill', $bill->id);
        }

        $result = $this->manageBill->cancel($tenant, $actor, $bill, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'supplier_bill', $bill->id);
        }

        return response()->json(['data' => $result['bill']]);
    }
}
