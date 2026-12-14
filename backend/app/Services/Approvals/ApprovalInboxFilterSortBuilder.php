<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Models\ApprovalRule;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

/**
 * Applies status/tier/SLA/bulk-eligibility filters and server-side sorting to Approval Inbox queries.
 */
final class ApprovalInboxFilterSortBuilder
{
    /**
     * @param  Builder<ApprovalItem>  $query
     */
    public function applyFilter(
        Builder $query,
        string $filter,
        Tenant $tenant,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
    ): void {
        $normalized = strtoupper(trim($filter));

        switch ($normalized) {
            case '':
            case 'ALL':
                return;

            case 'OVERDUE':
                $query->whereIn('status', ['PENDING', 'ESCALATED'])
                    ->whereNull('sla_paused_at')
                    ->whereNotNull('sla_due_at')
                    ->where('sla_due_at', '<', now());

                return;

            case 'TIER_1':
                $query->where('tier_level', 1);

                return;

            case 'TIER_2':
                $query->where('tier_level', 2);

                return;

            case 'BULK_ELIGIBLE':
                $this->applyBulkEligibleFilter($query, $tenant, $actor, $isTa, $deputy);

                return;

            case 'PENDING':
            case 'ESCALATED':
            case 'REQUEST_CHANGES':
            case 'APPROVED':
            case 'REJECTED':
                $query->where('status', $normalized);

                return;
        }
    }

    /**
     * Single source of truth for SQL bulk-eligibility filtering, shared by both
     * fetchTabItems(filter: 'BULK_ELIGIBLE') and consolidated filterCounts().
     *
     * @return ?array{sql: string, bindings: list<mixed>}
     */
    public function buildBulkEligibleCondition(
        Tenant $tenant,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
    ): ?array {
        $isBm = ! $isTa && $actor->hasRole('BRANCH_MANAGER');
        $hasApprovalAuthority = $isTa || $deputy !== null || $isBm;

        if ($tenant->status === 'SUSPENDED_READ_ONLY' || ! $hasApprovalAuthority) {
            return null;
        }

        $clauses = [
            "status IN ('PENDING', 'ESCALATED')",
            'is_payroll_final = false',
            'is_period_reopen = false',
            'has_anomaly_flag = false',
            'requires_single_owner_override = false',
            "subject_type <> 'CUSTOMER_REFUND'",
            'maker_user_id <> ?',
        ];
        $bindings = [$actor->id];

        if (! $isTa) {
            $clauses[] = "subject_type <> 'PERIOD_REOPEN'";
        }

        if ($isBm && $deputy === null) {
            $clauses[] = 'tier_level = 1';
            if ($actor->branch_id !== null) {
                $clauses[] = 'branch_id = ?';
                $bindings[] = $actor->branch_id;
            }
        } elseif ($deputy !== null) {
            if ($actor->branch_id !== null) {
                $clauses[] = $isBm ? '(branch_id <> ? OR tier_level = 1)' : 'branch_id <> ?';
                $bindings[] = $actor->branch_id;
            }

            if (! $deputy->grant_bank_settlement) {
                $clauses[] = "subject_type NOT IN ('AP_SETTLEMENT', 'CUSTOMER_REFUND')";
            }
        }

        /** @var array<string, float|int|string> $ruleLimits */
        $ruleLimits = ApprovalRule::query()
            ->where('tenant_id', $tenant->id)
            ->orderBy('transaction_type')
            ->pluck('manager_limit', 'transaction_type')
            ->all();

        $fallbackManagerLimit = $ruleLimits !== []
            ? (float) reset($ruleLimits)
            : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
        $defaultMaxAmount = $fallbackManagerLimit * 0.10;

        $limitClauses = [];
        $configuredTypes = array_keys($ruleLimits);

        foreach ($ruleLimits as $subjectType => $managerLimit) {
            $limitClauses[] = '(subject_type = ? AND amount <= ?)';
            $bindings[] = $subjectType;
            $bindings[] = (float) $managerLimit * 0.10;
        }

        if ($configuredTypes !== []) {
            $placeholders = implode(', ', array_fill(0, count($configuredTypes), '?'));
            $limitClauses[] = "(subject_type NOT IN ({$placeholders}) AND amount <= ?)";
            foreach ($configuredTypes as $type) {
                $bindings[] = $type;
            }
            $bindings[] = $defaultMaxAmount;
        } else {
            $limitClauses[] = '(amount <= ?)';
            $bindings[] = $defaultMaxAmount;
        }

        $clauses[] = '('.implode(' OR ', $limitClauses).')';

        return [
            'sql' => implode(' AND ', $clauses),
            'bindings' => $bindings,
        ];
    }

    /**
     * Applies explicit server-side sort or smart tab-aware defaults (B-06).
     *
     * @param  Builder<ApprovalItem>  $query
     */
    public function applySort(Builder $query, string $normalizedTab, string $sort, string $dir): void
    {
        $normalizedSort = strtolower(trim($sort));
        $normalizedDir = strtolower(trim($dir));
        $validDir = in_array($normalizedDir, ['asc', 'desc'], true) ? $normalizedDir : null;

        if ($normalizedSort === 'document') {
            $resolvedDir = $validDir ?? 'asc';
            $query->orderByRaw("LOWER(COALESCE(NULLIF(subject_reference, ''), subject_type)) {$resolvedDir}")
                ->orderByDesc('created_at');

            return;
        }

        if ($normalizedSort === 'party') {
            $resolvedDir = $validDir ?? 'asc';
            $query->orderByRaw($this->buildPartySortSql($resolvedDir))->orderByDesc('created_at');

            return;
        }

        if ($normalizedSort === 'submitter') {
            $query->orderBy(
                User::select('full_name')->whereColumn('users.id', 'approval_items.maker_user_id')->limit(1),
                $validDir ?? 'asc',
            )->orderByDesc('created_at');

            return;
        }

        if ($normalizedSort === 'amount') {
            $query->orderBy('amount', $validDir ?? 'desc')->orderByDesc('created_at');

            return;
        }

        if ($normalizedSort === 'status') {
            $query->orderBy('status', $validDir ?? 'asc')->orderByDesc('created_at');

            return;
        }

        if ($normalizedSort === 'sla') {
            $query->orderBy('sla_due_at', $validDir ?? 'asc')->orderByDesc('created_at');

            return;
        }

        if ($normalizedSort === 'date') {
            $resolvedDir = $validDir ?? 'desc';
            if ($normalizedTab === 'history') {
                $query->orderByRaw("COALESCE(decided_at, updated_at) {$resolvedDir}")->orderBy('created_at', $resolvedDir);
            } elseif ($normalizedTab === 'my_submissions') {
                $query->orderBy('updated_at', $resolvedDir)->orderBy('created_at', $resolvedDir);
            } else {
                $query->orderByRaw("COALESCE(first_submitted_at, created_at) {$resolvedDir}")->orderBy('created_at', $resolvedDir);
            }

            return;
        }

        if ($normalizedTab === 'history') {
            $query->orderByRaw('COALESCE(decided_at, updated_at) DESC')->orderByDesc('created_at');

            return;
        }

        if ($normalizedTab === 'my_submissions') {
            $query->orderByDesc('updated_at')->orderByDesc('created_at');

            return;
        }

        $query->orderBy('sla_due_at', 'asc')->orderByDesc('created_at');
    }

    private function buildPartySortSql(string $direction): string
    {
        return "LOWER(COALESCE(
            CASE
                WHEN approval_items.subject_type = 'SUPPLIER_BANK_CHANGE' THEN (SELECT s.name FROM suppliers s WHERE s.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type IN ('PO', 'PURCHASE_ORDER') THEN (SELECT s.name FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id WHERE po.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type IN ('SUPPLIER_BILL', 'SUPPLIER_BILL_VERIFY', 'AP_SETTLEMENT') THEN (SELECT s.name FROM supplier_bills sb JOIN suppliers s ON s.id = sb.supplier_id WHERE sb.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type IN ('SO', 'SALES_ORDER') THEN (SELECT c.name FROM sales_orders so JOIN customers c ON c.id = so.customer_id WHERE so.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'AR_VERIFICATION' THEN (SELECT c.name FROM sales_invoices si JOIN customers c ON c.id = si.customer_id WHERE si.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'CUSTOMER_REFUND' THEN (SELECT c.name FROM customer_refunds cr JOIN customers c ON c.id = cr.customer_id WHERE cr.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'CUSTOMER_CREDIT_LIMIT' THEN (SELECT c.name FROM customers c WHERE c.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'CREDIT_NOTE' THEN (SELECT c.name FROM credit_notes cn JOIN sales_invoices si ON si.id = cn.sales_invoice_id JOIN customers c ON c.id = si.customer_id WHERE cn.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'PROJECT_MILESTONE_BILLING' THEN (SELECT c.name FROM project_milestones pm JOIN projects p ON p.id = pm.project_id JOIN customers c ON c.id = p.customer_id WHERE pm.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'PROJECT_TIMESHEET' THEN (SELECT c.name FROM project_timesheets pt JOIN projects p ON p.id = pt.project_id JOIN customers c ON c.id = p.customer_id WHERE pt.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'PAYROLL_FINAL' OR approval_items.is_payroll_final = true THEN COALESCE(approval_items.payroll_sub_batch, 'Internal')
                ELSE 'Internal'
            END,
            'Internal'
        )) {$direction}";
    }

    /**
     * Mirrors ApprovalWorkflowService::evaluateBulkEligibility() and ApprovalItemResource actor checks in SQL.
     *
     * @param  Builder<ApprovalItem>  $query
     */
    private function applyBulkEligibleFilter(
        Builder $query,
        Tenant $tenant,
        User $actor,
        bool $isTa,
        ?DeputyAssignment $deputy,
    ): void {
        $condition = $this->buildBulkEligibleCondition($tenant, $actor, $isTa, $deputy);
        if ($condition === null) {
            $query->whereRaw('1 = 0');

            return;
        }

        $query->whereRaw($condition['sql'], $condition['bindings']);
    }
}
