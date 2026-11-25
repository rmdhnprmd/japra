<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\PayrollBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingPeriodGuard;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Hr\HrAccessService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Submits a DRAFT payroll batch to Accountant Step 2 Verify (REGULAR_STAFF)
 * or bypasses directly to Tier 2 Approval Inbox when SOD_NO_INDEPENDENT_CHECKER or Executive/Owner scope applies.
 */
final class SubmitPayrollBatchAction
{
    public function __construct(
        private readonly HrAccessService $hrAccess,
        private readonly AccountingPeriodGuard $periodGuard,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, batch: PayrollBatch, sod_routing: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PayrollBatch $batch,
        ?string $ipAddress = null,
    ): array {
        $actor->loadMissing('roles');

        if ($batch->branch_id !== null && $batch->branch_id !== $branch->id && ! $actor->isTenantAdmin()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'BRANCH_CONTEXT_MISMATCH',
                'message' => 'Cannot submit payroll batch outside your branch.',
            ];
        }

        if (! in_array($batch->status, ['DRAFT', 'REJECTED'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PAYROLL_BATCH_NOT_SUBMITTABLE',
                'message' => "Payroll batch in status {$batch->status} cannot be submitted.",
            ];
        }

        $periodCheck = $this->periodGuard->assertPostingAllowed($tenant->id, $branch->id, Carbon::parse("{$batch->period_year_month}-01"));
        if (! $periodCheck['ok']) {
            return ['ok' => false, 'status' => $periodCheck['status'], 'block' => $periodCheck['block']];
        }

        // Executive & Owner batches cannot be directly submitted individually by non-TA unless part of actor's own run creation
        if (! $actor->isTenantAdmin() && $batch->batch_scope !== 'REGULAR_STAFF' && $batch->created_by !== $actor->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->hrAccess->payrollSelfActionBlocked(
                    'Executive and Owner payroll sub-batches can only be processed by Tenant Admin.',
                    ['batch_id' => $batch->id, 'scope' => $batch->batch_scope],
                ),
            ];
        }

        // Check if an independent Accountant exists (different from maker and not dual HR+Accountant maker)
        $hasIndependentAccountant = DB::table('users')
            ->join('role_user', 'role_user.user_id', '=', 'users.id')
            ->join('roles', 'roles.id', '=', 'role_user.role_id')
            ->where('users.tenant_id', $tenant->id)
            ->where('users.branch_id', $branch->id)
            ->where('users.status', 'ACTIVE')
            ->where('users.id', '!=', $actor->id)
            ->where('roles.code', 'ACCOUNTANT')
            ->exists();

        $makerIsAccountant = $actor->hasRole('ACCOUNTANT');
        $needsAccountantVerify = $batch->batch_scope === 'REGULAR_STAFF'
            && $hasIndependentAccountant
            && ! $makerIsAccountant;

        if ($needsAccountantVerify) {
            $batch->forceFill(['status' => 'SUBMITTED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PAYROLL_SUBMITTED_FOR_VERIFY',
                targetType: 'payroll_batch',
                targetId: $batch->id,
                auditMetadata: ['batch_number' => $batch->batch_number, 'scope' => $batch->batch_scope],
                ipAddress: $ipAddress,
            );

            return [
                'ok' => true,
                'batch' => $batch->fresh(['branch', 'creator', 'items.employee']),
                'sod_routing' => 'AWAITING_ACCOUNTANT_VERIFY',
            ];
        }

        // Bypass Step 2 directly to Tier 2 Approval Inbox (Executive/Owner OR SOD_NO_INDEPENDENT_CHECKER)
        $subBatchCode = match ($batch->batch_scope) {
            'EXECUTIVE_OFFICER' => 'EXECUTIVE',
            'OWNER_PAYROLL' => 'OWNER',
            default => 'REGULAR',
        };

        $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
            'subject_type' => 'PAYROLL_FINAL',
            'subject_id' => $batch->id,
            'subject_reference' => $batch->batch_number,
            'subject_summary' => "Payroll {$batch->period_year_month} ({$batch->batch_scope})",
            'amount' => (float) $batch->total_net_amount,
            'is_payroll_final' => true,
            'payroll_sub_batch' => $subBatchCode,
        ], $ipAddress);

        if (! $res['ok']) {
            return ['ok' => false, 'status' => $res['status'], 'block' => $res['block']];
        }

        /** @var ApprovalItem $approvalItem */
        $approvalItem = $res['item'];
        $ruleCode = $batch->batch_scope === 'REGULAR_STAFF'
            ? RuleCode::SOD_NO_INDEPENDENT_CHECKER->value
            : null;

        $approvalItem->forceFill([
            'tier_level' => 2,
            'status' => 'ESCALATED',
            'rule_code' => $ruleCode,
            'is_payroll_final' => true,
            'payroll_sub_batch' => $subBatchCode,
            'action_payload' => [
                'payroll_batch_id' => $batch->id,
                'batch_scope' => $batch->batch_scope,
                'period_year_month' => $batch->period_year_month,
            ],
        ])->save();

        $batch->forceFill([
            'status' => 'VERIFIED',
            'approval_item_id' => $approvalItem->id,
        ])->save();

        return [
            'ok' => true,
            'batch' => $batch->fresh(['branch', 'creator', 'items.employee']),
            'sod_routing' => $batch->batch_scope === 'REGULAR_STAFF'
                ? 'SOD_NO_INDEPENDENT_CHECKER_ESCALATED'
                : 'EXECUTIVE_OWNER_ESCALATED_TO_TA',
        ];
    }
}
