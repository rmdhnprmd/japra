<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\PayApAction;
use App\Actions\Finance\VerifyThreeWayMatchAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\PayApRequest;
use App\Http\Requests\Finance\RequestApSettlementRequest;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\SupplierBill;
use App\Services\Accounting\ApSodRoutingService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class ApController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ApSodRoutingService $apRouting,
        private readonly VerifyThreeWayMatchAction $verifyThreeWay,
        private readonly PayApAction $payApAction,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'purchasing.verify_3way', 'purchasing.pay_bill', 'finance.pay_disbursement'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill');
        }

        $branch = $auth['branch'];
        $bills = SupplierBill::query()
            ->with([
                'branch:id,code,name',
                'supplier:id,code,name,bank_code,bank_account_number,bank_account_holder',
                'purchaseOrder:id,tenant_id,po_number',
                'purchaseOrder.lines',
                'creator:id,full_name',
                'creator.roles:id,code',
                'verifier:id,full_name',
                'approver:id,full_name',
                'payer:id,full_name',
                'lines',
            ])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        $batchContext = $this->apRouting->buildBatchContext($tenant->id, $bills);

        $accounts = CashBankAccount::query()
            ->with('account:id,code,name')
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => $bills->map(function (SupplierBill $bill) use ($tenant, $batchContext): array {
                $path = $this->apRouting->resolvePath($tenant->id, $bill, $batchContext);
                $match = $this->apRouting->evaluateThreeWayMatch($bill, $batchContext);

                return [
                    'id' => $bill->id,
                    'branch_id' => $bill->branch_id,
                    'branch_name' => $bill->branch?->name,
                    'supplier_id' => $bill->supplier_id,
                    'supplier_name' => $bill->supplier?->name,
                    'supplier_bank_code' => $bill->supplier?->bank_code,
                    'supplier_bank_account_number' => $bill->supplier?->bank_account_number,
                    'supplier_bank_account_holder' => $bill->supplier?->bank_account_holder,
                    'purchase_order_id' => $bill->purchase_order_id,
                    'po_number' => $bill->purchaseOrder?->po_number,
                    'bill_number' => $bill->bill_number,
                    'vendor_invoice_no' => $bill->vendor_invoice_no,
                    'tax_invoice_no' => $bill->tax_invoice_no,
                    'status' => $bill->status,
                    'total_amount' => (float) $bill->total_amount,
                    'paid_amount' => (float) $bill->paid_amount,
                    'remaining_balance' => $bill->status === 'CANCELLED'
                        ? 0.0
                        : max(0.0, round((float) $bill->total_amount - (float) $bill->paid_amount, 4)),
                    'due_date' => $bill->due_date?->toDateString(),
                    'created_by' => $bill->created_by,
                    'created_by_name' => $bill->creator?->full_name,
                    'verified_by_name' => $bill->verifier?->full_name,
                    'approved_by_name' => $bill->approver?->full_name,
                    'paid_by_name' => $bill->payer?->full_name,
                    'last_payment_reference' => $bill->last_payment_reference,
                    'sod_path' => $path['path_code'],
                    'three_way_match' => $match,
                    'lines' => $bill->lines->map(static fn ($l): array => [
                        'id' => $l->id,
                        'description' => $l->description,
                        'qty' => (float) $l->qty,
                        'unit_price' => (float) $l->unit_price,
                        'tax_rate' => (float) $l->tax_rate,
                        'line_total' => (float) $l->line_total,
                    ])->values()->all(),
                ];
            })->values()->all(),
            'cash_bank_accounts' => $accounts->map(static fn (CashBankAccount $a): array => [
                'id' => $a->id,
                'branch_id' => $a->branch_id,
                'name' => $a->name,
                'account_type' => $a->account_type,
                'coa_code' => $a->account?->code,
                'balance' => (float) $a->balance,
            ])->values()->all(),
        ]);
    }

    public function verifyThreeWay(Request $request, string $billId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $bill = SupplierBill::query()->where('tenant_id', $tenant->id)->find($billId);
        if (! $bill instanceof SupplierBill) {
            return response()->json(['error' => 'BILL_NOT_FOUND', 'message' => 'Supplier Bill not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.verify_3way', 'approvals.approve_level1'],
            requestedBranchId: $bill->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill', $bill->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->verifyThreeWay->execute($tenant, $branch, $actor, $bill, $request->ip());
        if (! $result['ok']) {
            if (isset($result['match'])) {
                return response()->json([
                    'error' => $result['error'],
                    'message' => $result['message'],
                    'match' => $result['match'],
                ], $result['status']);
            }

            return $this->respondFailure($result, $request, $actor, 'supplier_bill', $bill->id);
        }

        return response()->json([
            'data' => $result['bill'],
            'approval_item_id' => $result['approval_item_id'],
            'sod_path' => $result['sod_path'],
        ]);
    }

    public function escalateVerify(Request $request, string $billId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $bill = SupplierBill::query()->where('tenant_id', $tenant->id)->find($billId);
        if (! $bill instanceof SupplierBill) {
            return response()->json(['error' => 'BILL_NOT_FOUND', 'message' => 'Supplier Bill not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.verify_3way', 'approvals.approve_level1'],
            requestedBranchId: $bill->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill', $bill->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->verifyThreeWay->escalateVerifyToApproval($tenant, $branch, $actor, $bill, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'supplier_bill', $bill->id);
        }

        return response()->json([
            'approval_item_id' => $result['approval_item']->id,
            'status' => 'ESCALATED',
        ]);
    }

    public function pay(PayApRequest $request, string $billId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $bill = SupplierBill::query()->where('tenant_id', $tenant->id)->find($billId);
        if (! $bill instanceof SupplierBill) {
            return response()->json(['error' => 'BILL_NOT_FOUND', 'message' => 'Supplier Bill not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['purchasing.pay_bill', 'finance.pay_disbursement', 'approvals.approve_level1'],
            requestedBranchId: $bill->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill', $bill->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->payApAction->pay($tenant, $branch, $actor, $bill, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'supplier_bill', $bill->id);
        }

        return response()->json([
            'data' => $result['bill'],
            'sod_path' => $result['sod_path'],
        ]);
    }

    public function requestSettlement(RequestApSettlementRequest $request, string $billId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $bill = SupplierBill::query()->where('tenant_id', $tenant->id)->find($billId);
        if (! $bill instanceof SupplierBill) {
            return response()->json(['error' => 'BILL_NOT_FOUND', 'message' => 'Supplier Bill not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'purchasing.pay_bill', 'finance.pay_disbursement', 'approvals.approve_level1'],
            requestedBranchId: $bill->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill', $bill->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->payApAction->requestSettlement($tenant, $branch, $actor, $bill, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'supplier_bill', $bill->id);
        }

        return response()->json([
            'approval_item_id' => $result['approval_item']->id,
            'status' => 'ESCALATED',
        ]);
    }
}
