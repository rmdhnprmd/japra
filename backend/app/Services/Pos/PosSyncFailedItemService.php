<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\PosSyncFailedItem;
use App\Models\PosSyncInbox;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Sod\SodRuleEngine;
use Symfony\Component\HttpFoundation\Response;

/**
 * Orchestrates Sync Resolution Center (`pos_sync_failed_items`), including Cover-Shift TA escalation.
 */
final class PosSyncFailedItemService
{
    public function __construct(
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly PosSyncDiscardService $discardService,
        private readonly PosSyncResubmitService $resubmitService,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, item: PosSyncFailedItem, approval_item_id?: ?string, adhoc_opname_id?: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function resolve(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosSyncFailedItem $item,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($item->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $item->branch_id)];
        }

        if (! in_array($item->item_status, ['FAILED_PENDING', 'RESUBMITTED'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SYNC_ITEM_ALREADY_RESOLVED',
                'message' => "Sync item {$item->receipt_number} is already {$item->item_status}.",
            ];
        }

        $action = strtoupper((string) $data['resolution_action']);
        $isCoverShiftItem = (bool) ($item->payload['is_cover_shift'] ?? false);

        // PRD 04: If failed tx occurred during BM's Cover Shift, resolution escalates to Tenant Admin
        if ($isCoverShiftItem && ! $actor->isTenantAdmin()) {
            $approval = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'POS_SYNC_FAILED_COVER_SHIFT',
                'subject_id' => $item->id,
                'subject_reference' => $item->receipt_number,
                'subject_summary' => "Cover-Shift Failed Sync {$item->receipt_number} ({$action})",
                'amount' => (float) ($item->payload['total_amount'] ?? 0),
                'action_payload' => $data,
            ], $ipAddress);

            if (! $approval['ok']) {
                return ['ok' => false, 'status' => $approval['status'], 'block' => $approval['block']];
            }

            /** @var ApprovalItem $apItem */
            $apItem = $approval['item'];
            $apItem->forceFill([
                'tier_level' => 2,
                'status' => 'ESCALATED',
                'rule_code' => RuleCode::SOD_SELF_APPROVAL->value,
            ])->save();

            $item->forceFill([
                'item_status' => 'RESUBMITTED',
                'resolution_action' => $action,
                'approval_item_id' => $apItem->id,
            ])->save();

            return ['ok' => true, 'item' => $item->fresh(), 'approval_item_id' => $apItem->id];
        }

        return $this->applyResolution($tenant, $branch, $actor, $item, $action, $data, $ipAddress);
    }

    public function applyApprovedCoverShift(ApprovalItem $approvalItem, string $outcome, User $taActor): void
    {
        $item = PosSyncFailedItem::query()
            ->where('tenant_id', $approvalItem->tenant_id)
            ->lockForUpdate()
            ->find($approvalItem->subject_id);

        if (! $item instanceof PosSyncFailedItem || $outcome !== 'APPROVED') {
            return;
        }

        $branch = Branch::query()->where('tenant_id', $approvalItem->tenant_id)->findOrFail($item->branch_id);
        $tenant = Tenant::query()->findOrFail($approvalItem->tenant_id);
        $payload = is_array($approvalItem->action_payload) ? $approvalItem->action_payload : [];
        $action = strtoupper((string) ($payload['resolution_action'] ?? $item->resolution_action ?? 'RETRY_MASTER_SYNC'));

        $this->applyResolution($tenant, $branch, $taActor, $item, $action, $payload, null);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, item: PosSyncFailedItem, adhoc_opname_id?: ?string}|array{ok: false, status: int, error?: string, message?: string}
     */
    private function applyResolution(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosSyncFailedItem $item,
        string $action,
        array $data,
        ?string $ipAddress,
    ): array {
        /** @var PosSyncInbox $parentInbox */
        $parentInbox = PosSyncInbox::query()->where('tenant_id', $tenant->id)->findOrFail($item->pos_sync_inbox_id);

        if ($action === 'DISCARD_SUSPENSE') {
            return $this->discardService->discardToSuspense($tenant, $branch, $actor, $item, $parentInbox, $data, $ipAddress);
        }

        return $this->resubmitService->resubmit($tenant, $branch, $actor, $item, $parentInbox, $action, $data, $ipAddress);
    }
}
