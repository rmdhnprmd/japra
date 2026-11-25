<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\PayrollBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingPeriodGuard;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Hr\HrAccessService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Executes Step 2 Payroll Verification by an independent Branch Accountant (REGULAR_STAFF only)
 * and routes the verified batch into Approvals > Payroll final (PRD 05 §6.7.3, PRD 18 §6).
 */
final class VerifyPayrollBatchAction
{
    public function __construct(
        private readonly HrAccessService $hrAccess,
        private readonly AccountingPeriodGuard $periodGuard,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, batch: PayrollBatch, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PayrollBatch $batch,
        ?string $ipAddress = null,
    ): array {
        $actor->loadMissing('roles');

        if ($batch->branch_id !== null && $batch->branch_id !== $branch->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch($branch->id, (string) $batch->branch_id),
            ];
        }

        if ($batch->batch_scope !== 'REGULAR_STAFF') {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->hrAccess->payrollSelfActionBlocked(
                    'Accountants and branch staff are strictly blocked from verifying Executive or Owner payroll sub-batches.',
                    ['batch_id' => $batch->id, 'scope' => $batch->batch_scope],
                ),
            ];
        }

        $actorInBatch = $batch->items()
            ->whereHas('employee', static fn ($q) => $q->where('user_id', $actor->id))
            ->exists();
        if ($actorInBatch) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->hrAccess->payrollSelfActionBlocked(
                    'You cannot verify a payroll batch that includes your own salary.',
                    ['batch_id' => $batch->id, 'actor_id' => $actor->id],
                ),
            ];
        }

        if ($batch->created_by === $actor->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard($batch->created_by, $actor->id),
            ];
        }

        if (! in_array($batch->status, ['DRAFT', 'SUBMITTED'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PAYROLL_NOT_VERIFIABLE',
                'message' => "Payroll batch in status {$batch->status} cannot be verified.",
            ];
        }

        $periodCheck = $this->periodGuard->assertPostingAllowed($tenant->id, $branch->id, Carbon::parse("{$batch->period_year_month}-01"));
        if (! $periodCheck['ok']) {
            return ['ok' => false, 'status' => $periodCheck['status'], 'block' => $periodCheck['block']];
        }

        $maker = User::query()->where('tenant_id', $tenant->id)->find($batch->created_by) ?? $actor;
        $res = $this->approvalWorkflow->submit($tenant, $maker, $branch, [
            'subject_type' => 'PAYROLL_FINAL',
            'subject_id' => $batch->id,
            'subject_reference' => $batch->batch_number,
            'subject_summary' => "Verified Regular Staff Payroll {$batch->period_year_month}",
            'amount' => (float) $batch->total_net_amount,
            'is_payroll_final' => true,
            'payroll_sub_batch' => 'REGULAR',
        ], $ipAddress);

        if (! $res['ok']) {
            return ['ok' => false, 'status' => $res['status'], 'block' => $res['block']];
        }

        /** @var ApprovalItem $approvalItem */
        $approvalItem = $res['item'];

        DB::transaction(function () use ($tenant, $branch, $actor, $batch, $approvalItem, $ipAddress): void {
            $approvalItem->forceFill([
                'tier_level' => 2,
                'status' => 'ESCALATED',
                'is_payroll_final' => true,
                'payroll_sub_batch' => 'REGULAR',
                'action_payload' => [
                    'payroll_batch_id' => $batch->id,
                    'batch_scope' => $batch->batch_scope,
                    'verified_by' => $actor->id,
                ],
            ])->save();

            $batch->forceFill([
                'status' => 'VERIFIED',
                'verified_by' => $actor->id,
                'verified_at' => now(),
                'approval_item_id' => $approvalItem->id,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PAYROLL_VERIFIED',
                targetType: 'payroll_batch',
                targetId: $batch->id,
                auditMetadata: [
                    'batch_number' => $batch->batch_number,
                    'approval_item_id' => $approvalItem->id,
                ],
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'batch' => $batch->fresh(['branch', 'creator', 'verifier', 'items.employee']),
            'approval_item' => $approvalItem->fresh(['branch', 'maker']),
        ];
    }
}
