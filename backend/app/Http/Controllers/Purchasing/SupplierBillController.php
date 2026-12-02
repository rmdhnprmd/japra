<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\ManageSupplierBillAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\StoreSupplierBillRequest;
use App\Http\Requests\Purchasing\UpdateSupplierBillRequest;
use App\Models\Branch;
use App\Models\SupplierBill;
use App\Services\Purchasing\PurchasingDocumentTraceService;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class SupplierBillController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageSupplierBillAction $manageBill,
        private readonly PurchasingDocumentTraceService $traceService,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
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
            ->with($this->billRelations())
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($statusFilter !== null, static fn ($q) => $q->where('status', $statusFilter))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        return response()->json([
            'data' => $bills->map(fn (SupplierBill $b): array => $this->formatBill($b))->values()->all(),
        ]);
    }

    public function show(Request $request, string $billId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.view', 'purchasing.create_po', 'purchasing.verify_3way', 'purchasing.pay_bill'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill', $billId);
        }

        $branch = $auth['branch'];
        $bill = SupplierBill::query()
            ->with($this->billRelations())
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->find($billId);

        if (! $bill instanceof SupplierBill) {
            return response()->json(['error' => 'BILL_NOT_FOUND', 'message' => 'Supplier bill not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json([
            'data' => [
                ...$this->formatBill($bill),
                'trace' => $this->traceService->forSupplierBill($bill, $actor),
                'audit_timeline' => $this->auditTimelineLoader->loadForSubject(
                    $tenant->id,
                    ['SUPPLIER_BILL', 'SUPPLIER_BILL_VERIFY', 'AP_SETTLEMENT'],
                    $bill->id,
                ),
            ],
        ]);
    }

    /** @return list<string> */
    private function billRelations(): array
    {
        return [
            'branch:id,code,name',
            'supplier:id,code,name',
            'purchaseOrder:id,tenant_id,branch_id,supplier_id,po_number,status,total_amount,created_by,approved_by,submitted_at,approved_at,created_at',
            'creator:id,full_name',
            'verifier:id,full_name',
            'approver:id,full_name',
            'payer:id,full_name',
            'lines',
        ];
    }

    /** @return array<string, mixed> */
    private function formatBill(SupplierBill $b): array
    {
        return [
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
            'verified_by_name' => $b->verifier?->full_name,
            'verified_at' => $b->verified_at?->toIso8601String(),
            'approved_by_name' => $b->approver?->full_name,
            'approved_at' => $b->approved_at?->toIso8601String(),
            'paid_by_name' => $b->payer?->full_name,
            'paid_at' => $b->paid_at?->toIso8601String(),
            'last_payment_reference' => $b->last_payment_reference,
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
        ];
    }

    /** @return array<string, mixed> */
    private function formatMutationBill(SupplierBill $bill): array
    {
        $bill->load($this->billRelations());

        return $this->formatBill($bill);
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
        $result = $this->manageBill->create(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            data: $data,
            idempotencyKey: $request->header('Idempotency-Key') ? (string) $request->header('Idempotency-Key') : null,
            ipAddress: $request->ip(),
        );

        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'supplier_bill');
        }

        return response()->json(['data' => $this->formatMutationBill($result['bill'])], Response::HTTP_CREATED);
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

        return response()->json(['data' => $this->formatMutationBill($result['bill'])]);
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

        return response()->json(['data' => $this->formatMutationBill($result['bill'])]);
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

        return response()->json(['data' => $this->formatMutationBill($result['bill'])]);
    }
}
