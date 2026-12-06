<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageCashBankAndReconciliationAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\MatchBankReconciliationRequest;
use App\Http\Requests\Finance\StoreBankReconciliationRequest;
use App\Http\Requests\Finance\StoreCashBankAccountRequest;
use App\Http\Resources\Finance\CashBankResource;
use App\Models\BankReconciliation;
use App\Models\Branch;
use App\Models\JournalEntry;
use App\Services\Finance\FinanceDocumentTraceService;
use App\Services\Finance\FinanceStageResponsibilityResolver;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class CashBankController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageCashBankAndReconciliationAction $cashBankAction,
        private readonly FinanceDocumentTraceService $traceService,
        private readonly FinanceStageResponsibilityResolver $stageResolver,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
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
}
