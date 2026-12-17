<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Models\CustomerRefund;
use App\Models\JournalEntry;

final class ApprovalTraceCopyResolver
{
    /**
     * @return array{0: string, 1: string, 2: string}
     */
    public function resolveReviewStageState(
        string $status,
        string $reference,
        string $tierLabel,
        string $approverRoleLabel,
        bool $isOverdue,
        bool $isPaused,
        ?string $decisionNotes,
    ): array {
        return match ($status) {
            'APPROVED' => [
                'completed',
                'Approved',
                sprintf('%s passed %s and was approved for execution.', $reference, $tierLabel),
            ],
            'REJECTED' => [
                'completed',
                'Reviewed',
                sprintf(
                    '%s was reviewed during %s and rejected%s.',
                    $reference,
                    $tierLabel,
                    $decisionNotes ? ': '.$decisionNotes : '',
                ),
            ],
            'CANCELLED' => [
                'cancelled',
                'Cancelled',
                sprintf('%s was cancelled before %s completed.', $reference, $tierLabel),
            ],
            'REQUEST_CHANGES' => [
                'warning',
                'Changes Requested',
                sprintf(
                    'Changes were requested on %s during %s%s. SLA timer is paused until the maker resubmits.',
                    $reference,
                    $tierLabel,
                    $decisionNotes ? ' ("'.$decisionNotes.'")' : '',
                ),
            ],
            'ESCALATED' => [
                'active',
                $isOverdue ? 'Escalated · Overdue' : 'Escalated',
                sprintf(
                    '%s is awaiting %s by %s%s.',
                    $reference,
                    $tierLabel,
                    $approverRoleLabel,
                    $isOverdue ? ' (SLA target exceeded)' : '',
                ),
            ],
            default => [
                'active',
                $isPaused ? 'SLA Paused' : ($isOverdue ? 'Overdue' : 'In Review'),
                sprintf(
                    '%s is currently in %s awaiting decision from %s%s.',
                    $reference,
                    $tierLabel,
                    $approverRoleLabel,
                    $isOverdue ? ' (SLA target exceeded)' : '',
                ),
            ],
        };
    }

    /**
     * @return array{0: string, 1: string, 2: string}
     */
    public function resolveOutcomeState(ApprovalItem $item, string $status, string $reference): array
    {
        return match ($status) {
            'APPROVED' => [
                'completed',
                'Approved',
                sprintf(
                    '%s was approved%s%s.',
                    $reference,
                    $item->decider?->full_name ? ' by '.$item->decider->full_name : '',
                    $item->decision_notes ? ' — '.$item->decision_notes : '',
                ),
            ],
            'REJECTED' => [
                'cancelled',
                'Rejected',
                sprintf(
                    '%s was rejected%s%s.',
                    $reference,
                    $item->decider?->full_name ? ' by '.$item->decider->full_name : '',
                    $item->decision_notes ? ' — '.$item->decision_notes : '',
                ),
            ],
            'CANCELLED' => [
                'cancelled',
                'Cancelled',
                sprintf('%s approval request was cancelled.', $reference),
            ],
            default => [
                'pending',
                'Awaiting Decision',
                sprintf(
                    'Final decision will be recorded once %s is approved or rejected by an authorized approver.',
                    $reference,
                ),
            ],
        };
    }

    public function formatReviewMetric(ApprovalItem $item, string $status, bool $isOverdue): string
    {
        if ($item->sla_paused_at !== null && $status === 'REQUEST_CHANGES') {
            return 'SLA Paused';
        }

        if (in_array($status, ['PENDING', 'ESCALATED'], true)) {
            return $isOverdue
                ? sprintf('Tier %d · Overdue', $item->tier_level)
                : sprintf('Tier %d · Within SLA', $item->tier_level);
        }

        return sprintf('Tier %d · v%d', $item->tier_level, $item->version);
    }

    public function buildSummaryText(
        ApprovalItem $item,
        string $status,
        string $reference,
        bool $isOverdue,
    ): string {
        return match ($status) {
            'APPROVED' => sprintf(
                '%s approved%s. All required approval gates are complete.',
                $reference,
                $item->decider?->full_name ? ' by '.$item->decider->full_name : '',
            ),
            'REJECTED' => sprintf(
                '%s rejected%s.',
                $reference,
                $item->decider?->full_name ? ' by '.$item->decider->full_name : '',
            ),
            'CANCELLED' => sprintf('%s approval workflow was cancelled.', $reference),
            'REQUEST_CHANGES' => sprintf(
                '%s returned to maker for revision (resubmit count: %d).',
                $reference,
                $item->resubmit_count,
            ),
            'ESCALATED' => sprintf(
                '%s escalated to Tier 2 oversight%s.',
                $reference,
                $isOverdue ? ' and past SLA target' : '',
            ),
            default => sprintf(
                '%s is awaiting Tier %d approval%s.',
                $reference,
                $item->tier_level,
                $isOverdue ? ' (SLA overdue)' : '',
            ),
        };
    }

    public function resolveSourceHref(ApprovalItem $item): ?string
    {
        $type = strtoupper((string) $item->subject_type);

        if ($type === 'MANUAL_JOURNAL') {
            $journal = JournalEntry::query()
                ->where('tenant_id', $item->tenant_id)
                ->where('source_type', 'MANUAL')
                ->where('source_id', $item->id)
                ->first(['id']);

            return $journal instanceof JournalEntry ? '/finance/journals/'.$journal->id : null;
        }

        if ($type === 'CUSTOMER_REFUND') {
            $payloadCustomerId = is_array($item->action_payload) ? ($item->action_payload['customer_id'] ?? null) : null;
            if (is_string($payloadCustomerId) && $payloadCustomerId !== '') {
                return '/sales/customers/'.$payloadCustomerId;
            }
            $customerId = $item->subject_id
                ? CustomerRefund::query()->where('tenant_id', $item->tenant_id)->whereKey($item->subject_id)->value('customer_id')
                : null;

            return is_string($customerId) && $customerId !== '' ? '/sales/customers/'.$customerId : null;
        }

        if (! $item->subject_id) {
            return null;
        }

        return match ($type) {
            'SO', 'SALES_ORDER' => '/sales/orders/'.$item->subject_id,
            'AR_VERIFICATION' => '/sales/invoices/'.$item->subject_id,
            'PO', 'PURCHASE_ORDER' => '/purchasing/orders/'.$item->subject_id,
            'SUPPLIER_BILL' => '/purchasing/bills/'.$item->subject_id,
            'AP_SETTLEMENT', 'SUPPLIER_BILL_VERIFY' => '/finance/ap/'.$item->subject_id,
            'BANK_RECONCILIATION_ADJ' => '/finance/cash-bank/reconciliations/'.$item->subject_id,
            'PERIOD_LOCK', 'PERIOD_REOPEN' => '/finance/periods/'.$item->subject_id,
            'SHORTAGE_CLAIM_WRITE_OFF' => '/finance/periods/shortage-claims/'.$item->subject_id,
            'CREDIT_NOTE' => '/sales/credit-notes/'.$item->subject_id,
            'DEBIT_NOTE' => '/purchasing/debit-notes/'.$item->subject_id,
            'PURCHASE_REQUISITION' => '/purchasing/requisitions/'.$item->subject_id,
            'STOCK_ADJUSTMENT' => '/inventory/adjustments/'.$item->subject_id,
            'STOCK_OPNAME' => '/inventory/opnames/'.$item->subject_id,
            'BRANCH_TRANSFER' => '/inventory/transfers/'.$item->subject_id,
            'PROJECT_MILESTONE_BILLING' => '/projects',
            'PROJECT_TIMESHEET' => '/projects/timesheets',
            'ASSET_MAINTENANCE', 'ASSET_DEPRECIATION', 'ASSET_DISPOSAL' => '/assets',
            default => null,
        };
    }

    /**
     * @param  array<int, mixed>  $timeline
     * @param  list<string>  $actions
     * @return array<string, mixed>|null
     */
    public function findTimelineEntry(array $timeline, array $actions): ?array
    {
        for ($i = count($timeline) - 1; $i >= 0; $i--) {
            $entry = $timeline[$i];
            if (! is_array($entry)) {
                continue;
            }
            $action = strtoupper((string) ($entry['action'] ?? ''));
            if (in_array($action, $actions, true)) {
                return $entry;
            }
        }

        return null;
    }

    public function humanizeStatus(?string $status): string
    {
        if ($status === null || trim($status) === '') {
            return 'Unknown';
        }

        return ucwords(strtolower(str_replace('_', ' ', $status)));
    }

    public function formatIdr(float $amount): string
    {
        return 'Rp '.number_format($amount, 0, ',', '.');
    }
}
