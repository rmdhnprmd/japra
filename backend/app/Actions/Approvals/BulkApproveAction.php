<?php

declare(strict_types=1);

namespace App\Actions\Approvals;

use App\Models\ApprovalItem;
use App\Models\ApprovalRule;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalRuleRegistry;
use App\Services\Approvals\ApprovalWorkflowService;

/**
 * Executes batch approval with preloaded ApprovalItems and ApprovalRules (zero N+1 queries).
 */
final class BulkApproveAction
{
    public function __construct(
        private readonly ApprovalWorkflowService $workflow,
        private readonly DecideApprovalAction $decideAction,
    ) {}

    /**
     * @param  list<array{id: string, version: int}>  $entries
     * @return array{approved_count: int, skipped_count: int, summary: string, approved_ids: list<string>, skipped: list<array<string, mixed>>}
     */
    public function execute(
        Tenant $tenant,
        User $actor,
        array $entries,
        string $decisionNotes,
        ?string $ipAddress = null,
    ): array {
        $ids = array_values(array_unique(array_map(
            static fn (array $entry): string => (string) $entry['id'],
            $entries,
        )));

        $itemsById = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('id', $ids)
            ->with(['branch', 'maker', 'decider'])
            ->get()
            ->keyBy('id');

        $tenantRules = ApprovalRule::query()
            ->where('tenant_id', $tenant->id)
            ->orderBy('transaction_type')
            ->get();

        $rulesByType = $tenantRules->keyBy(static fn (ApprovalRule $rule): string => strtoupper($rule->transaction_type));
        $fallbackRule = $tenantRules->first();

        $approvedIds = [];
        $skipped = [];

        foreach ($entries as $entry) {
            $itemId = (string) $entry['id'];
            $item = $itemsById->get($itemId);

            if (! $item instanceof ApprovalItem) {
                $skipped[] = [
                    'id' => $itemId,
                    'reason' => 'Approval item not found.',
                    'rule_code' => null,
                ];

                continue;
            }

            $normalizedSubject = strtoupper(trim((string) $item->subject_type));
            $rule = $rulesByType->get($normalizedSubject)
                ?? $rulesByType->get(ApprovalRuleRegistry::ruleTypeForSubject($normalizedSubject))
                ?? $fallbackRule;
            $managerLimit = $rule instanceof ApprovalRule
                ? (float) $rule->manager_limit
                : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;

            $bulkCheck = $this->workflow->evaluateBulkEligibility($item, $managerLimit);
            if (! $bulkCheck['eligible']) {
                $skipped[] = [
                    'id' => $item->id,
                    'subject_reference' => $item->subject_reference,
                    'reason' => (string) ($bulkCheck['reason'] ?? 'Not eligible for bulk approval.'),
                    'rule_code' => 'BULK_APPROVE_INELIGIBLE',
                ];

                continue;
            }

            $decision = $this->decideAction->execute(
                workflow: $this->workflow,
                tenant: $tenant,
                actor: $actor,
                item: $item,
                decision: 'APPROVE',
                input: [
                    'version' => (int) $entry['version'],
                    'decision_notes' => $decisionNotes,
                ],
                ipAddress: $ipAddress,
                preloadedRule: $rule instanceof ApprovalRule ? $rule : null,
                hasPreloadedRule: true,
            );

            if (! $decision['ok']) {
                $skipped[] = [
                    'id' => $item->id,
                    'subject_reference' => $item->subject_reference,
                    'reason' => isset($decision['block'])
                        ? $decision['block']->userMessage
                        : (string) ($decision['message'] ?? 'Skipped due to rule check.'),
                    'rule_code' => isset($decision['block'])
                        ? $decision['block']->ruleCode->value
                        : (string) ($decision['error'] ?? null),
                ];

                continue;
            }

            if (! empty($decision['escalated'])) {
                $skipped[] = [
                    'id' => $item->id,
                    'subject_reference' => $item->subject_reference,
                    'reason' => 'Auto-escalated to Tenant Admin after in-flight Manager Limit check.',
                    'rule_code' => 'MANAGER_LIMIT_EXCEEDED',
                ];

                continue;
            }

            $approvedIds[] = $item->id;
        }

        $approvedCount = count($approvedIds);
        $skippedCount = count($skipped);

        return [
            'approved_count' => $approvedCount,
            'skipped_count' => $skippedCount,
            'summary' => "{$approvedCount} approved, {$skippedCount} skipped",
            'approved_ids' => $approvedIds,
            'skipped' => $skipped,
        ];
    }
}
