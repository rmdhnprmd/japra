<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageCashBankAndReconciliationAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\MatchBankReconciliationRequest;
use App\Http\Requests\Finance\StoreBankReconciliationRequest;
use App\Http\Requests\Finance\StoreCashBankAccountRequest;
use App\Models\BankReconciliation;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class CashBankController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageCashBankAndReconciliationAction $cashBankAction,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.reconcile_bank', 'finance.pay_disbursement'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'cash_bank');
        }

        $branch = $auth['branch'];
        $accounts = CashBankAccount::query()
            ->with(['branch:id,code,name', 'account:id,code,name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderBy('name')
            ->get();

        $reconciliations = BankReconciliation::query()
            ->with(['branch:id,code,name', 'cashBankAccount:id,name,account_type', 'lines'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return response()->json([
            'accounts' => $accounts->map(static fn (CashBankAccount $a): array => [
                'id' => $a->id,
                'branch_id' => $a->branch_id,
                'branch_name' => $a->branch?->name,
                'coa_id' => $a->coa_id,
                'coa_code' => $a->account?->code,
                'coa_name' => $a->account?->name,
                'name' => $a->name,
                'account_type' => $a->account_type,
                'bank_name' => $a->bank_name,
                'account_number' => $a->account_number,
                'balance' => (float) $a->balance,
                'is_active' => (bool) $a->is_active,
                'last_reconciled_at' => $a->last_reconciled_at?->toIso8601String(),
                'last_reconciled_balance' => $a->last_reconciled_balance !== null ? (float) $a->last_reconciled_balance : null,
            ])->values()->all(),
            'reconciliations' => $reconciliations->map(static fn (BankReconciliation $r): array => [
                'id' => $r->id,
                'branch_id' => $r->branch_id,
                'branch_name' => $r->branch?->name,
                'cash_bank_account_id' => $r->cash_bank_account_id,
                'account_name' => $r->cashBankAccount?->name,
                'reconciliation_number' => $r->reconciliation_number,
                'statement_date' => $r->statement_date?->toDateString(),
                'statement_ending_balance' => (float) $r->statement_ending_balance,
                'book_balance_snapshot' => (float) $r->book_balance_snapshot,
                'difference_amount' => (float) $r->difference_amount,
                'status' => $r->status,
                'notes' => $r->notes,
                'reconciled_at' => $r->reconciled_at?->toIso8601String(),
                'lines' => $r->lines->map(static fn ($l): array => [
                    'id' => $l->id,
                    'line_date' => $l->line_date?->toDateString(),
                    'reference_no' => $l->reference_no,
                    'description' => $l->description,
                    'amount' => (float) $l->amount,
                    'direction' => $l->direction,
                    'is_matched' => (bool) $l->is_matched,
                    'matched_journal_entry_id' => $l->matched_journal_entry_id,
                ])->values()->all(),
            ])->values()->all(),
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

        return response()->json(['data' => $result['account']], Response::HTTP_CREATED);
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
