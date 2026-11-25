<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ResolveShortageClaimAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\ShortageClaimCashSettlementRequest;
use App\Http\Requests\Finance\ShortageClaimPayrollDeductionRequest;
use App\Models\Branch;
use App\Models\EmployeeShortageClaim;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class ShortageClaimController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ResolveShortageClaimAction $resolveClaim,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.pay_disbursement', 'hr.payroll_verify'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'employee_shortage_claim');
        }

        $branch = $auth['branch'];
        $claims = EmployeeShortageClaim::query()
            ->with(['branch:id,code,name', 'employeeUser:id,full_name,email,staff_id', 'resolver:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        return response()->json([
            'data' => $claims->map(static fn (EmployeeShortageClaim $c): array => [
                'id' => $c->id,
                'branch_id' => $c->branch_id,
                'branch_name' => $c->branch?->name,
                'employee_user_id' => $c->employee_user_id,
                'employee_name' => $c->employeeUser?->full_name,
                'source_type' => $c->source_type,
                'source_reference_id' => $c->source_reference_id,
                'total_claim_amount' => (float) $c->total_claim_amount,
                'deducted_amount' => (float) $c->deducted_amount,
                'remaining_balance' => (float) $c->remaining_balance,
                'status' => $c->status,
                'settlement_method' => $c->settlement_method,
                'receipt_attachment_key' => $c->receipt_attachment_key,
                'resolved_by_name' => $c->resolver?->full_name,
                'resolved_at' => $c->resolved_at?->toIso8601String(),
                'resolution_notes' => $c->resolution_notes,
            ])->values()->all(),
        ]);
    }

    public function cashSettlement(ShortageClaimCashSettlementRequest $request, string $claimId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $claim = EmployeeShortageClaim::query()->where('tenant_id', $tenant->id)->find($claimId);
        if (! $claim instanceof EmployeeShortageClaim) {
            return response()->json(['error' => 'CLAIM_NOT_FOUND', 'message' => 'Shortage claim not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.reconcile_bank', 'finance.journal_create', 'approvals.approve_level1'],
            requestedBranchId: $claim->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'employee_shortage_claim', $claim->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->resolveClaim->cashSettlement($tenant, $branch, $actor, $claim, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'employee_shortage_claim', $claim->id);
        }

        return response()->json(['data' => $result['claim']]);
    }

    public function payrollDeduction(ShortageClaimPayrollDeductionRequest $request, string $claimId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $claim = EmployeeShortageClaim::query()->where('tenant_id', $tenant->id)->find($claimId);
        if (! $claim instanceof EmployeeShortageClaim) {
            return response()->json(['error' => 'CLAIM_NOT_FOUND', 'message' => 'Shortage claim not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.payroll_draft', 'hr.payroll_verify', 'finance.journal_create'],
            requestedBranchId: $claim->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'employee_shortage_claim', $claim->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->resolveClaim->payrollDeduction($tenant, $branch, $actor, $claim, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'employee_shortage_claim', $claim->id);
        }

        return response()->json([
            'data' => $result['claim'],
            'deducted_this_cycle' => $result['deducted_this_cycle'],
            'carry_forward_balance' => $result['carry_forward_balance'],
        ]);
    }

    public function requestWriteOff(Request $request, string $claimId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $claim = EmployeeShortageClaim::query()->where('tenant_id', $tenant->id)->find($claimId);
        if (! $claim instanceof EmployeeShortageClaim) {
            return response()->json(['error' => 'CLAIM_NOT_FOUND', 'message' => 'Shortage claim not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ]);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.journal_create', 'hr.payroll_draft', 'approvals.approve_level1'],
            requestedBranchId: $claim->branch_id,
            isMutation: true,
            requireBranch: true,
        );

        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'employee_shortage_claim', $claim->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->resolveClaim->requestWriteOff($tenant, $branch, $actor, $claim, $validated['reason'], $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'employee_shortage_claim', $claim->id);
        }

        return response()->json([
            'approval_item_id' => $result['approval_item']->id,
            'status' => 'ESCALATED',
        ]);
    }
}
