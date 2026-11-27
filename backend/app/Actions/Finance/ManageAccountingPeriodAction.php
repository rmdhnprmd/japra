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
 * 48-hour Reopen Window (TA Online PIN + 24h Cooling), and 3rd+ Reopen Platform Compliance Clearance (PRD 05 §6.7.1).
 */
final class ManageAccountingPeriodAction
{
    public function __construct(
        private readonly PeriodLockGuardService $preLockGuard,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly NotificationDispatcher $notifications,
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

        return AccountingPeriod::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'period_year_month' => $yearMonth,
            'status' => 'OPEN',
            'reopen_count' => 0,
        ]);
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
        if (! in_array($period->status, ['OPEN', 'REOPENED_48H'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PERIOD_NOT_LOCKABLE',
                'message' => "Period {$period->period_year_month} in status {$period->status} cannot be locked.",
            ];
        }

        $guard = $this->preLockGuard->validatePreLock($tenant->id, $branch->id, $period->period_year_month);
        if (! $guard['ok']) {
            return $guard;
        }

        DB::transaction(function () use ($tenant, $branch, $actor, $period, $ipAddress): void {
            $period->forceFill([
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
                targetId: $period->id,
                auditMetadata: ['period_year_month' => $period->period_year_month],
                ipAddress: $ipAddress,
            );

            $this->notifications->notifyBranchMembers($tenant->id, $branch->id, [
                'category' => 'SYSTEM',
                'severity' => 'INFO',
                'title' => "Periode Akuntansi Dikunci: {$period->period_year_month}",
                'body' => "Periode {$period->period_year_month} cabang {$branch->name} dikunci oleh {$actor->full_name}. Transaksi periode ini tidak lagi dapat diubah.",
                'action_url' => '/dashboard',
                'target_type' => 'accounting_period',
                'target_id' => $period->id,
                'metadata' => [
                    'period_year_month' => $period->period_year_month,
                    'branch_name' => $branch->name,
                ],
            ], excludeUserId: $actor->id);
        });

        return ['ok' => true, 'period' => $period->fresh('branch')];
    }

    /**
     * Branch Manager in 0-Accountant branch submits Lock request to Tenant Admin Approval Inbox.
     *
     * @return array{ok: true, approval_item: ApprovalItem}|array{ok: false, status: int, block: StructuredBlockPayload}
     */
    public function requestLock(Tenant $tenant, Branch $branch, User $actor, AccountingPeriod $period, ?string $ipAddress = null): array
    {
        $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
            'subject_type' => 'PERIOD_LOCK',
            'subject_id' => $period->id,
            'subject_reference' => $period->period_year_month,
            'subject_summary' => "Lock Accounting Period {$period->period_year_month} ({$branch->name})",
            'amount' => 0,
        ], $ipAddress);

        if (! $res['ok']) {
            return ['ok' => false, 'status' => $res['status'], 'block' => $res['block']];
        }

        /** @var ApprovalItem $item */
        $item = $res['item'];
        $item->forceFill([
            'tier_level' => 2,
            'status' => 'ESCALATED',
            'rule_code' => RuleCode::SOD_NO_INDEPENDENT_CHECKER->value,
        ])->save();

        return ['ok' => true, 'approval_item' => $item->fresh(['branch', 'maker', 'decider'])];
    }

    /**
     * Requests reopening a LOCKED period:
     * - Reopen #1 & #2 -> Tier 2 TA Approval Inbox (48h window on TA PIN verification)
     * - Reopen #3+ -> escalates to PENDING_COMPLIANCE_CLEARANCE (Platform Compliance SLA)
     * - Vetoed periods (REOPEN_REJECTED_BY_COMPLIANCE) are permanently blocked.
     *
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
        if ($period->status === 'REOPEN_REJECTED_BY_COMPLIANCE') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'REOPEN_REJECTED_BY_COMPLIANCE',
                'message' => 'This accounting period was permanently locked by Platform Compliance veto. Post retrospective adjustment entries in the current open period instead.',
            ];
        }

        if ($period->status !== 'LOCKED') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PERIOD_NOT_LOCKED',
                'message' => "Only LOCKED periods can be reopened (current status: {$period->status}).",
            ];
        }

        $cleanReason = trim($reason);
        $isThirdOrMore = (int) $period->reopen_count >= 2;

        if ($isThirdOrMore) {
            DB::transaction(function () use ($tenant, $branch, $actor, $period, $cleanReason, $ipAddress): void {
                $period->forceFill([
                    'status' => 'PENDING_COMPLIANCE_CLEARANCE',
                    'reopen_reason' => $cleanReason,
                    'reopen_requested_by' => $actor->id,
                    'reopen_requested_at' => now(),
                    'compliance_clearance_status' => 'PENDING',
                ])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'PERIOD_REOPEN_COMPLIANCE_ESCALATED',
                    targetType: 'accounting_period',
                    targetId: $period->id,
                    auditMetadata: [
                        'period_year_month' => $period->period_year_month,
                        'reopen_count' => (int) $period->reopen_count,
                        'reason' => $cleanReason,
                    ],
                    ipAddress: $ipAddress,
                );
            });

            return [
                'ok' => true,
                'period' => $period->fresh('branch'),
                'compliance_clearance_required' => true,
                'approval_item_id' => null,
            ];
        }

        try {
            $approvalItem = DB::transaction(function () use ($tenant, $branch, $actor, $period, $cleanReason, $ipAddress): ApprovalItem {
                $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                    'subject_type' => 'PERIOD_REOPEN',
                    'subject_id' => $period->id,
                    'subject_reference' => $period->period_year_month,
                    'subject_summary' => "Reopen Closed Period {$period->period_year_month}: {$cleanReason}",
                    'amount' => 0,
                    'is_period_reopen' => true,
                ], $ipAddress);

                if (! $res['ok']) {
                    throw new DomainBlockException($res['block'], $res['status']);
                }

                $period->forceFill([
                    'reopen_reason' => $cleanReason,
                    'reopen_requested_by' => $actor->id,
                    'reopen_requested_at' => now(),
                ])->save();

                return $res['item'];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return [
            'ok' => true,
            'period' => $period->fresh('branch'),
            'compliance_clearance_required' => false,
            'approval_item_id' => $approvalItem->id,
        ];
    }

    /**
     * Platform Compliance Clearance for Reopen #3+ (APPROVE queues Tier 2 TA PIN confirmation; REJECT vetoes permanently).
     *
     * @return array{ok: true, period: AccountingPeriod, approval_item_id: ?string}|array{ok: false, status: int, error: string, message: string}
     */
    public function decideComplianceClearance(
        Tenant $tenant,
        AccountingPeriod $period,
        string $platformUserId,
        string $decision,
        string $notes,
    ): array {
        if ($period->status !== 'PENDING_COMPLIANCE_CLEARANCE') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'NOT_PENDING_COMPLIANCE_CLEARANCE',
                'message' => 'This period is not awaiting Platform Compliance Clearance.',
            ];
        }

        $decisionUpper = strtoupper($decision);
        if ($decisionUpper === 'REJECT') {
            $period->forceFill([
                'status' => 'REOPEN_REJECTED_BY_COMPLIANCE',
                'compliance_clearance_status' => 'REJECTED',
                'compliance_clearance_notes' => $notes,
                'compliance_decided_by' => $platformUserId,
                'compliance_decided_at' => now(),
            ])->save();

            return ['ok' => true, 'period' => $period->fresh('branch'), 'approval_item_id' => null];
        }

        $requesterId = $period->reopen_requested_by ?? $period->locked_by;
        $requester = $requesterId ? User::query()->where('tenant_id', $tenant->id)->find($requesterId) : null;
        /** @var Branch $branch */
        $branch = Branch::query()->where('tenant_id', $tenant->id)->findOrFail($period->branch_id);

        $approvalItemId = null;
        if ($requester instanceof User) {
            $res = $this->approvalWorkflow->submit($tenant, $requester, $branch, [
                'subject_type' => 'PERIOD_REOPEN',
                'subject_id' => $period->id,
                'subject_reference' => $period->period_year_month,
                'subject_summary' => "Compliance-Cleared Period Reopen {$period->period_year_month}: ".($period->reopen_reason ?? $notes),
                'amount' => 0,
                'is_period_reopen' => true,
            ]);
            if ($res['ok']) {
                $approvalItemId = $res['item']->id;
            }
        }

        $period->forceFill([
            'status' => 'LOCKED',
            'compliance_clearance_status' => 'APPROVED',
            'compliance_clearance_notes' => $notes,
            'compliance_decided_by' => $platformUserId,
            'compliance_decided_at' => now(),
        ])->save();

        return ['ok' => true, 'period' => $period->fresh('branch'), 'approval_item_id' => $approvalItemId];
    }

    public function openReopenWindow(AccountingPeriod $period, User $taActor): void
    {
        $period->forceFill([
            'status' => 'REOPENED_48H',
            'reopen_count' => (int) $period->reopen_count + 1,
            'reopen_window_ends_at' => now()->addHours(48),
        ])->save();

        if ($period->branch_id !== null && $period->branch_id !== '') {
            $branchName = $period->branch?->name ?? 'Cabang';
            $this->notifications->notifyBranchMembers($period->tenant_id, $period->branch_id, [
                'category' => 'SYSTEM',
                'severity' => 'WARNING',
                'title' => "Periode Dibuka Kembali (48 Jam): {$period->period_year_month}",
                'body' => "Periode {$period->period_year_month} ({$branchName}) dibuka sementara selama 48 jam oleh {$taActor->full_name}.",
                'action_url' => '/dashboard',
                'target_type' => 'accounting_period',
                'target_id' => $period->id,
                'metadata' => [
                    'period_year_month' => $period->period_year_month,
                    'branch_name' => $branchName,
                ],
            ], excludeUserId: $taActor->id);
        }
    }
}

