<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageCashBankAndReconciliationAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\MatchBankReconciliationRequest;
use App\Http\Requests\Finance\StoreBankReconciliationRequest;
use App\Http\Requests\Finance\StoreCashBankAccountRequest;
use App\Http\Requests\Finance\TransferCashBankFundsRequest;
use App\Http\Requests\Finance\UpdateCashBankAccountRequest;
use App\Http\Requests\Finance\UpdateCashBankAccountStatusRequest;
use App\Http\Resources\Finance\CashBankResource;
use App\Models\BankReconciliation;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\JournalEntry;
use App\Services\Finance\FinanceDocumentPdfGenerator;
use App\Services\Finance\FinanceDocumentTraceService;
use App\Services\Finance\FinanceStageResponsibilityResolver;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class CashBankController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageCashBankAndReconciliationAction $cashBankAction,
        private readonly FinanceDocumentTraceService $traceService,
        private readonly FinanceStageResponsibilityResolver $stageResolver,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
        private readonly FinanceDocumentPdfGenerator $pdfGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            $tenant,
            $actor,
            ['finance.view', 'finance.reconcile_bank', 'finance.pay_disbursement'],
            $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            false,
            false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'cash_bank');
        }

        return response()->json(CashBankResource::indexPayload($tenant->id, $auth['branch']));
    }

    public function showReconciliation(Request $request, string $recId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $rec = BankReconciliation::query()
            ->with([
                'branch:id,code,name',
                'cashBankAccount:id,name,account_type,bank_name,account_number,coa_id',
                'cashBankAccount.account:id,code,name',
                'reconciler:id,full_name',
                'approver:id,full_name',
                'lines' => static function ($q): void {
                    $q->with('matchedJournalEntry:id,journal_number')
                        ->orderBy('line_date')
                        ->orderBy('created_at');
                },
            ])
            ->where('tenant_id', $tenant->id)
            ->find($recId);

        if (! $rec instanceof BankReconciliation) {
            return response()->json(['error' => 'RECONCILIATION_NOT_FOUND', 'message' => 'Bank reconciliation not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.reconcile_bank', 'finance.pay_disbursement', 'approvals.approve_level1'],
            requestedBranchId: $rec->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'bank_reconciliation', $rec->id);
        }

        $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$rec->id]);
        $activeApproval = $activeApprovals['BANK_RECONCILIATION_ADJ:'.$rec->id] ?? null;
        $adjustmentJournal = JournalEntry::query()
            ->where('tenant_id', $tenant->id)
            ->where('source_type', 'BANK_RECONCILIATION')
            ->where('source_id', $rec->id)
            ->orderByDesc('created_at')
            ->first(['id', 'journal_number', 'status', 'posting_date']);

        $trace = $this->traceService->forBankReconciliation($rec, $actor, $activeApproval, $adjustmentJournal);
        $auditTimeline = $this->auditTimelineLoader->loadForSubject($tenant->id, ['BANK_RECONCILIATION_ADJ'], $rec->id);

        return response()->json([
            'data' => CashBankResource::formatReconciliationDetail($rec, $activeApproval, $adjustmentJournal, $trace, $auditTimeline),
        ]);
    }

    public function reconciliationPdf(Request $request, string $recId): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $rec = BankReconciliation::query()
            ->with([
                'branch.businessUnit',
                'cashBankAccount:id,name,account_type,bank_name,account_number,coa_id',
                'cashBankAccount.account:id,code,name',
                'reconciler:id,full_name',
                'approver:id,full_name',
                'lines' => static function ($q): void {
                    $q->with('matchedJournalEntry:id,journal_number')
                        ->orderBy('line_date')
                        ->orderBy('created_at');
                },
            ])
            ->where('tenant_id', $tenant->id)
            ->find($recId);

        if (! $rec instanceof BankReconciliation) {
            return response()->json(['error' => 'RECONCILIATION_NOT_FOUND', 'message' => 'Bank reconciliation not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.export', 'finance.reconcile_bank', 'finance.pay_disbursement', 'approvals.approve_level1'],
            requestedBranchId: $rec->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'bank_reconciliation', $rec->id);
        }

        $bytes = $this->pdfGenerator->generateBankReconciliation($tenant, $rec);
        $filename = $this->pdfGenerator->buildFilename('bank-reconciliation', (string) ($rec->reconciliation_number ?: $rec->id));

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function storeAccount(StoreCashBankAccountRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.reconcile_bank', 'finance.journal_create', 'approvals.approve_level1'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'cash_bank_account');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->cashBankAction->createAccount($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'cash_bank_account');
        }

        return response()->json([
            'data' => $result['account'],
            'opening_balance_approval_item_id' => $result['opening_balance_approval_item_id'] ?? null,
        ], Response::HTTP_CREATED);
    }

    public function storeReconciliation(StoreBankReconciliationRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.reconcile_bank', 'approvals.approve_level1'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'bank_reconciliation');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->cashBankAction->createReconciliation($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'bank_reconciliation');
        }

        return response()->json(['data' => $result['reconciliation']], Response::HTTP_CREATED);
    }

    public function matchReconciliation(MatchBankReconciliationRequest $request, string $recId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $rec = BankReconciliation::query()->where('tenant_id', $tenant->id)->find($recId);
        if (! $rec instanceof BankReconciliation) {
            return response()->json(['error' => 'RECONCILIATION_NOT_FOUND', 'message' => 'Bank reconciliation not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.reconcile_bank', 'approvals.approve_level1'],
            requestedBranchId: $rec->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'bank_reconciliation', $rec->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->cashBankAction->matchAndComplete($tenant, $branch, $actor, $rec, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'bank_reconciliation', $rec->id);
        }

        return response()->json([
            'data' => $result['reconciliation'],
            'approval_item_id' => $result['approval_item_id'] ?? null,
        ]);
    }

    public function updateAccount(UpdateCashBankAccountRequest $request, string $accountId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $account = CashBankAccount::query()->where('tenant_id', $tenant->id)->find($accountId);
        if (! $account instanceof CashBankAccount) {
            return response()->json(['error' => 'CASH_BANK_ACCOUNT_NOT_FOUND', 'message' => 'Cash/Bank account not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.reconcile_bank', 'finance.journal_create', 'approvals.approve_level1'],
            requestedBranchId: $account->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'cash_bank_account', $account->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->cashBankAction->updateAccount($tenant, $branch, $actor, $account, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'cash_bank_account', $account->id);
        }

        return response()->json([
            'data' => CashBankResource::formatAccount($result['account']),
        ]);
    }

    public function updateAccountStatus(UpdateCashBankAccountStatusRequest $request, string $accountId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $account = CashBankAccount::query()->where('tenant_id', $tenant->id)->find($accountId);
        if (! $account instanceof CashBankAccount) {
            return response()->json(['error' => 'CASH_BANK_ACCOUNT_NOT_FOUND', 'message' => 'Cash/Bank account not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.reconcile_bank', 'finance.journal_create', 'approvals.approve_level1'],
            requestedBranchId: $account->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'cash_bank_account', $account->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->cashBankAction->updateAccountStatus($tenant, $branch, $actor, $account, (bool) $request->validated('is_active'), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'cash_bank_account', $account->id);
        }

        return response()->json([
            'data' => CashBankResource::formatAccount($result['account']),
        ]);
    }

    public function transferFunds(TransferCashBankFundsRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.reconcile_bank', 'finance.journal_create', 'finance.pay_disbursement', 'approvals.approve_level1'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'cash_bank_account');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->cashBankAction->transferFunds($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'cash_bank_account');
        }

        return response()->json([
            'source_account' => CashBankResource::formatAccount($result['source_account']),
            'destination_account' => CashBankResource::formatAccount($result['destination_account']),
            'journal_id' => $result['journal']->id,
            'journal_number' => $result['journal']->journal_number,
        ], Response::HTTP_CREATED);
    }

    public function cancelReconciliation(Request $request, string $recId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $rec = BankReconciliation::query()->where('tenant_id', $tenant->id)->find($recId);
        if (! $rec instanceof BankReconciliation) {
            return response()->json(['error' => 'RECONCILIATION_NOT_FOUND', 'message' => 'Bank reconciliation not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.reconcile_bank', 'approvals.approve_level1'],
            requestedBranchId: $rec->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'bank_reconciliation', $rec->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->cashBankAction->cancelReconciliation($tenant, $branch, $actor, $rec, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'bank_reconciliation', $rec->id);
        }

        return response()->json([
            'data' => CashBankResource::formatReconciliation($result['reconciliation']),
        ]);
    }
}
