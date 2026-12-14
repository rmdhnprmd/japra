<?php

declare(strict_types=1);

namespace App\Services\Finance;

use App\Models\AccountingPeriod;
use App\Models\ApprovalItem;
use App\Models\BankReconciliation;
use App\Models\EmployeeShortageClaim;
use App\Models\JournalEntry;
use App\Models\TaxAmendmentRecord;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\AbstractDocumentTraceService;
use App\Services\Shared\Documents\DocumentReminderService;

/**
 * Builds canonical DocumentTraceDto timelines with responsibility and 4h cooldown reminders
 * for Finance entities: Journal Entries, Bank Reconciliations, Accounting Periods,
 * Employee Shortage Claims, and Tax Amendment Records.
 */
final class FinanceDocumentTraceService extends AbstractDocumentTraceService
{
    public function __construct(
        ?OperationalAccessGuard $accessGuard = null,
        private readonly ?FinanceStageResponsibilityResolver $stageResponsibilityResolver = null,
        ?DocumentReminderService $reminderService = null,
    ) {
        parent::__construct($accessGuard, $reminderService);
    }

    /** @return array<string, mixed> */
    public function forJournalEntry(JournalEntry $entry, ?User $actor = null): array
    {
        if ($entry->exists) {
            $entry->loadMissing([
                'creator:id,full_name,avatar_data_url',
                'lines',
                'reversalEntry:id,journal_number,posting_date,created_at,created_by',
                'parentEntry:id,journal_number,posting_date,created_at',
            ]);
        }

        $totalDebit = (float) $entry->lines->sum('debit');
        $postingMeta = $entry->posting_date?->format('Y-m-d') ?? $this->formatShortDate($entry->created_at);
        $entryPill = [
            'id' => $entry->id,
            'number' => $entry->journal_number,
            'status' => $entry->status,
            'href' => '/finance/journals/'.$entry->id,
            'is_current' => true,
            'meta' => $postingMeta,
        ];

        // Case 1: Reversal journal entry pointing back to original journal
        if ($entry->source_type === 'REVERSAL' && $entry->parentEntry instanceof JournalEntry) {
            $parent = $entry->parentEntry;
            $steps = [
                [
                    'key' => 'original_journal',
                    'icon_key' => 'file-text',
                    'label' => 'Original Journal',
                    'status' => 'completed',
                    'status_label' => 'Posted (Reversed)',
                    'timestamp' => ($parent->created_at ?? $parent->posting_date)?->toIso8601String(),
                    'actor_name' => null,
                    'metric_text' => $parent->journal_number,
                    'explainer_text' => sprintf('Original entry %s was reversed by %s.', $parent->journal_number, $entry->journal_number),
                    'is_current_stage' => false,
                    'documents' => [[
                        'id' => $parent->id,
                        'number' => $parent->journal_number,
                        'status' => $parent->status ?? 'POSTED',
                        'href' => '/finance/journals/'.$parent->id,
                        'is_current' => false,
                        'meta' => $parent->posting_date?->format('Y-m-d'),
                    ]],
                    'next_action' => null,
                ],
                [
                    'key' => 'reversal_journal',
                    'icon_key' => 'rotate-ccw',
                    'label' => 'Reversal Posted',
                    'status' => 'completed',
                    'status_label' => 'Posted',
                    'timestamp' => $entry->created_at?->toIso8601String(),
                    'actor_name' => $entry->creator?->full_name,
                    'actor_avatar_data_url' => $entry->creator?->avatar_data_url,
                    'metric_text' => sprintf('%s · %d lines', $this->formatIdr($totalDebit), $entry->lines->count()),
                    'explainer_text' => sprintf('Append-only contra reversal %s posted cleanly to General Ledger.', $entry->journal_number),
                    'is_current_stage' => true,
                    'documents' => [$entryPill],
                    'next_action' => null,
                ],
            ];

            return [
                'flow_key' => 'finance_journal',
                'flow_variant' => 'standard',
                'current_stage_key' => 'reversal_journal',
                'current_document_id' => $entry->id,
                'progress_percent' => 100,
                'summary_text' => sprintf('Reversal entry %s contra-posted against %s.', $entry->journal_number, $parent->journal_number),
                'steps' => $steps,
            ];
        }

        $steps = [];

        // Case 2: Manual Journal with upstream ApprovalItem OR System-posted source trigger
        if ($entry->source_type === 'MANUAL') {
            $approvalDocs = $entry->source_id !== null ? [[
                'id' => (string) $entry->source_id,
                'number' => 'Approval '.substr((string) $entry->source_id, 0, 8),
                'status' => 'APPROVED',
                'href' => '/approvals/'.$entry->source_id,
                'is_current' => false,
                'meta' => 'Manual Journal',
            ]] : [];

            $steps[] = [
                'key' => 'approval',
                'icon_key' => 'shield-check',
                'label' => 'Manual Approval',
                'status' => 'completed',
                'status_label' => 'Approved',
                'timestamp' => $entry->created_at?->toIso8601String(),
                'actor_name' => $entry->creator?->full_name,
                'actor_avatar_data_url' => $entry->creator?->avatar_data_url,
                'metric_text' => 'Governance Cleared',
                'explainer_text' => 'Manual journal entry passed SoD approval before GL posting.',
                'is_current_stage' => false,
                'documents' => $approvalDocs,
                'next_action' => null,
            ];
        } else {
            $sourceDoc = $this->resolveJournalSourcePill($entry);
            $steps[] = [
                'key' => 'source',
                'icon_key' => 'file-text',
                'label' => 'Source Event',
                'status' => 'completed',
                'status_label' => $this->humanizeStatus($entry->source_type),
                'timestamp' => ($entry->transaction_date ?? $entry->created_at)?->toIso8601String(),
                'actor_name' => $entry->creator?->full_name,
                'actor_avatar_data_url' => $entry->creator?->avatar_data_url,
                'metric_text' => $entry->source_type,
                'explainer_text' => sprintf('Automatically generated from %s event.', $this->humanizeStatus($entry->source_type)),
                'is_current_stage' => false,
                'documents' => $sourceDoc !== null ? [$sourceDoc] : [],
                'next_action' => null,
            ];
        }

        $hasReversal = $entry->relationLoaded('reversalEntry')
            ? $entry->reversalEntry instanceof JournalEntry
            : ($entry->exists && $entry->reversalEntry instanceof JournalEntry);
        $steps[] = [
            'key' => 'posted',
            'icon_key' => 'scale',
            'label' => 'GL Posted',
            'status' => 'completed',
            'status_label' => $hasReversal ? 'Posted (Reversed)' : 'Posted',
            'timestamp' => $entry->created_at?->toIso8601String(),
            'actor_name' => $entry->creator?->full_name,
            'actor_avatar_data_url' => $entry->creator?->avatar_data_url,
            'metric_text' => sprintf('%s · %d lines', $this->formatIdr($totalDebit), $entry->lines->count()),
            'explainer_text' => $hasReversal
                ? sprintf('%s was posted to GL and subsequently reversed.', $entry->journal_number)
                : sprintf('%s is immutably posted to the append-only General Ledger.', $entry->journal_number),
            'is_current_stage' => ! $hasReversal,
            'documents' => [$entryPill],
            'next_action' => null,
        ];

        if ($hasReversal) {
            /** @var JournalEntry $rev */
            $rev = $entry->reversalEntry;
            $steps[] = [
                'key' => 'reversal',
                'icon_key' => 'rotate-ccw',
                'label' => 'Reversed By Contra',
                'status' => 'completed',
                'status_label' => 'Reversed',
                'timestamp' => $rev->created_at?->toIso8601String(),
                'actor_name' => null,
                'metric_text' => $rev->journal_number,
                'explainer_text' => sprintf('Reversed by contra journal %s.', $rev->journal_number),
                'is_current_stage' => true,
                'documents' => [[
                    'id' => $rev->id,
                    'number' => $rev->journal_number,
                    'status' => $rev->status ?? 'POSTED',
                    'href' => '/finance/journals/'.$rev->id,
                    'is_current' => false,
                    'meta' => $rev->posting_date?->format('Y-m-d'),
                ]],
                'next_action' => null,
            ];
        }

        $sla = $entry->source_type === 'MANUAL' && $entry->source_id !== null
            ? $this->resolveDocumentSlaByApprovalId($entry->tenant_id, (string) $entry->source_id)
            : null;

        return [
            'flow_key' => 'finance_journal',
            'flow_variant' => 'standard',
            'current_stage_key' => $hasReversal ? 'reversal' : 'posted',
            'current_document_id' => $entry->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => $hasReversal
                ? sprintf('%s posted (%s) and reversed by %s.', $entry->journal_number, $this->formatIdr($totalDebit), $entry->reversalEntry->journal_number)
                : sprintf('%s posted (%s) with %d balanced lines.', $entry->journal_number, $this->formatIdr($totalDebit), $entry->lines->count()),
            'sla' => $sla,
            'steps' => $steps,
        ];
    }

    /** @return array<string, mixed> */
    public function forBankReconciliation(
        BankReconciliation $rec,
        ?User $actor = null,
        ?ApprovalItem $activeApproval = null,
        ?JournalEntry $adjustmentJournal = null,
    ): array {
        $resolvedActor = $this->resolveActor($actor);
        if ($rec->exists) {
            $rec->loadMissing(['lines', 'reconciler:id,full_name,avatar_data_url', 'approver:id,full_name,avatar_data_url']);
        }

        $tenant = $rec->exists ? $this->resolveTenantModel($rec->tenant_id) : null;
        $activeApprovals = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? ($activeApproval instanceof ApprovalItem
                ? ['BANK_RECONCILIATION_ADJ:'.$rec->id => $activeApproval]
                : $this->stageResponsibilityResolver->loadActiveApprovals($tenant->id, [$rec->id]))
            : [];

        $resolvedApproval = $activeApprovals['BANK_RECONCILIATION_ADJ:'.$rec->id] ?? $activeApproval;
        $lineCount = $rec->lines->count();
        $matchedCount = $rec->lines->where('is_matched', true)->count();
        $diff = (float) $rec->difference_amount;
        $absDiff = abs($diff);

        $statementStep = [
            'key' => 'statement',
            'icon_key' => 'file-text',
            'label' => 'Statement Imported',
            'status' => 'completed',
            'status_label' => 'Imported',
            'timestamp' => $rec->created_at?->toIso8601String(),
            'actor_name' => $rec->reconciler?->full_name,
            'actor_avatar_data_url' => $rec->reconciler?->avatar_data_url,
            'metric_text' => sprintf('%d lines · Ending %s', $lineCount, $this->formatIdr((float) $rec->statement_ending_balance)),
            'explainer_text' => sprintf('Bank statement dated %s loaded for reconciliation.', $rec->statement_date?->format('Y-m-d') ?? '-'),
            'is_current_stage' => false,
            'documents' => [[
                'id' => $rec->id,
                'number' => $rec->reconciliation_number,
                'status' => $rec->status,
                'href' => '/finance/cash-bank/reconciliations/'.$rec->id,
                'is_current' => true,
                'meta' => $rec->statement_date?->format('Y-m-d'),
            ]],
            'next_action' => null,
        ];

        $isMatchingActive = in_array($rec->status, ['IN_PROGRESS', 'DRAFT'], true);
        $matchingStep = [
            'key' => 'matching',
            'icon_key' => 'scale',
            'label' => 'Matching & Variance',
            'status' => $isMatchingActive ? 'active' : ($rec->status === 'CANCELLED' ? 'cancelled' : 'completed'),
            'status_label' => $isMatchingActive ? 'In Progress' : ($rec->status === 'CANCELLED' ? 'Cancelled' : 'Matched'),
            'timestamp' => ($isMatchingActive ? $rec->created_at : ($rec->reconciled_at ?? $rec->created_at))?->toIso8601String(),
            'actor_name' => $rec->reconciler?->full_name,
            'actor_avatar_data_url' => $rec->reconciler?->avatar_data_url,
            'metric_text' => sprintf('%d/%d matched · Variance %s', $matchedCount, $lineCount, $this->formatIdr($diff)),
            'explainer_text' => $isMatchingActive
                ? 'Match statement entries against posted Cash & Bank ledger lines and resolve any variance.'
                : sprintf('Statement matching submitted with ending variance of %s.', $this->formatIdr($diff)),
            'is_current_stage' => $isMatchingActive,
            'documents' => [],
            'next_action' => null,
        ];

        if ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $resp = $this->stageResponsibilityResolver->resolveBankRecMatchingStage($tenant, $rec, $resolvedActor);
            $matchingStep = $this->attachResponsibilityAndReminder(
                $matchingStep,
                $tenant,
                'BANK_RECONCILIATION',
                $rec->id,
                'matching',
                $resolvedActor,
                $resp,
            );
        }

        $hasVarianceOrApproval = $absDiff >= 0.01
            || $rec->status === 'PENDING_APPROVAL'
            || $resolvedApproval instanceof ApprovalItem
            || $adjustmentJournal instanceof JournalEntry;

        $steps = [$statementStep, $matchingStep];
        $currentStageKey = $isMatchingActive ? 'matching' : 'reconciled';

        if ($hasVarianceOrApproval) {
            $isApprovalActive = $rec->status === 'PENDING_APPROVAL'
                || ($resolvedApproval instanceof ApprovalItem && $rec->status !== 'RECONCILED');
            $varStatus = match (true) {
                $rec->status === 'RECONCILED' => 'completed',
                $rec->status === 'CANCELLED' => 'cancelled',
                $isApprovalActive => 'active',
                default => 'pending',
            };
            if ($isApprovalActive) {
                $currentStageKey = 'variance_approval';
            }

            $varianceStep = [
                'key' => 'variance_approval',
                'icon_key' => 'shield-check',
                'label' => 'Variance Approval',
                'status' => $varStatus,
                'status_label' => match ($varStatus) {
                    'completed' => 'Approved',
                    'active' => 'Pending Approval',
                    'cancelled' => 'Cancelled',
                    default => 'Required Before Finalize',
                },
                'timestamp' => ($rec->approver !== null ? $rec->reconciled_at : $resolvedApproval?->created_at)?->toIso8601String(),
                'actor_name' => $rec->approver?->full_name,
                'actor_avatar_data_url' => $rec->approver?->avatar_data_url,
                'metric_text' => sprintf('Variance %s', $this->formatIdr($absDiff)),
                'explainer_text' => $isApprovalActive
                    ? 'Non-zero bank reconciliation variance requires Governance approval before posting the GL adjustment.'
                    : ($varStatus === 'completed'
                        ? 'Bank variance adjustment approved.'
                        : 'Non-zero variance must be escalated through Approval Inbox when finalizing.'),
                'is_current_stage' => $isApprovalActive,
                'documents' => $resolvedApproval instanceof ApprovalItem ? [[
                    'id' => $resolvedApproval->id,
                    'number' => $resolvedApproval->subject_reference ?: 'Approval '.substr($resolvedApproval->id, 0, 8),
                    'status' => $resolvedApproval->status,
                    'href' => '/approvals/'.$resolvedApproval->id,
                    'is_current' => false,
                    'meta' => sprintf('Tier %d', (int) $resolvedApproval->tier_level),
                ]] : [],
                'next_action' => null,
            ];

            if ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
                $resp = $this->stageResponsibilityResolver->resolveBankRecVarianceApprovalStage($tenant, $rec, $resolvedActor, $activeApprovals);
                $varianceStep = $this->attachResponsibilityAndReminder(
                    $varianceStep,
                    $tenant,
                    'BANK_RECONCILIATION',
                    $rec->id,
                    'variance_approval',
                    $resolvedActor,
                    $resp,
                );
            }

            $steps[] = $varianceStep;
        }

        $isReconciled = $rec->status === 'RECONCILED';
        $reconciledDocs = $adjustmentJournal instanceof JournalEntry ? [[
            'id' => $adjustmentJournal->id,
            'number' => $adjustmentJournal->journal_number,
            'status' => $adjustmentJournal->status,
            'href' => '/finance/journals/'.$adjustmentJournal->id,
            'is_current' => false,
            'meta' => 'GL Adjustment',
        ]] : [];

        $steps[] = [
            'key' => 'reconciled',
            'icon_key' => 'file-check',
            'label' => 'Reconciled',
            'status' => $isReconciled ? 'completed' : ($rec->status === 'CANCELLED' ? 'cancelled' : 'pending'),
            'status_label' => $isReconciled ? 'Reconciled' : ($rec->status === 'CANCELLED' ? 'Cancelled' : 'Pending'),
            'timestamp' => $rec->reconciled_at?->toIso8601String(),
            'actor_name' => $rec->approver?->full_name ?? $rec->reconciler?->full_name,
            'actor_avatar_data_url' => ($rec->approver ?? $rec->reconciler)?->avatar_data_url,
            'metric_text' => $adjustmentJournal instanceof JournalEntry
                ? $adjustmentJournal->journal_number
                : ($isReconciled ? 'Zero-variance closed' : 'Awaiting completion'),
            'explainer_text' => $isReconciled
                ? 'Account book balance synchronized and reconciliation locked.'
                : 'Completed once matching balances out or variance adjustment posts to GL.',
            'is_current_stage' => $currentStageKey === 'reconciled',
            'documents' => $reconciledDocs,
            'next_action' => null,
        ];

        return [
            'flow_key' => 'finance_bank_reconciliation',
            'flow_variant' => 'standard',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $rec->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => sprintf(
                '%s · %d/%d lines matched · Variance %s.',
                $rec->reconciliation_number,
                $matchedCount,
                $lineCount,
                $this->formatIdr($diff),
            ),
            'sla' => $resolvedApproval instanceof ApprovalItem
                ? $this->buildDocumentSla($resolvedApproval, $tenant?->default_timezone)
                : $this->resolveDocumentSla(
                    $rec->tenant_id,
                    ['BANK_RECONCILIATION_ADJ'],
                    $rec->id,
                    $tenant?->default_timezone,
                ),
            'steps' => $steps,
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $guards
     * @return array<string, mixed>
     */
    public function forAccountingPeriod(
        AccountingPeriod $period,
        array $guards = [],
        ?User $actor = null,
        ?ApprovalItem $activeLockApproval = null,
        ?ApprovalItem $activeReopenApproval = null,
    ): array {
        $resolvedActor = $this->resolveActor($actor);
        if ($period->exists) {
            $period->loadMissing(['branch:id,code,name', 'locker:id,full_name,avatar_data_url', 'reopenRequester:id,full_name,avatar_data_url']);
        }

        $tenant = $period->exists ? $this->resolveTenantModel($period->tenant_id) : null;
        $activeApprovals = [];
        if ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            if ($activeLockApproval !== null || $activeReopenApproval !== null) {
                if ($activeLockApproval instanceof ApprovalItem) {
                    $activeApprovals['PERIOD_LOCK:'.$period->id] = $activeLockApproval;
                }
                if ($activeReopenApproval instanceof ApprovalItem) {
                    $activeApprovals['PERIOD_REOPEN:'.$period->id] = $activeReopenApproval;
                }
            } else {
                $activeApprovals = $this->stageResponsibilityResolver->loadActiveApprovals($tenant->id, [$period->id]);
            }
        }

        $lockApproval = $activeApprovals['PERIOD_LOCK:'.$period->id] ?? $activeLockApproval;
        $reopenApproval = $activeApprovals['PERIOD_REOPEN:'.$period->id] ?? $activeReopenApproval;

        $passedCount = collect($guards)->filter(static fn ($g): bool => (bool) ($g['passed'] ?? false))->count();
        $totalGuards = count($guards);

        $isOpenOrReopened = in_array($period->status, ['OPEN', 'REOPENED_48H'], true);
        $hasReopenHistoryOrState = $period->reopen_count > 0
            || $reopenApproval instanceof ApprovalItem
            || in_array($period->status, ['REOPENED_48H', 'PENDING_COMPLIANCE_CLEARANCE', 'REOPEN_REJECTED_BY_COMPLIANCE'], true);

        $lockStepStatus = $isOpenOrReopened ? 'active' : 'completed';
        $lockedStepStatus = match (true) {
            $period->status === 'LOCKED' => 'completed',
            $period->status === 'REOPEN_REJECTED_BY_COMPLIANCE' => 'cancelled',
            in_array($period->status, ['REOPENED_48H', 'PENDING_COMPLIANCE_CLEARANCE'], true) || $reopenApproval instanceof ApprovalItem => 'active',
            default => 'pending',
        };

        $currentStageKey = match (true) {
            $isOpenOrReopened => 'lock',
            $reopenApproval instanceof ApprovalItem => 'reopen',
            in_array($period->status, ['PENDING_COMPLIANCE_CLEARANCE', 'REOPEN_REJECTED_BY_COMPLIANCE'], true) => 'reopen',
            default => 'locked',
        };

        $openStep = [
            'key' => 'open',
            'icon_key' => 'file-text',
            'label' => 'Period Open',
            'status' => 'completed',
            'status_label' => 'Open for Posting',
            'timestamp' => null,
            'actor_name' => null,
            'metric_text' => $period->branch?->name ?? $period->period_year_month,
            'explainer_text' => sprintf('Accounting period %s initialized for %s.', $period->period_year_month, $period->branch?->name ?? 'Branch'),
            'is_current_stage' => false,
            'documents' => [[
                'id' => $period->id,
                'number' => $period->period_year_month,
                'status' => $period->status,
                'href' => '/finance/periods/'.$period->id,
                'is_current' => true,
                'meta' => $period->branch?->code,
            ]],
            'next_action' => null,
        ];

        $lockDocs = $lockApproval instanceof ApprovalItem ? [[
            'id' => $lockApproval->id,
            'number' => $lockApproval->subject_reference ?: 'Period Lock Approval',
            'status' => $lockApproval->status,
            'href' => '/approvals/'.$lockApproval->id,
            'is_current' => false,
            'meta' => sprintf('Tier %d', (int) $lockApproval->tier_level),
        ]] : [];

        $lockStep = [
            'key' => 'lock',
            'icon_key' => 'shield-check',
            'label' => 'Pre-Lock Guards & Lock',
            'status' => $lockStepStatus,
            'status_label' => match (true) {
                ! $isOpenOrReopened => 'Guards Cleared',
                $lockApproval instanceof ApprovalItem => 'Pending Lock Approval',
                $period->status === 'REOPENED_48H' => 'Awaiting Re-Lock',
                default => 'Ready to Lock',
            },
            'timestamp' => $isOpenOrReopened ? $lockApproval?->created_at?->toIso8601String() : $period->locked_at?->toIso8601String(),
            'actor_name' => $isOpenOrReopened ? null : $period->locker?->full_name,
            'actor_avatar_data_url' => $isOpenOrReopened ? null : $period->locker?->avatar_data_url,
            'metric_text' => $totalGuards > 0
                ? sprintf('%d/%d guards clear', $passedCount, $totalGuards)
                : $this->humanizeStatus($period->status),
            'explainer_text' => $lockApproval instanceof ApprovalItem
                ? '0-Accountant branch period lock submitted for Tenant Admin confirmation.'
                : ($isOpenOrReopened
                    ? '0-Override Pre-Lock Guards verify zero open shifts, unsynced devices, and pending audits.'
                    : 'All Pre-Lock Guards satisfied and period lock applied.'),
            'is_current_stage' => $currentStageKey === 'lock',
            'documents' => $lockDocs,
            'next_action' => null,
        ];

        if ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $resp = $this->stageResponsibilityResolver->resolvePeriodLockStage($tenant, $period, $resolvedActor, $activeApprovals);
            $lockStep = $this->attachResponsibilityAndReminder(
                $lockStep,
                $tenant,
                'ACCOUNTING_PERIOD',
                $period->id,
                'lock',
                $resolvedActor,
                $resp,
            );
        }

        $lockedStep = [
            'key' => 'locked',
            'icon_key' => 'file-check',
            'label' => 'Period Locked',
            'status' => $lockedStepStatus,
            'status_label' => match ($lockedStepStatus) {
                'completed' => 'Locked',
                'active' => $this->humanizeStatus($period->status),
                'cancelled' => 'Compliance Vetoed',
                default => 'Pending Lock',
            },
            'timestamp' => $period->locked_at?->toIso8601String(),
            'actor_name' => $period->locker?->full_name,
            'actor_avatar_data_url' => $period->locker?->avatar_data_url,
            'metric_text' => sprintf('Reopen count: %d', (int) $period->reopen_count),
            'explainer_text' => $lockedStepStatus === 'completed'
                ? 'General Ledger postings are blocked unless formally reopened by Tenant Admin.'
                : 'Ledger remains protected once all close checklists pass.',
            'is_current_stage' => $currentStageKey === 'locked',
            'documents' => [],
            'next_action' => null,
        ];

        $steps = [$openStep, $lockStep, $lockedStep];

        if ($hasReopenHistoryOrState) {
            $reopenStatus = match (true) {
                $reopenApproval instanceof ApprovalItem => 'active',
                $period->status === 'REOPENED_48H' => 'active',
                $period->status === 'PENDING_COMPLIANCE_CLEARANCE' => 'warning',
                $period->status === 'REOPEN_REJECTED_BY_COMPLIANCE' => 'cancelled',
                default => 'completed',
            };

            $reopenDocs = $reopenApproval instanceof ApprovalItem ? [[
                'id' => $reopenApproval->id,
                'number' => $reopenApproval->subject_reference ?: 'Period Reopen Request',
                'status' => $reopenApproval->status,
                'href' => '/approvals/'.$reopenApproval->id,
                'is_current' => false,
                'meta' => 'TA Only',
            ]] : [];

            $reopenExplainer = match (true) {
                $period->status === 'PENDING_COMPLIANCE_CLEARANCE' => '3rd+ reopen request requires external Platform Compliance Officer clearance before Tenant Admin can unlock.',
                $period->status === 'REOPEN_REJECTED_BY_COMPLIANCE' => 'Platform Compliance Officer permanently vetoed further reopening for this period.',
                $period->status === 'REOPENED_48H' => 'Period is temporarily open for a 48-hour adjustment window and must be re-locked.',
                $reopenApproval instanceof ApprovalItem => 'Tenant Admin (or Co-Admin) review required to reopen locked accounting period.',
                default => 'Previous period reopen window completed and period was re-locked.',
            };

            $reopenStep = [
                'key' => 'reopen',
                'icon_key' => 'rotate-ccw',
                'label' => 'Reopen Governance',
                'status' => $reopenStatus,
                'status_label' => match (true) {
                    $period->status === 'PENDING_COMPLIANCE_CLEARANCE' => 'Pending Platform Compliance',
                    $period->status === 'REOPEN_REJECTED_BY_COMPLIANCE' => 'Compliance Vetoed',
                    $period->status === 'REOPENED_48H' => '48h Reopen Active',
                    $reopenApproval instanceof ApprovalItem => 'Pending TA Reopen Approval',
                    default => 'Reopen History Recorded',
                },
                'timestamp' => ($period->compliance_decided_at ?? $period->reopen_requested_at)?->toIso8601String(),
                'actor_name' => $period->reopenRequester?->full_name,
                'actor_avatar_data_url' => $period->reopenRequester?->avatar_data_url,
                'metric_text' => $period->reopen_window_ends_at !== null
                    ? sprintf('Window ends %s · Count %d', $period->reopen_window_ends_at->format('Y-m-d H:i'), (int) $period->reopen_count)
                    : sprintf('Reopen count: %d', (int) $period->reopen_count),
                'explainer_text' => $reopenExplainer,
                'is_current_stage' => $currentStageKey === 'reopen',
                'documents' => $reopenDocs,
                'next_action' => null,
            ];

            if ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null && $period->status !== 'PENDING_COMPLIANCE_CLEARANCE') {
                $resp = $this->stageResponsibilityResolver->resolvePeriodReopenStage($tenant, $period, $resolvedActor, $activeApprovals);
                $reopenStep = $this->attachResponsibilityAndReminder(
                    $reopenStep,
                    $tenant,
                    'ACCOUNTING_PERIOD',
                    $period->id,
                    'reopen',
                    $resolvedActor,
                    $resp,
                );
            }

            $steps[] = $reopenStep;
        }

        return [
            'flow_key' => 'finance_period',
            'flow_variant' => 'standard',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $period->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => sprintf(
                'Period %s (%s) · Status: %s.',
                $period->period_year_month,
                $period->branch?->code ?? 'Branch',
                $this->humanizeStatus($period->status),
            ),
            'sla' => ($reopenApproval ?? $lockApproval) instanceof ApprovalItem
                ? $this->buildDocumentSla($reopenApproval ?? $lockApproval, $tenant?->default_timezone)
                : $this->resolveDocumentSla(
                    $period->tenant_id,
                    ['PERIOD_REOPEN', 'PERIOD_LOCK'],
                    $period->id,
                    $tenant?->default_timezone,
                ),
            'steps' => $steps,
        ];
    }

    /** @return array<string, mixed> */
    public function forShortageClaim(
        EmployeeShortageClaim $claim,
        ?User $actor = null,
        ?ApprovalItem $activeWriteOffApproval = null,
    ): array {
        $resolvedActor = $this->resolveActor($actor);
        if ($claim->exists) {
            $claim->loadMissing(['employeeUser:id,full_name,avatar_data_url', 'resolver:id,full_name,avatar_data_url', 'settlementJournalEntry:id,journal_number,posting_date']);
        }

        $tenant = $claim->exists ? $this->resolveTenantModel($claim->tenant_id) : null;
        $activeApprovals = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? ($activeWriteOffApproval instanceof ApprovalItem
                ? ['SHORTAGE_CLAIM_WRITE_OFF:'.$claim->id => $activeWriteOffApproval]
                : $this->stageResponsibilityResolver->loadActiveApprovals($tenant->id, [$claim->id]))
            : [];
        $writeOffApproval = $activeApprovals['SHORTAGE_CLAIM_WRITE_OFF:'.$claim->id] ?? $activeWriteOffApproval;

        $total = (float) $claim->total_claim_amount;
        $deducted = (float) $claim->deducted_amount;
        $remaining = (float) $claim->remaining_balance;
        $isClosed = in_array($claim->status, ['FULLY_SETTLED', 'WRITTEN_OFF'], true);

        $recordedStep = [
            'key' => 'recorded',
            'icon_key' => 'receipt',
            'label' => 'Claim Recorded',
            'status' => 'completed',
            'status_label' => $this->humanizeStatus($claim->source_type),
            'timestamp' => $claim->created_at?->toIso8601String(),
            'actor_name' => $claim->employeeUser?->full_name,
            'actor_avatar_data_url' => $claim->employeeUser?->avatar_data_url,
            'metric_text' => $this->formatIdr($total),
            'explainer_text' => sprintf(
                'Shortage claim for %s recorded from %s.',
                $claim->employeeUser?->full_name ?? 'Employee',
                $this->humanizeStatus($claim->source_type),
            ),
            'is_current_stage' => false,
            'documents' => [[
                'id' => $claim->id,
                'number' => 'CLM-'.substr($claim->id, 0, 8),
                'status' => $claim->status,
                'href' => '/finance/periods/shortage-claims/'.$claim->id,
                'is_current' => true,
                'meta' => $this->formatShortDate($claim->created_at),
            ]],
            'next_action' => null,
        ];

        $resStatus = match ($claim->status) {
            'FULLY_SETTLED', 'WRITTEN_OFF' => 'completed',
            'PARTIALLY_SETTLED' => 'partial',
            default => 'active',
        };

        $resDocs = $writeOffApproval instanceof ApprovalItem ? [[
            'id' => $writeOffApproval->id,
            'number' => $writeOffApproval->subject_reference ?: 'Write-Off Approval',
            'status' => $writeOffApproval->status,
            'href' => '/approvals/'.$writeOffApproval->id,
            'is_current' => false,
            'meta' => sprintf('Tier %d', (int) $writeOffApproval->tier_level),
        ]] : [];

        $resolutionStep = [
            'key' => 'resolution',
            'icon_key' => 'wallet',
            'label' => 'Settlement / Write-Off',
            'status' => $resStatus,
            'status_label' => $writeOffApproval instanceof ApprovalItem && ! $isClosed
                ? 'Pending Write-Off Approval'
                : $this->humanizeStatus($claim->status),
            'timestamp' => ($writeOffApproval?->created_at ?? $claim->resolved_at ?? $claim->updated_at)?->toIso8601String(),
            'actor_name' => $claim->resolver?->full_name,
            'actor_avatar_data_url' => $claim->resolver?->avatar_data_url,
            'metric_text' => $isClosed
                ? sprintf('%s settled', $this->formatIdr($total))
                : sprintf('Deducted %s · Remaining %s', $this->formatIdr($deducted), $this->formatIdr($remaining)),
            'explainer_text' => $writeOffApproval instanceof ApprovalItem && ! $isClosed
                ? 'Loss write-off escalation is awaiting Tier 2 Tenant Admin governance approval.'
                : ($isClosed
                    ? sprintf('Claim closed via %s.', $this->humanizeStatus($claim->settlement_method ?? $claim->status))
                    : 'Resolve via Cash Deposit, PP 36/2021 capped Payroll Deduction (max 50%), or Write-Off Escalation.'),
            'is_current_stage' => ! $isClosed,
            'documents' => $resDocs,
            'next_action' => null,
        ];

        if ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $resp = $this->stageResponsibilityResolver->resolveShortageClaimStage($tenant, $claim, $resolvedActor, $activeApprovals);
            $resolutionStep = $this->attachResponsibilityAndReminder(
                $resolutionStep,
                $tenant,
                'SHORTAGE_CLAIM',
                $claim->id,
                'resolution',
                $resolvedActor,
                $resp,
            );
        }

        $journal = $claim->settlementJournalEntry;
        $settledDocs = $journal instanceof JournalEntry ? [[
            'id' => $journal->id,
            'number' => $journal->journal_number,
            'status' => $journal->status,
            'href' => '/finance/journals/'.$journal->id,
            'is_current' => false,
            'meta' => 'Settlement GL',
        ]] : [];

        $settledStep = [
            'key' => 'settled',
            'icon_key' => 'file-check',
            'label' => 'Closed',
            'status' => $isClosed ? 'completed' : 'pending',
            'status_label' => $isClosed ? $this->humanizeStatus($claim->status) : 'Pending Closure',
            'timestamp' => $isClosed ? $claim->resolved_at?->toIso8601String() : null,
            'actor_name' => $claim->resolver?->full_name,
            'actor_avatar_data_url' => $claim->resolver?->avatar_data_url,
            'metric_text' => $journal instanceof JournalEntry
                ? $journal->journal_number
                : ($isClosed ? 'Zero remaining balance' : sprintf('%s remaining', $this->formatIdr($remaining))),
            'explainer_text' => $isClosed
                ? 'Employee shortage claim has been fully settled or formally written off.'
                : 'Closed once remaining balance reaches zero or write-off is approved.',
            'is_current_stage' => $isClosed,
            'documents' => $settledDocs,
            'next_action' => null,
        ];

        $steps = [$recordedStep, $resolutionStep, $settledStep];

        return [
            'flow_key' => 'finance_shortage_claim',
            'flow_variant' => 'standard',
            'current_stage_key' => $isClosed ? 'settled' : 'resolution',
            'current_document_id' => $claim->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => sprintf(
                'CLM-%s (%s) · %s total · %s remaining.',
                substr($claim->id, 0, 8),
                $claim->employeeUser?->full_name ?? 'Employee',
                $this->formatIdr($total),
                $this->formatIdr($remaining),
            ),
            'sla' => $writeOffApproval instanceof ApprovalItem
                ? $this->buildDocumentSla($writeOffApproval, $tenant?->default_timezone)
                : $this->resolveDocumentSla(
                    $claim->tenant_id,
                    ['SHORTAGE_CLAIM_WRITE_OFF'],
                    $claim->id,
                    $tenant?->default_timezone,
                ),
            'steps' => $steps,
        ];
    }

    /** @return array<string, mixed> */
    public function forTaxAmendment(TaxAmendmentRecord $record, ?User $actor = null): array
    {
        $resolvedActor = $this->resolveActor($actor);
        if ($record->exists) {
            $record->loadMissing(['filer:id,full_name,avatar_data_url']);
        }
        $tenant = $record->exists ? $this->resolveTenantModel($record->tenant_id) : null;

        $isExported = in_array($record->status, ['EXPORTED_DRAFT', 'AMENDMENT_FILED'], true);
        $isFiled = $record->status === 'AMENDMENT_FILED';
        $currentStageKey = match ($record->status) {
            'TAX_RETROACTIVE_AMENDMENT_REQUIRED' => 'draft_export',
            default => 'filed',
        };

        $detectedStep = [
            'key' => 'detected',
            'icon_key' => 'file-text',
            'label' => 'Amendment Required',
            'status' => 'completed',
            'status_label' => $record->tax_type.' Amendment',
            'timestamp' => $record->created_at?->toIso8601String(),
            'actor_name' => null,
            'metric_text' => sprintf('Period %s → %s', $record->original_period_ym, $record->amended_period_ym),
            'explainer_text' => sprintf('Retroactive %s adjustment triggered on closed period %s.', $record->tax_type, $record->original_period_ym),
            'is_current_stage' => false,
            'documents' => [[
                'id' => $record->id,
                'number' => sprintf('%s %s', $record->tax_type, $record->original_period_ym),
                'status' => $record->status,
                'href' => '/finance/periods/tax-amendments/'.$record->id,
                'is_current' => true,
                'meta' => $this->formatShortDate($record->created_at),
            ]],
            'next_action' => null,
        ];

        $draftStep = [
            'key' => 'draft_export',
            'icon_key' => 'receipt',
            'label' => 'SPT Review & CSV',
            'status' => $isExported ? 'completed' : 'active',
            'status_label' => $isExported ? 'Draft Exported' : 'Export Required',
            'timestamp' => $isExported ? $record->created_at?->toIso8601String() : null,
            'actor_name' => null,
            'metric_text' => sprintf('DPP %s · Tax %s', $this->formatIdr((float) $record->dpp_amount), $this->formatIdr((float) $record->tax_amount)),
            'explainer_text' => $isExported
                ? 'SPT Pembetulan working paper prepared / exported for e-Faktur or Coretax submission.'
                : 'Review DPP/Tax amounts, export SPT Pembetulan CSV, and prepare e-filing.',
            'is_current_stage' => $currentStageKey === 'draft_export',
            'documents' => [],
            'next_action' => null,
        ];

        if ($record->status === 'TAX_RETROACTIVE_AMENDMENT_REQUIRED' && $tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $resp = $this->stageResponsibilityResolver->resolveTaxAmendmentStage($tenant, $record, $resolvedActor);
            $draftStep = $this->attachResponsibilityAndReminder(
                $draftStep,
                $tenant,
                'TAX_AMENDMENT',
                $record->id,
                'draft_export',
                $resolvedActor,
                $resp,
            );
        }

        $filedStep = [
            'key' => 'filed',
            'icon_key' => 'file-check',
            'label' => 'Filed (BPE)',
            'status' => $isFiled ? 'completed' : ($record->status === 'EXPORTED_DRAFT' ? 'active' : 'pending'),
            'status_label' => $isFiled ? 'Filed' : ($record->status === 'EXPORTED_DRAFT' ? 'Awaiting BPE Receipt' : 'Pending'),
            'timestamp' => $record->filed_at?->toIso8601String(),
            'actor_name' => $record->filer?->full_name,
            'actor_avatar_data_url' => $record->filer?->avatar_data_url,
            'metric_text' => $record->bpe_number ? 'BPE: '.$record->bpe_number : 'No BPE recorded yet',
            'explainer_text' => $isFiled
                ? sprintf('Filed under BPE receipt %s.', $record->bpe_number ?? '-')
                : 'Record the official DJP Bukti Penerimaan Elektronik (BPE) number after filing.',
            'is_current_stage' => $currentStageKey === 'filed',
            'documents' => [],
            'next_action' => null,
        ];

        if ($record->status === 'EXPORTED_DRAFT' && $tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $resp = $this->stageResponsibilityResolver->resolveTaxAmendmentStage($tenant, $record, $resolvedActor);
            $filedStep = $this->attachResponsibilityAndReminder(
                $filedStep,
                $tenant,
                'TAX_AMENDMENT',
                $record->id,
                'filed',
                $resolvedActor,
                $resp,
            );
        }

        $steps = [$detectedStep, $draftStep, $filedStep];

        return [
            'flow_key' => 'finance_tax_amendment',
            'flow_variant' => 'standard',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $record->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => sprintf(
                '%s Pembetulan (%s → %s) · %s.',
                $record->tax_type,
                $record->original_period_ym,
                $record->amended_period_ym,
                $record->bpe_number ? 'BPE '.$record->bpe_number : $this->humanizeStatus($record->status),
            ),
            'steps' => $steps,
        ];
    }

    /** @return ?array{id: string, number: string, status: string, href: string, is_current: bool, meta: ?string} */
    private function resolveJournalSourcePill(JournalEntry $entry): ?array
    {
        if ($entry->source_id === null || trim((string) $entry->source_id) === '') {
            return null;
        }

        $id = (string) $entry->source_id;
        $href = match (strtoupper((string) $entry->source_type)) {
            'AP_PAYMENT', 'AP_BILL_VERIFY' => '/finance/ap/'.$id,
            'BANK_RECONCILIATION' => '/finance/cash-bank/reconciliations/'.$id,
            'SHORTAGE_CLAIM_WRITE_OFF', 'SHORTAGE_CLAIM_CASH' => '/finance/periods/shortage-claims/'.$id,
            'SALES_INVOICE', 'AR_RECEIPT', 'AR_CREDIT_APPLICATION' => '/sales/invoices/'.$id,
            'CUSTOMER_RECEIPT' => '/sales/receipts/'.$id,
            'CUSTOMER_REFUND' => '/sales/customers/'.$id,
            'CREDIT_NOTE', 'CREDIT_NOTE_RETURN' => '/sales/credit-notes/'.$id,
            'GRN' => '/purchasing/grns/'.$id,
            'OPENING_BALANCE' => '/approvals/'.$id,
            default => null,
        };

        if ($href === null) {
            return null;
        }

        return [
            'id' => $id,
            'number' => $this->humanizeStatus($entry->source_type).' '.substr($id, 0, 8),
            'status' => 'LINKED',
            'href' => $href,
            'is_current' => false,
            'meta' => $entry->source_type,
        ];
    }
}
