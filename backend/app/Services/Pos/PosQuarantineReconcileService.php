<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\QuarantinedOfflineBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Reconciles `quarantined_offline_batches` by Accountant (<= Manager Limit) or escalates to Tenant Admin.
 */
final class PosQuarantineReconcileService
{
    public function __construct(
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly SodRuleEngine $sodEngine,
        private readonly PosQuarantineDecisionExecutor $executor,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, batch: QuarantinedOfflineBatch, approval_item_id?: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function reconcile(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        QuarantinedOfflineBatch $batch,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($batch->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $batch->branch_id)];
        }

        if ($batch->status !== 'PENDING_REVIEW') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'BATCH_ALREADY_RECONCILED', 'message' => "Quarantined batch is already {$batch->status}."];
        }

        $decision = strtoupper((string) $data['decision']);
        $actor->loadMissing('roles');
        $isTa = $actor->isTenantAdmin();
        $hasAccountant = $this->roleDirectory->hasActiveAccountant($tenant->id, $branch->id);

        // Tech 02 §5: Accountant (<= Manager Limit); 0-Accountant branches or > Manager Limit escalate to TA
        $managerLimit = (float) (DB::table('approval_rules')
            ->where('tenant_id', $tenant->id)
            ->where('transaction_type', 'POS_QUARANTINE_RECONCILE')
            ->value('manager_limit') ?? 10000000.0);

        if (! $isTa && (! $hasAccountant || ! $actor->hasRole('ACCOUNTANT') || (float) $batch->total_amount > $managerLimit)) {
            $approval = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'POS_QUARANTINE_RECONCILE',
                'subject_id' => $batch->id,
                'subject_reference' => 'QRN-'.substr($batch->quarantine_batch_id, 0, 8),
                'subject_summary' => "Reconcile Quarantined POS Batch ({$batch->receipt_count} receipts, Rp ".number_format((float) $batch->total_amount, 0, ',', '.').") -> {$decision}",
                'amount' => (float) $batch->total_amount,
                'action_payload' => $data,
            ], $ipAddress);

            if (! $approval['ok']) {
                return ['ok' => false, 'status' => $approval['status'], 'block' => $approval['block']];
            }

            /** @var ApprovalItem $apItem */
            $apItem = $approval['item'];
            $apItem->forceFill(['tier_level' => 2, 'status' => 'ESCALATED', 'rule_code' => RuleCode::SOD_NO_INDEPENDENT_CHECKER->value])->save();
            $batch->forceFill(['approval_item_id' => $apItem->id])->save();

            return ['ok' => true, 'batch' => $batch->fresh('items'), 'approval_item_id' => $apItem->id];
        }

        $this->executor->execute($tenant, $branch, $actor, $batch, $decision, $data, $ipAddress);

        return ['ok' => true, 'batch' => $batch->fresh('items')];
    }

    public function applyApproved(ApprovalItem $approvalItem, string $outcome, User $taActor): void
    {
        $batch = QuarantinedOfflineBatch::query()
            ->where('tenant_id', $approvalItem->tenant_id)
            ->lockForUpdate()
            ->find($approvalItem->subject_id);

        if (! $batch instanceof QuarantinedOfflineBatch || $batch->status !== 'PENDING_REVIEW' || $outcome !== 'APPROVED') {
            return;
        }

        $tenant = Tenant::query()->findOrFail($approvalItem->tenant_id);
        $branch = Branch::query()->where('tenant_id', $approvalItem->tenant_id)->findOrFail($batch->branch_id);
        $payload = is_array($approvalItem->action_payload) ? $approvalItem->action_payload : [];
        $decision = strtoupper((string) ($payload['decision'] ?? 'FORCE_COMMIT_TO_ACTIVE_LEDGER'));

        $this->executor->execute($tenant, $branch, $taActor, $batch, $decision, $payload, null);
    }
}
