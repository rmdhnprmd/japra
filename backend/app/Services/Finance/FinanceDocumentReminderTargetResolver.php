<?php

declare(strict_types=1);

namespace App\Services\Finance;

use App\Models\AccountingPeriod;
use App\Models\BankReconciliation;
use App\Models\EmployeeShortageClaim;
use App\Models\TaxAmendmentRecord;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\DocumentReminderTarget;
use App\Services\Shared\Documents\DocumentReminderTargetResolverInterface;
use App\Services\Shared\Documents\DocumentReminderTargetResult;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * Finance module target resolver for POST /api/v1/documents/reminders.
 * Handles BANK_RECONCILIATION, ACCOUNTING_PERIOD, SHORTAGE_CLAIM, and TAX_AMENDMENT.
 */
final class FinanceDocumentReminderTargetResolver implements DocumentReminderTargetResolverInterface
{
    /** @var list<string> */
    private const SUPPORTED_TYPES = [
        'BANK_RECONCILIATION',
        'ACCOUNTING_PERIOD',
        'SHORTAGE_CLAIM',
        'TAX_AMENDMENT',
    ];

    /** @var list<string> */
    private const VIEW_PERMISSIONS = [
        'finance.view',
        'finance.journal_create',
        'finance.reconcile_bank',
        'finance.pay_disbursement',
        'finance.period_lock',
        'hr.payroll_verify',
        'approvals.approve_level1',
    ];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly FinanceStageResponsibilityResolver $stageResolver,
    ) {}

    public function supports(string $documentType): bool
    {
        return in_array(strtoupper(trim($documentType)), self::SUPPORTED_TYPES, true);
    }

    public function resolve(
        Tenant $tenant,
        User $actor,
        string $documentType,
        string $documentId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $type = strtoupper(trim($documentType));
        $stage = strtolower(trim($stageKey));

        if (! Str::isUuid($documentId)) {
            return DocumentReminderTargetResult::failure(
                Response::HTTP_NOT_FOUND,
                'DOCUMENT_NOT_FOUND',
                'Finance document was not found.',
            );
        }

        return match ($type) {
            'BANK_RECONCILIATION' => $this->resolveForBankReconciliation($tenant, $actor, $documentId, $stage),
            'ACCOUNTING_PERIOD' => $this->resolveForAccountingPeriod($tenant, $actor, $documentId, $stage),
            'SHORTAGE_CLAIM' => $this->resolveForShortageClaim($tenant, $actor, $documentId, $stage),
            'TAX_AMENDMENT' => $this->resolveForTaxAmendment($tenant, $actor, $documentId, $stage),
            default => DocumentReminderTargetResult::failure(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'UNSUPPORTED_DOCUMENT_TYPE',
                'Unsupported Finance document type for reminder.',
            ),
        };
    }

    private function resolveForBankReconciliation(
        Tenant $tenant,
        User $actor,
        string $recId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $rec = BankReconciliation::query()->where('tenant_id', $tenant->id)->find($recId);
        if (! $rec instanceof BankReconciliation) {
            return DocumentReminderTargetResult::failure(Response::HTTP_NOT_FOUND, 'DOCUMENT_NOT_FOUND', 'Bank Reconciliation was not found.');
        }

        if ($authError = $this->authorizeOversight($tenant, $actor, $rec->branch_id)) {
            return $authError;
        }

        if ($stageKey === 'matching') {
            $resp = $this->stageResolver->resolveBankRecMatchingStage($tenant, $rec, $actor);
            if ($resp === null) {
                return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'This bank reconciliation is no longer in matching stage.');
            }

            return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
                documentType: 'BANK_RECONCILIATION',
                documentId: $rec->id,
                documentNumber: $rec->reconciliation_number,
                stageKey: 'matching',
                actionLabel: $resp->actionLabel,
                branchId: $rec->branch_id,
                actionUrl: '/finance/cash-bank/reconciliations/'.$rec->id,
                responsibility: $resp,
            ));
        }

        if ($stageKey === 'variance_approval') {
            $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$rec->id]);
            $resp = $this->stageResolver->resolveBankRecVarianceApprovalStage($tenant, $rec, $actor, $activeApprovals);
            if ($resp === null) {
                return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'Bank reconciliation variance is not currently awaiting approval.');
            }

            return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
                documentType: 'BANK_RECONCILIATION',
                documentId: $rec->id,
                documentNumber: $rec->reconciliation_number,
                stageKey: 'variance_approval',
                actionLabel: $resp->actionLabel,
                branchId: $rec->branch_id,
                actionUrl: '/finance/cash-bank/reconciliations/'.$rec->id,
                responsibility: $resp,
            ));
        }

        return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_STAGE_KEY', 'Invalid stage key for Bank Reconciliation reminder.');
    }

    private function resolveForAccountingPeriod(
        Tenant $tenant,
        User $actor,
        string $periodId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $period = AccountingPeriod::query()->where('tenant_id', $tenant->id)->find($periodId);
        if (! $period instanceof AccountingPeriod) {
            return DocumentReminderTargetResult::failure(Response::HTTP_NOT_FOUND, 'DOCUMENT_NOT_FOUND', 'Accounting Period was not found.');
        }

        if ($authError = $this->authorizeOversight($tenant, $actor, $period->branch_id)) {
            return $authError;
        }

        if ($period->status === 'PENDING_COMPLIANCE_CLEARANCE') {
            return DocumentReminderTargetResult::failure(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'STAGE_NOT_ACTIONABLE',
                'This period is awaiting Platform Compliance Clearance and has no tenant reminder target.',
            );
        }

        $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$period->id]);

        if ($stageKey === 'lock') {
            $resp = $this->stageResolver->resolvePeriodLockStage($tenant, $period, $actor, $activeApprovals);
            if ($resp === null) {
                return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'Accounting period is not currently open for locking.');
            }

            return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
                documentType: 'ACCOUNTING_PERIOD',
                documentId: $period->id,
                documentNumber: $period->period_year_month,
                stageKey: 'lock',
                actionLabel: $resp->actionLabel,
                branchId: $period->branch_id,
                actionUrl: '/finance/periods/'.$period->id,
                responsibility: $resp,
            ));
        }

        if ($stageKey === 'reopen') {
            $resp = $this->stageResolver->resolvePeriodReopenStage($tenant, $period, $actor, $activeApprovals);
            if ($resp === null) {
                return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'Accounting period does not have an active reopen approval request.');
            }

            return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
                documentType: 'ACCOUNTING_PERIOD',
                documentId: $period->id,
                documentNumber: $period->period_year_month,
                stageKey: 'reopen',
                actionLabel: $resp->actionLabel,
                branchId: $period->branch_id,
                actionUrl: '/finance/periods/'.$period->id,
                responsibility: $resp,
            ));
        }

        return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_STAGE_KEY', 'Invalid stage key for Accounting Period reminder.');
    }

    private function resolveForShortageClaim(
        Tenant $tenant,
        User $actor,
        string $claimId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $claim = EmployeeShortageClaim::query()->where('tenant_id', $tenant->id)->find($claimId);
        if (! $claim instanceof EmployeeShortageClaim) {
            return DocumentReminderTargetResult::failure(Response::HTTP_NOT_FOUND, 'DOCUMENT_NOT_FOUND', 'Shortage Claim was not found.');
        }

        if ($authError = $this->authorizeOversight($tenant, $actor, $claim->branch_id)) {
            return $authError;
        }

        if ($stageKey !== 'resolution') {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_STAGE_KEY', 'Invalid stage key for Shortage Claim reminder.');
        }

        $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$claim->id]);
        $resp = $this->stageResolver->resolveShortageClaimStage($tenant, $claim, $actor, $activeApprovals);
        if ($resp === null) {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'This shortage claim has already been resolved.');
        }

        return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
            documentType: 'SHORTAGE_CLAIM',
            documentId: $claim->id,
            documentNumber: 'CLM-'.substr($claim->id, 0, 8),
            stageKey: 'resolution',
            actionLabel: $resp->actionLabel,
            branchId: $claim->branch_id,
            actionUrl: '/finance/periods/shortage-claims/'.$claim->id,
            responsibility: $resp,
        ));
    }

    private function resolveForTaxAmendment(
        Tenant $tenant,
        User $actor,
        string $recordId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $record = TaxAmendmentRecord::query()->where('tenant_id', $tenant->id)->find($recordId);
        if (! $record instanceof TaxAmendmentRecord) {
            return DocumentReminderTargetResult::failure(Response::HTTP_NOT_FOUND, 'DOCUMENT_NOT_FOUND', 'Tax Amendment Record was not found.');
        }

        if ($authError = $this->authorizeOversight($tenant, $actor, $record->branch_id)) {
            return $authError;
        }

        $expectedStage = match ($record->status) {
            'TAX_RETROACTIVE_AMENDMENT_REQUIRED' => 'draft_export',
            'EXPORTED_DRAFT' => 'filed',
            default => null,
        };

        if (! in_array($stageKey, ['draft_export', 'filed'], true)) {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_STAGE_KEY', 'Invalid stage key for Tax Amendment reminder.');
        }

        if ($expectedStage !== $stageKey) {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'This tax amendment is not currently in the requested stage.');
        }

        $resp = $this->stageResolver->resolveTaxAmendmentStage($tenant, $record, $actor);
        if ($resp === null) {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'This tax amendment has already been filed.');
        }

        return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
            documentType: 'TAX_AMENDMENT',
            documentId: $record->id,
            documentNumber: sprintf('%s %s', $record->tax_type, $record->original_period_ym),
            stageKey: $stageKey,
            actionLabel: $resp->actionLabel,
            branchId: $record->branch_id,
            actionUrl: '/finance/periods/tax-amendments/'.$record->id,
            responsibility: $resp,
        ));
    }

    private function authorizeOversight(Tenant $tenant, User $actor, ?string $branchId): ?DocumentReminderTargetResult
    {
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $branchId,
            isMutation: false,
            requireBranch: false,
        );

        if ($auth['ok']) {
            return null;
        }

        return DocumentReminderTargetResult::failure(
            (int) ($auth['status'] ?? Response::HTTP_FORBIDDEN),
            (string) ($auth['error'] ?? 'FORBIDDEN'),
            (string) ($auth['message'] ?? 'You are not authorized to send a reminder for this document.'),
        );
    }
}
