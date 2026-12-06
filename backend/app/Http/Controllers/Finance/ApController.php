<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\PayApAction;
use App\Actions\Finance\VerifyThreeWayMatchAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\PayApRequest;
use App\Http\Requests\Finance\RequestApSettlementRequest;
use App\Http\Resources\Finance\ApBillResource;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\ApSodRoutingService;
use App\Services\Purchasing\PurchasingDocumentTraceService;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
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
        private readonly PurchasingDocumentTraceService $traceService,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            $tenant,
            $actor,
            ['finance.view', 'purchasing.verify_3way', 'purchasing.pay_bill', 'finance.pay_disbursement'],
            $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            false,
            false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill');
        }

        return response()->json(ApBillResource::indexPayload($tenant->id, $auth['branch'], $this->apRouting));
    }

    public function show(Request $request, string $billId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $bill = SupplierBill::query()
            ->with([
                'branch:id,code,name',
                'supplier:id,code,name,bank_code,bank_account_number,bank_account_holder',
                'purchaseOrder:id,tenant_id,po_number,status,total_amount,branch_id',
                'purchaseOrder.lines',
                'creator:id,full_name',
                'creator.roles:id,code',
                'verifier:id,full_name',
                'approver:id,full_name',
                'payer:id,full_name',
                'lines',
            ])
            ->where('tenant_id', $tenant->id)
            ->find($billId);

        if (! $bill instanceof SupplierBill) {
            return response()->json(['error' => 'BILL_NOT_FOUND', 'message' => 'Supplier Bill not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.journal_create', 'purchasing.verify_3way', 'purchasing.pay_bill', 'finance.pay_disbursement'],
            requestedBranchId: $bill->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill', $bill->id);
        }

        $batchContext = $this->apRouting->buildBatchContext($tenant->id, collect([$bill]));
        $path = $this->apRouting->resolvePath($tenant->id, $bill, $batchContext);
        $match = $this->apRouting->evaluateThreeWayMatch($bill, $batchContext);
        $trace = $this->traceService->forSupplierBill($bill, $actor, forFinanceApView: true);
        $auditTimeline = $this->auditTimelineLoader->loadForSubject($tenant->id, ['SUPPLIER_BILL', 'SUPPLIER_BILL_VERIFY', 'AP_SETTLEMENT'], $bill->id);

        $accounts = CashBankAccount::query()
            ->with('account:id,code,name')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $bill->branch_id)
            ->where('is_active', true)
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => ApBillResource::formatDetail($bill, $path, $match, $trace, $auditTimeline),
            'cash_bank_accounts' => $accounts->map(static fn (CashBankAccount $a): array => ApBillResource::formatCashBankSummary($a))->values()->all(),
        ]);
    }

    public function verifyThreeWay(Request $request, string $billId): JsonResponse
    {
        $ctx = $this->resolveBillAndAuthorize($request, $billId, ['purchasing.verify_3way', 'approvals.approve_level1']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $result = $this->verifyThreeWay->execute($ctx['tenant'], $ctx['branch'], $ctx['actor'], $ctx['bill'], $request->ip());
        if (! $result['ok']) {
            if (isset($result['match'])) {
                return response()->json(['error' => $result['error'], 'message' => $result['message'], 'match' => $result['match']], $result['status']);
            }

            return $this->respondFailure($result, $request, $ctx['actor'], 'supplier_bill', $ctx['bill']->id);
        }

        return response()->json(['data' => $result['bill'], 'approval_item_id' => $result['approval_item_id'], 'sod_path' => $result['sod_path']]);
    }

    public function escalateVerify(Request $request, string $billId): JsonResponse
    {
        $ctx = $this->resolveBillAndAuthorize($request, $billId, ['purchasing.verify_3way', 'approvals.approve_level1']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $result = $this->verifyThreeWay->escalateVerifyToApproval($ctx['tenant'], $ctx['branch'], $ctx['actor'], $ctx['bill'], $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $ctx['actor'], 'supplier_bill', $ctx['bill']->id);
        }

        return response()->json(['approval_item_id' => $result['approval_item']->id, 'status' => 'ESCALATED']);
    }

    public function pay(PayApRequest $request, string $billId): JsonResponse
    {
        $ctx = $this->resolveBillAndAuthorize($request, $billId, ['purchasing.pay_bill', 'finance.pay_disbursement', 'approvals.approve_level1']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $result = $this->payApAction->pay($ctx['tenant'], $ctx['branch'], $ctx['actor'], $ctx['bill'], $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $ctx['actor'], 'supplier_bill', $ctx['bill']->id);
        }

        return response()->json(['data' => $result['bill'], 'sod_path' => $result['sod_path']]);
    }

    public function requestSettlement(RequestApSettlementRequest $request, string $billId): JsonResponse
    {
        $ctx = $this->resolveBillAndAuthorize($request, $billId, ['purchasing.pay_bill', 'finance.pay_disbursement', 'approvals.approve_level1']);
        if ($ctx instanceof JsonResponse) {
            return $ctx;
        }

        $result = $this->payApAction->requestSettlement($ctx['tenant'], $ctx['branch'], $ctx['actor'], $ctx['bill'], $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $ctx['actor'], 'supplier_bill', $ctx['bill']->id);
        }

        return response()->json(['approval_item_id' => $result['approval_item']->id, 'status' => 'ESCALATED']);
    }

    /**
     * @param  list<string>  $permissions
     * @return JsonResponse|array{actor: User, tenant: Tenant, branch: Branch, bill: SupplierBill}
     */
    private function resolveBillAndAuthorize(Request $request, string $billId, array $permissions): JsonResponse|array
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $bill = SupplierBill::query()->where('tenant_id', $tenant->id)->find($billId);
        if (! $bill instanceof SupplierBill) {
            return response()->json(['error' => 'BILL_NOT_FOUND', 'message' => 'Supplier Bill not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize($tenant, $actor, $permissions, $bill->branch_id, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'supplier_bill', $bill->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];

        return ['actor' => $actor, 'tenant' => $tenant, 'branch' => $branch, 'bill' => $bill];
    }
}
