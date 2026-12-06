<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Exceptions\DomainBlockException;
use App\Models\AccountingPeriod;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\PeriodLockGuardService;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Accounting Periods: 0-override Lock (Accountant direct or 0-Accountant TA Approval),
 * delegating 48-hour Reopen Window and 3rd+ Reopen Compliance Clearance to cohesive sub-actions (PRD 05 §6.7.1).
 */
final class ManageAccountingPeriodAction
{
    public function __construct(
        private readonly PeriodLockGuardService $preLockGuard,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly NotificationDispatcher $notifications,
        private readonly ManageAccountingPeriodReopenAction $reopenAction,
        private readonly DecidePeriodComplianceClearanceAction $complianceAction,
    ) {}

    public function ensurePeriod(string $tenantId, string $branchId, string $yearMonth): AccountingPeriod
    {
        $existing = AccountingPeriod::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('period_year_month', $yearMonth)
            ->first();

        if ($existing instanceof AccountingPeriod) {
            return $existing;
        }

        DB::table('accounting_periods')->insertOrIgnore([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'period_year_month' => $yearMonth,
            'status' => 'OPEN',
            'reopen_count' => 0,
        ]);

        return AccountingPeriod::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('period_year_month', $yearMonth)
            ->firstOrFail();
    }

    /**
     * Direct Period Lock by Branch Accountant (0-override 3 Pre-Lock Guards).
     * Branches with 0 Accountants must route via requestLock() to Tenant Admin (PRD 10 row 67).
     *
     * @return array{ok: true, period: AccountingPeriod}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function lock(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        AccountingPeriod $period,
        ?string $ipAddress = null,
    ): array {
        $actor->loadMissing('roles');
        $hasAccountant = $this->roleDirectory->hasActiveAccountant($tenant->id, $branch->id);

        if (! $hasAccountant && ! $actor->isTenantAdmin()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: RuleCode::SOD_NO_INDEPENDENT_CHECKER,
                    responseCategory: RuleCode::SOD_NO_INDEPENDENT_CHECKER->category(),
                    i18nKey: 'sod.error.no_checker',
                    userMessage: 'Branches without an active Accountant cannot lock periods directly. Submit a Period Lock request to Tenant Admin.',
                    nextStepActor: 'TENANT_ADMIN',
                ),
            ];
        }

        if ($hasAccountant && ! $actor->isTenantAdmin() && ! $actor->hasRole('ACCOUNTANT')) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'ACCOUNTANT_REQUIRED',
                'message' => 'Direct accounting period lock must be executed by the Branch Accountant.',
            ];
        }

        return $this->executeLock($tenant, $branch, $actor, $period, $ipAddress);
    }

    /**
     * Shared atomic Pre-Lock + Lock execution (called directly by Accountant or via Approval callback for 0-Accountant branches).
     *
     * @return array{ok: true, period: AccountingPeriod}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function executeLock(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        AccountingPeriod $period,
        ?string $ipAddress = null,
    ): array {
        /** @var array{ok: true, period: AccountingPeriod}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} $result */
        $result = DB::transaction(function () use ($tenant, $branch, $actor, $period, $ipAddress): array {
            $locked = AccountingPeriod::query()
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $branch->id)
                ->lockForUpdate()
                ->find($period->id);

            if (! $locked instanceof AccountingPeriod) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'PERIOD_NOT_FOUND', 'message' => 'Accounting period not found.'];
            }

            if (! in_array($locked->status, ['OPEN', 'REOPENED_48H'], true)) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PERIOD_NOT_LOCKABLE', 'message' => "Period {$locked->period_year_month} in status {$locked->status} cannot be locked."];
            }

            $guard = $this->preLockGuard->validatePreLock($tenant->id, $branch->id, $locked->period_year_month);
            if (! $guard['ok']) {
                return $guard;
            }

            $locked->forceFill([
                'status' => 'LOCKED',
                'locked_by' => $actor->id,
                'locked_at' => now(),
                'reopen_window_ends_at' => null,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'ACCOUNTING_PERIOD_LOCKED',
                targetType: 'accounting_period',
                targetId: $locked->id,
                auditMetadata: ['period_year_month' => $locked->period_year_month],
                ipAddress: $ipAddress,
            );

            $this->notifications->notifyBranchMembers($tenant->id, $branch->id, [
                'category' => 'SYSTEM',
                'severity' => 'INFO',
                'title' => "Periode Akuntansi Dikunci: {$locked->period_year_month}",
                'body' => "Periode {$locked->period_year_month} cabang {$branch->name} dikunci oleh {$actor->full_name}. Transaksi periode ini tidak lagi dapat diubah.",
                'action_url' => '/dashboard',
                'target_type' => 'accounting_period',
                'target_id' => $locked->id,
                'metadata' => [
                    'period_year_month' => $locked->period_year_month,
                    'branch_name' => $branch->name,
                ],
            ], excludeUserId: $actor->id);

            return ['ok' => true, 'period' => $locked->fresh('branch')];
        });

        return $result;
    }

    /**
     * Branch Manager in 0-Accountant branch submits Lock request to Tenant Admin Approval Inbox.
     *
     * @return array{ok: true, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function requestLock(Tenant $tenant, Branch $branch, User $actor, AccountingPeriod $period, ?string $ipAddress = null): array
    {
        try {
            /** @var array{ok: true, approval_item: ApprovalItem}|array{ok: false, status: int, error: string, message: string} $result */
            $result = DB::transaction(function () use ($tenant, $branch, $actor, $period, $ipAddress): array {
                $locked = AccountingPeriod::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->lockForUpdate()
                    ->find($period->id);

                if (! $locked instanceof AccountingPeriod) {
                    return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'PERIOD_NOT_FOUND', 'message' => 'Accounting period not found.'];
                }

                if (! in_array($locked->status, ['OPEN', 'REOPENED_48H'], true)) {
                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PERIOD_NOT_LOCKABLE', 'message' => "Period {$locked->period_year_month} in status {$locked->status} cannot be locked."];
                }

                $hasActiveRequest = ApprovalItem::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('subject_type', 'PERIOD_LOCK')
                    ->where('subject_id', $locked->id)
                    ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
                    ->exists();

                if ($hasActiveRequest) {
                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PERIOD_LOCK_ALREADY_PENDING', 'message' => "A pending Period Lock request already exists for {$locked->period_year_month}."];
                }

                $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                    'subject_type' => 'PERIOD_LOCK',
                    'subject_id' => $locked->id,
                    'subject_reference' => $locked->period_year_month,
                    'subject_summary' => "Lock Accounting Period {$locked->period_year_month} ({$branch->name})",
                    'amount' => 0,
                ], $ipAddress);

                if (! $res['ok']) {
                    throw new DomainBlockException($res['block'], $res['status']);
                }

                /** @var ApprovalItem $item */
                $item = $res['item'];
                $item->forceFill([
                    'tier_level' => 2,
                    'status' => 'ESCALATED',
                    'rule_code' => RuleCode::SOD_NO_INDEPENDENT_CHECKER->value,
                ])->save();

                return ['ok' => true, 'approval_item' => $item->fresh(['branch', 'maker', 'decider'])];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return $result;
    }

    /**
     * @return array{ok: true, period: AccountingPeriod, compliance_clearance_required: bool, approval_item_id: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function requestReopen(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        AccountingPeriod $period,
        string $reason,
        ?string $ipAddress = null,
    ): array {
        return $this->reopenAction->requestReopen($tenant, $branch, $actor, $period, $reason, $ipAddress);
    }

    /**
     * @return array{ok: true, period: AccountingPeriod, approval_item_id: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function decideComplianceClearance(
        Tenant $tenant,
        AccountingPeriod $period,
        string $platformUserId,
        string $decision,
        string $notes,
    ): array {
        return $this->complianceAction->execute($tenant, $period, $platformUserId, $decision, $notes);
    }

    public function openReopenWindow(AccountingPeriod $period, User $taActor): void
    {
        $this->reopenAction->openReopenWindow($period, $taActor);
    }
}
