<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\EmployeeShortageClaim;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Orchestrates Employee Cashier Shortage Claim resolutions across 3 paths (PRD 05 §6.7.5 & PRD 10 row 63):
 * 1. CASH_SETTLEMENT (delegated to SettleShortageClaimCashAction)
 * 2. PAYROLL_DEDUCTION (delegated to DeductShortageClaimPayrollAction)
 * 3. WRITE_OFF (exclusively Tenant Admin via Approval Inbox -> Debit 6105 Bad Debt Expense, Credit 1145)
 */
final class ResolveShortageClaimAction
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly SettleShortageClaimCashAction $cashAction,
        private readonly DeductShortageClaimPayrollAction $payrollAction,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, claim: EmployeeShortageClaim}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function cashSettlement(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        EmployeeShortageClaim $claim,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->cashAction->execute($tenant, $branch, $actor, $claim, $data, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, claim: EmployeeShortageClaim, deducted_this_cycle: float, carry_forward_balance: float}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function payrollDeduction(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        EmployeeShortageClaim $claim,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->payrollAction->execute($tenant, $branch, $actor, $claim, $data, $ipAddress);
    }

    /**
     * Submits a WRITE_OFF request to Tier 2 Tenant Admin Approval Inbox (Branch Manager cannot approve write-offs).
     *
     * @return array{ok: true, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function requestWriteOff(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        EmployeeShortageClaim $claim,
        string $reason,
        ?string $ipAddress = null,
    ): array {
        if ($claim->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $claim->branch_id)];
        }

        if ($claim->employee_user_id === $actor->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($claim->employee_user_id, $actor->id)];
        }

        if (! in_array($claim->status, ['OPEN', 'PARTIALLY_SETTLED'], true)) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CLAIM_ALREADY_RESOLVED', 'message' => 'Claim is already resolved.'];
        }

        $txResult = DB::transaction(function () use ($tenant, $actor, $branch, $claim, $reason, $ipAddress): array {
            $lockedClaim = EmployeeShortageClaim::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($claim->id);

            if (! $lockedClaim instanceof EmployeeShortageClaim) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'CLAIM_NOT_FOUND', 'message' => 'Shortage claim not found.'];
            }

            if ($lockedClaim->branch_id !== $branch->id) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $lockedClaim->branch_id)];
            }

            if (! in_array($lockedClaim->status, ['OPEN', 'PARTIALLY_SETTLED'], true)) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CLAIM_ALREADY_RESOLVED', 'message' => 'Claim is already resolved.'];
            }

            $hasActiveWriteOff = ApprovalItem::query()
                ->where('tenant_id', $tenant->id)
                ->where('subject_type', 'SHORTAGE_CLAIM_WRITE_OFF')
                ->where('subject_id', $lockedClaim->id)
                ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
                ->exists();

            if ($hasActiveWriteOff) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_CONFLICT,
                    'error' => 'WRITE_OFF_ALREADY_PENDING',
                    'message' => 'A write-off approval request is already pending for this shortage claim.',
                ];
            }

            $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'SHORTAGE_CLAIM_WRITE_OFF',
                'subject_id' => $lockedClaim->id,
                'subject_reference' => 'CLM-'.substr($lockedClaim->id, 0, 8),
                'subject_summary' => "Write-off Shortage Claim ({$lockedClaim->source_type}): {$reason}",
                'amount' => (float) $lockedClaim->remaining_balance,
            ], $ipAddress);

            if (! $res['ok']) {
                return ['ok' => false, 'status' => $res['status'], 'block' => $res['block']];
            }

            /** @var ApprovalItem $item */
            $item = $res['item'];
            $item->forceFill([
                'tier_level' => 2,
                'status' => 'ESCALATED',
                'rule_code' => RuleCode::SOD_NO_INDEPENDENT_CHECKER->value,
                'action_payload' => ['reason' => $reason],
            ])->save();

            return ['ok' => true, 'item' => $item];
        });

        if (! $txResult['ok']) {
            return $txResult;
        }

        return ['ok' => true, 'approval_item' => $txResult['item']->fresh(['branch', 'maker', 'decider'])];
    }

    public function applyApprovedWriteOff(ApprovalItem $item, User $taActor): void
    {
        $claim = EmployeeShortageClaim::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $claim instanceof EmployeeShortageClaim || ! in_array($claim->status, ['OPEN', 'PARTIALLY_SETTLED'], true)) {
            return;
        }

        $remaining = round((float) $claim->remaining_balance, 4);
        $je = null;
        if ($remaining >= 0.0001) {
            $je = $this->ledger->post(
                tenantId: $item->tenant_id,
                branchId: $claim->branch_id,
                actorId: $taActor->id,
                sourceType: 'SHORTAGE_CLAIM_WRITE_OFF',
                sourceId: $claim->id,
                description: "Shortage Claim Write-Off ({$item->subject_reference})",
                lines: [
                    ['coa_code' => SystemCoaCatalog::BAD_DEBT_EXPENSE, 'debit' => $remaining, 'memo' => 'Bad debt write-off of cashier shortage'],
                    ['coa_code' => SystemCoaCatalog::EMPLOYEE_RECEIVABLE, 'credit' => $remaining, 'memo' => 'Clear employee receivable'],
                ],
            );
        }

        $claim->forceFill([
            'remaining_balance' => '0.0000',
            'status' => 'WRITTEN_OFF',
            'settlement_method' => 'WRITE_OFF',
            'settlement_journal_entry_id' => $je?->id,
            'resolved_by' => $taActor->id,
            'resolved_at' => now(),
            'resolution_notes' => (string) ($item->decision_notes ?? ($item->action_payload['reason'] ?? 'Approved write-off by Tenant Admin')),
        ])->save();
    }
}
