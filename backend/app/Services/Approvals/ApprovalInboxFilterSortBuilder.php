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

        $excludedTypes = ApprovalRuleRegistry::bulkExcludedSubjectTypes();
        $excludedPlaceholders = implode(', ', array_fill(0, count($excludedTypes), '?'));

        $clauses = [
            "status IN ('PENDING', 'ESCALATED')",
            'is_payroll_final = false',
            'is_period_reopen = false',
            'has_anomaly_flag = false',
            'requires_single_owner_override = false',
            "subject_type NOT IN ({$excludedPlaceholders})",
            'maker_user_id <> ?',
        ];
        $bindings = [...$excludedTypes, $actor->id];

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
                $settlementTypes = ApprovalRuleRegistry::DEPUTY_BANK_SETTLEMENT_SUBJECT_TYPES;
                $settlementPlaceholders = implode(', ', array_fill(0, count($settlementTypes), '?'));
                $clauses[] = "subject_type NOT IN ({$settlementPlaceholders})";
                foreach ($settlementTypes as $settlementType) {
                    $bindings[] = $settlementType;
                }
            }
        }

        /** @var array<string, float|int|string> $rawRuleLimits */
        $rawRuleLimits = ApprovalRule::query()
            ->where('tenant_id', $tenant->id)
            ->orderBy('transaction_type')
            ->pluck('manager_limit', 'transaction_type')
            ->all();

        $ruleLimits = [];
        foreach ($rawRuleLimits as $txType => $limit) {
            $ruleLimits[strtoupper(trim((string) $txType))] = (float) $limit;
        }

        $fallbackManagerLimit = $ruleLimits !== []
            ? (float) reset($ruleLimits)
            : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
        $defaultMaxAmount = $fallbackManagerLimit * 0.10;

        $limitClauses = [];
        $coveredSubjectTypes = [];

        foreach ($ruleLimits as $txType => $managerLimit) {
            $governed = array_values(array_filter(
                ApprovalRuleRegistry::subjectTypesForRule($txType),
                static fn (string $subject): bool => $subject === $txType || ! array_key_exists($subject, $ruleLimits),
            ));

            if ($governed === []) {
                continue;
            }

            foreach ($governed as $subject) {
                $coveredSubjectTypes[$subject] = true;
            }

            $placeholders = implode(', ', array_fill(0, count($governed), '?'));
            $limitClauses[] = "(subject_type IN ({$placeholders}) AND amount <= ?)";
            foreach ($governed as $subject) {
                $bindings[] = $subject;
            }
            $bindings[] = $managerLimit * 0.10;
        }

        $coveredList = array_keys($coveredSubjectTypes);
        if ($coveredList !== []) {
            $placeholders = implode(', ', array_fill(0, count($coveredList), '?'));
            $limitClauses[] = "(subject_type NOT IN ({$placeholders}) AND amount <= ?)";
            foreach ($coveredList as $type) {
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
                WHEN approval_items.subject_type = 'PURCHASE_REQUISITION' THEN (SELECT COALESCE((SELECT s.name FROM purchase_requisition_lines prl JOIN suppliers s ON s.id = prl.preferred_supplier_id WHERE prl.purchase_requisition_id = pr.id ORDER BY prl.created_at LIMIT 1), NULLIF(pr.department_or_cost_center, ''), 'Internal') FROM purchase_requisitions pr WHERE pr.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type IN ('PO', 'PURCHASE_ORDER') THEN (SELECT s.name FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id WHERE po.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'DEBIT_NOTE' THEN (SELECT s.name FROM debit_notes dn JOIN suppliers s ON s.id = dn.supplier_id WHERE dn.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type IN ('SUPPLIER_BILL', 'SUPPLIER_BILL_VERIFY', 'AP_SETTLEMENT') THEN (SELECT s.name FROM supplier_bills sb JOIN suppliers s ON s.id = sb.supplier_id WHERE sb.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type IN ('SO', 'SALES_ORDER') THEN (SELECT c.name FROM sales_orders so JOIN customers c ON c.id = so.customer_id WHERE so.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'AR_VERIFICATION' THEN (SELECT c.name FROM sales_invoices si JOIN customers c ON c.id = si.customer_id WHERE si.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'CUSTOMER_REFUND' THEN (SELECT c.name FROM customer_refunds cr JOIN customers c ON c.id = cr.customer_id WHERE cr.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'CUSTOMER_CREDIT_LIMIT' THEN (SELECT c.name FROM customers c WHERE c.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'CREDIT_NOTE' THEN (SELECT c.name FROM credit_notes cn JOIN sales_invoices si ON si.id = cn.sales_invoice_id JOIN customers c ON c.id = si.customer_id WHERE cn.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'PROJECT_MILESTONE_BILLING' THEN (SELECT c.name FROM project_milestones pm JOIN projects p ON p.id = pm.project_id JOIN customers c ON c.id = p.customer_id WHERE pm.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'PROJECT_TIMESHEET' THEN (SELECT c.name FROM project_timesheets pt JOIN projects p ON p.id = pt.project_id JOIN customers c ON c.id = p.customer_id WHERE pt.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'ASSET_MAINTENANCE' THEN (SELECT COALESCE(NULLIF(t.vendor_name, ''), fa.name) FROM asset_maintenance_tickets t LEFT JOIN fixed_assets fa ON fa.id = t.asset_id WHERE t.id = approval_items.subject_id LIMIT 1)
                WHEN approval_items.subject_type = 'ASSET_DISPOSAL' THEN (SELECT fa.name FROM asset_disposals d JOIN fixed_assets fa ON fa.id = d.asset_id WHERE d.id = approval_items.subject_id LIMIT 1)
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
