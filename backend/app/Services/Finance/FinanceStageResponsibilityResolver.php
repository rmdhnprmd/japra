<?php

declare(strict_types=1);

namespace App\Services\Finance;

use App\Models\AccountingPeriod;
use App\Models\ApprovalItem;
use App\Models\BankReconciliation;
use App\Models\EmployeeShortageClaim;
use App\Models\TaxAmendmentRecord;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Shared\Documents\ActiveApprovalLoader;
use App\Services\Shared\Documents\DocumentResponsibilityResolver;
use App\Services\Shared\Documents\DocumentResponsibilityResult;

/**
 * Single source of truth for Finance document stage-to-responsibility mapping.
 * Mirrors runtime RBAC, 0-Accountant fallback, SoD exclusions, and TA-only reopen rules.
 */
final class FinanceStageResponsibilityResolver
{
    /** @var list<string> */
    private const FINANCE_APPROVAL_SUBJECT_TYPES = [
        'BANK_RECONCILIATION_ADJ',
        'PERIOD_LOCK',
        'PERIOD_REOPEN',
        'SHORTAGE_CLAIM_WRITE_OFF',
        'MANUAL_JOURNAL',
    ];

    /** @var list<string> */
    private const FINANCE_APPROVAL_STATUSES = [
        'PENDING',
        'PENDING_APPROVAL',
        'IN_REVIEW',
        'ESCALATED',
        'REQUEST_CHANGES',
    ];

    public function __construct(
        private readonly DocumentResponsibilityResolver $responsibilityResolver,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly ?ActiveApprovalLoader $activeApprovalLoader = null,
    ) {}

    /**
     * Eagerly loads active/escalated ApprovalItems for Finance documents.
     *
     * @param  list<string|null>  $subjectIds
     * @return array<string, ApprovalItem> Keyed by "{SUBJECT_TYPE}:{subject_id}"
     */
    public function loadActiveApprovals(string $tenantId, array $subjectIds): array
    {
        $loader = $this->activeApprovalLoader ?? new ActiveApprovalLoader;

        return $loader->load(
            tenantId: $tenantId,
            subjectTypes: self::FINANCE_APPROVAL_SUBJECT_TYPES,
            subjectIds: $subjectIds,
            statuses: self::FINANCE_APPROVAL_STATUSES,
        );
    }

    public function resolveBankRecMatchingStage(
        Tenant $tenant,
        BankReconciliation $reconciliation,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        if (! in_array($reconciliation->status, ['IN_PROGRESS', 'DRAFT'], true)) {
            return null;
        }

        $hasAccountant = $reconciliation->branch_id !== null
            && $this->roleDirectory->hasActiveAccountant($tenant->id, $reconciliation->branch_id);

        if ($hasAccountant) {
            return $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $reconciliation->branch_id,
                actionLabel: 'Complete Bank Matching',
                requiredPermissions: ['finance.reconcile_bank'],
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: ['Accountant'],
            );
        }

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $reconciliation->branch_id,
            actionLabel: 'Complete Bank Matching',
            requiredPermissions: ['finance.reconcile_bank', 'approvals.approve_level1'],
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Branch Manager'],
        );
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     */
    public function resolveBankRecVarianceApprovalStage(
        Tenant $tenant,
        BankReconciliation $reconciliation,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?DocumentResponsibilityResult {
        $approval = $activeApprovals['BANK_RECONCILIATION_ADJ:'.$reconciliation->id] ?? null;

        if ($reconciliation->status !== 'PENDING_APPROVAL' && ! $approval instanceof ApprovalItem) {
            return null;
        }

        $tier = max(1, (int) ($approval?->tier_level ?? 1));
        $excludedUserIds = array_values(array_filter([
            $approval?->maker_user_id ?? $reconciliation->reconciled_by,
        ]));

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $reconciliation->branch_id,
            actionLabel: sprintf('Tier %d Reconciliation Variance Approval', $tier),
            approvalTier: $tier,
            excludedUserIds: $excludedUserIds,
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: [$tier <= 1 ? 'Branch Manager' : 'Tenant Admin'],
        );
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     */
    public function resolvePeriodLockStage(
        Tenant $tenant,
        AccountingPeriod $period,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?DocumentResponsibilityResult {
        if (! in_array($period->status, ['OPEN', 'REOPENED_48H'], true)) {
            return null;
        }

        $lockApproval = $activeApprovals['PERIOD_LOCK:'.$period->id] ?? null;
        if ($lockApproval instanceof ApprovalItem) {
            $tier = max(2, (int) $lockApproval->tier_level);

            return $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $period->branch_id,
                actionLabel: 'Approve 0-Accountant Period Lock',
                approvalTier: $tier,
                excludedUserIds: array_values(array_filter([$lockApproval->maker_user_id])),
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: ['Tenant Admin'],
            );
        }

        $hasAccountant = $this->roleDirectory->hasActiveAccountant($tenant->id, $period->branch_id);

        if ($hasAccountant) {
            return $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $period->branch_id,
                actionLabel: $period->status === 'REOPENED_48H'
                    ? 'Re-Lock Accounting Period'
                    : 'Lock Period (0-Override)',
                requiredPermissions: ['finance.period_lock'],
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: ['Accountant'],
            );
        }

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $period->branch_id,
            actionLabel: 'Request Period Lock (0-Acc)',
            viewer: $viewer,
            isMutation: true,
            requiredRoleCodes: ['BRANCH_MANAGER'],
            fallbackRoleLabels: ['Branch Manager'],
        );
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     */
    public function resolvePeriodReopenStage(
        Tenant $tenant,
        AccountingPeriod $period,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?DocumentResponsibilityResult {
        // Reopen approvals only apply while the period is LOCKED; Platform Compliance Clearance
        // waits on Platform Staff externally (never show an empty branch staff badge).
        if ($period->status !== 'LOCKED') {
            return null;
        }

        $reopenApproval = $activeApprovals['PERIOD_REOPEN:'.$period->id] ?? null;
        if (! $reopenApproval instanceof ApprovalItem) {
            return null;
        }

        $excludedUserIds = array_values(array_filter([$reopenApproval->maker_user_id]));

        // Matches DecideApprovalAction: PERIOD_REOPEN rejects Active Deputies (TENANT_ADMIN_REQUIRED).
        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: null,
            actionLabel: 'Approve Accounting Period Reopen',
            excludedUserIds: $excludedUserIds,
            viewer: $viewer,
            isMutation: true,
            requiredRoleCodes: ['TENANT_ADMIN', 'CO_ADMIN'],
            fallbackRoleLabels: ['Tenant Admin'],
        );
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     */
    public function resolveShortageClaimStage(
        Tenant $tenant,
        EmployeeShortageClaim $claim,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?DocumentResponsibilityResult {
        if (! in_array($claim->status, ['OPEN', 'PARTIALLY_SETTLED'], true)) {
            return null;
        }

        $writeOffApproval = $activeApprovals['SHORTAGE_CLAIM_WRITE_OFF:'.$claim->id] ?? null;
        if ($writeOffApproval instanceof ApprovalItem) {
            $tier = max(2, (int) $writeOffApproval->tier_level);
            $excluded = array_values(array_unique(array_filter([
                $claim->employee_user_id,
                $writeOffApproval->maker_user_id,
            ])));

            return $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $claim->branch_id,
                actionLabel: sprintf('Tier %d Shortage Write-Off Approval', $tier),
                approvalTier: $tier,
                excludedUserIds: $excluded,
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: ['Tenant Admin'],
            );
        }

        $hasAccountant = $this->roleDirectory->hasActiveAccountant($tenant->id, $claim->branch_id);
        $excluded = array_values(array_filter([$claim->employee_user_id]));

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $claim->branch_id,
            actionLabel: 'Resolve Shortage Claim',
            requiredPermissions: $hasAccountant
                ? ['finance.reconcile_bank', 'hr.payroll_verify']
                : ['finance.reconcile_bank', 'finance.journal_create', 'hr.payroll_verify', 'approvals.approve_level1'],
            excludedUserIds: $excluded,
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: $hasAccountant ? ['Accountant', 'HR & Payroll'] : ['Branch Manager', 'HR & Payroll'],
        );
    }

    public function resolveTaxAmendmentStage(
        Tenant $tenant,
        TaxAmendmentRecord $record,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        if (! in_array($record->status, ['TAX_RETROACTIVE_AMENDMENT_REQUIRED', 'EXPORTED_DRAFT'], true)) {
            return null;
        }

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $record->branch_id,
            actionLabel: $record->status === 'EXPORTED_DRAFT'
                ? 'File SPT with BPE Receipt'
                : 'Review & File SPT Amendment',
            requiredPermissions: ['finance.reconcile_bank', 'finance.journal_create'],
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Accountant'],
        );
    }
}
