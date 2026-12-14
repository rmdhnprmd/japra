<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\ApprovalItem;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\AbstractDocumentTraceService;
use App\Services\Shared\Documents\DocumentReminderService;

/**
 * Shared helpers for Inventory document trace builders (Branch Transfers & Stock Opnames).
 */
abstract class AbstractInventoryDocumentTraceBuilder extends AbstractDocumentTraceService
{
    public function __construct(
        ?OperationalAccessGuard $accessGuard = null,
        protected readonly ?InventoryStageResponsibilityResolver $stageResponsibilityResolver = null,
        ?DocumentReminderService $reminderService = null,
    ) {
        parent::__construct($accessGuard, $reminderService);
    }

    protected function loadLatestApproval(string $tenantId, string $subjectType, string $subjectId): ?ApprovalItem
    {
        return ApprovalItem::query()
            ->with('decider:id,full_name,avatar_data_url')
            ->where('tenant_id', $tenantId)
            ->where('subject_type', $subjectType)
            ->where('subject_id', $subjectId)
            ->orderByDesc('created_at')
            ->first();
    }

    /**
     * @return array<string, ApprovalItem>
     */
    protected function hydrateActiveApprovals(
        Tenant $tenant,
        string $subjectType,
        string $subjectId,
        ?ApprovalItem $approval,
        bool $isPendingApproval,
    ): array {
        if ($this->stageResponsibilityResolver === null) {
            return [];
        }

        $activeApprovals = $this->stageResponsibilityResolver->loadActiveApprovals($tenant->id, [$subjectId]);
        $key = $subjectType.':'.$subjectId;

        if ($approval instanceof ApprovalItem && ! isset($activeApprovals[$key]) && $isPendingApproval) {
            $activeApprovals[$key] = $approval;
        }

        return $activeApprovals;
    }

    /**
     * @return array<string, mixed>
     */
    protected function buildApprovalDocumentPill(ApprovalItem $approval, string $meta): array
    {
        return [
            'id' => $approval->id,
            'number' => 'Approval '.substr($approval->id, 0, 8),
            'status' => $approval->status ?? 'PENDING',
            'href' => '/approvals/'.$approval->id,
            'is_current' => false,
            'meta' => $meta,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    protected function buildJournalDocumentPill(JournalEntry $journal, string $meta): array
    {
        return [
            'id' => $journal->id,
            'number' => $journal->journal_number,
            'status' => $journal->status ?? 'POSTED',
            'href' => '/finance/journals/'.$journal->id,
            'is_current' => false,
            'meta' => $meta,
        ];
    }
}
