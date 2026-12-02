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
        /** @var array{ok: true, period: AccountingPeriod}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} $result */
        $result = DB::transaction(function () use ($tenant, $branch, $actor, $period, $ipAddress): array {
            $locked = AccountingPeriod::query()
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $branch->id)
                ->lockForUpdate()
                ->find($period->id);

            if (! $locked instanceof AccountingPeriod) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'PERIOD_NOT_FOUND',
                    'message' => 'Accounting period not found.',
                ];
            }

            if (! in_array($locked->status, ['OPEN', 'REOPENED_48H'], true)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PERIOD_NOT_LOCKABLE',
                    'message' => "Period {$locked->period_year_month} in status {$locked->status} cannot be locked.",
                ];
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
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'PERIOD_NOT_FOUND',
                        'message' => 'Accounting period not found.',
                    ];
                }

                if (! in_array($locked->status, ['OPEN', 'REOPENED_48H'], true)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'PERIOD_NOT_LOCKABLE',
                        'message' => "Period {$locked->period_year_month} in status {$locked->status} cannot be locked.",
                    ];
                }

                $hasActiveRequest = ApprovalItem::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('subject_type', 'PERIOD_LOCK')
                    ->where('subject_id', $locked->id)
                    ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
                    ->exists();

                if ($hasActiveRequest) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'PERIOD_LOCK_ALREADY_PENDING',
                        'message' => "A pending Period Lock request already exists for {$locked->period_year_month}.",
                    ];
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
        $cleanReason = trim($reason);

        try {
            /** @var array{ok: true, period: AccountingPeriod, compliance_clearance_required: bool, approval_item_id: ?string}|array{ok: false, status: int, error: string, message: string} $result */
            $result = DB::transaction(function () use ($tenant, $branch, $actor, $period, $cleanReason, $ipAddress): array {
                $locked = AccountingPeriod::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->lockForUpdate()
                    ->find($period->id);

                if (! $locked instanceof AccountingPeriod) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'PERIOD_NOT_FOUND',
                        'message' => 'Accounting period not found.',
                    ];
                }

                if ($locked->status === 'REOPEN_REJECTED_BY_COMPLIANCE') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'REOPEN_REJECTED_BY_COMPLIANCE',
                        'message' => 'This accounting period was permanently locked by Platform Compliance veto. Post retrospective adjustment entries in the current open period instead.',
                    ];
                }

                if ($locked->status !== 'LOCKED') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'PERIOD_NOT_LOCKED',
                        'message' => "Only LOCKED periods can be reopened (current status: {$locked->status}).",
                    ];
                }

                $hasActiveReopen = ApprovalItem::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('subject_type', 'PERIOD_REOPEN')
                    ->where('subject_id', $locked->id)
                    ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
                    ->exists();

                if ($hasActiveReopen) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'PERIOD_REOPEN_ALREADY_PENDING',
                        'message' => "A pending Period Reopen request already exists for {$locked->period_year_month}.",
                    ];
                }

                $isThirdOrMore = (int) $locked->reopen_count >= 2;

                if ($isThirdOrMore) {
                    $locked->forceFill([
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
                        targetId: $locked->id,
                        auditMetadata: [
                            'period_year_month' => $locked->period_year_month,
                            'reopen_count' => (int) $locked->reopen_count,
                            'reason' => $cleanReason,
                        ],
                        ipAddress: $ipAddress,
                    );

                    return [
                        'ok' => true,
                        'period' => $locked->fresh('branch'),
                        'compliance_clearance_required' => true,
                        'approval_item_id' => null,
                    ];
                }

                $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                    'subject_type' => 'PERIOD_REOPEN',
                    'subject_id' => $locked->id,
                    'subject_reference' => $locked->period_year_month,
                    'subject_summary' => "Reopen Closed Period {$locked->period_year_month}: {$cleanReason}",
                    'amount' => 0,
                    'is_period_reopen' => true,
                ], $ipAddress);

                if (! $res['ok']) {
                    throw new DomainBlockException($res['block'], $res['status']);
                }

                $locked->forceFill([
                    'reopen_reason' => $cleanReason,
                    'reopen_requested_by' => $actor->id,
                    'reopen_requested_at' => now(),
                ])->save();

                return [
                    'ok' => true,
                    'period' => $locked->fresh('branch'),
                    'compliance_clearance_required' => false,
                    'approval_item_id' => $res['item']->id,
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return $result;
    }

    /**
     * Platform Compliance Clearance for Reopen #3+ (APPROVE queues Tier 2 TA PIN confirmation; REJECT vetoes permanently).
     *
     * @return array{ok: true, period: AccountingPeriod, approval_item_id: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function decideComplianceClearance(
        Tenant $tenant,
        AccountingPeriod $period,
        string $platformUserId,
        string $decision,
        string $notes,
    ): array {
        $decisionUpper = strtoupper($decision);

        try {
            /** @var array{ok: true, period: AccountingPeriod, approval_item_id: ?string}|array{ok: false, status: int, error: string, message: string} $result */
            $result = DB::transaction(function () use ($tenant, $period, $platformUserId, $decisionUpper, $notes): array {
                $locked = AccountingPeriod::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($period->id);

                if (! $locked instanceof AccountingPeriod || $locked->status !== 'PENDING_COMPLIANCE_CLEARANCE') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'NOT_PENDING_COMPLIANCE_CLEARANCE',
                        'message' => 'This period is not awaiting Platform Compliance Clearance.',
                    ];
                }

                if ($decisionUpper === 'REJECT') {
                    $locked->forceFill([
                        'status' => 'REOPEN_REJECTED_BY_COMPLIANCE',
                        'compliance_clearance_status' => 'REJECTED',
                        'compliance_clearance_notes' => $notes,
                        'compliance_decided_by' => $platformUserId,
                        'compliance_decided_at' => now(),
                    ])->save();

                    $this->auditLogger->logTenantEvent(
                        tenantId: $tenant->id,
                        branchId: $locked->branch_id,
                        actorId: null,
                        eventType: 'PERIOD_REOPEN_COMPLIANCE_DECIDED',
                        targetType: 'accounting_period',
                        targetId: $locked->id,
                        auditMetadata: [
                            'platform_user_id' => $platformUserId,
                            'decision' => 'REJECT',
                            'notes' => $notes,
                        ],
                    );

                    return ['ok' => true, 'period' => $locked->fresh('branch'), 'approval_item_id' => null];
                }

                $requesterId = $locked->reopen_requested_by ?? $locked->locked_by;
                $requester = $requesterId ? User::query()->where('tenant_id', $tenant->id)->find($requesterId) : null;
                if (! $requester instanceof User) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'COMPLIANCE_REQUESTER_NOT_FOUND',
                        'message' => 'Cannot approve compliance clearance without a valid tenant requester to queue Tier 2 TA approval.',
                    ];
                }

                /** @var Branch $branch */
                $branch = Branch::query()->where('tenant_id', $tenant->id)->findOrFail($locked->branch_id);

                $res = $this->approvalWorkflow->submit($tenant, $requester, $branch, [
                    'subject_type' => 'PERIOD_REOPEN',
                    'subject_id' => $locked->id,
                    'subject_reference' => $locked->period_year_month,
                    'subject_summary' => "Compliance-Cleared Period Reopen {$locked->period_year_month}: ".($locked->reopen_reason ?? $notes),
                    'amount' => 0,
                    'is_period_reopen' => true,
                ]);

                if (! $res['ok']) {
                    throw new DomainBlockException($res['block'], $res['status']);
                }

                $approvalItemId = $res['item']->id;

                $locked->forceFill([
                    'status' => 'LOCKED',
                    'compliance_clearance_status' => 'APPROVED',
                    'compliance_clearance_notes' => $notes,
                    'compliance_decided_by' => $platformUserId,
                    'compliance_decided_at' => now(),
                ])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $locked->branch_id,
                    actorId: null,
                    eventType: 'PERIOD_REOPEN_COMPLIANCE_DECIDED',
                    targetType: 'accounting_period',
                    targetId: $locked->id,
                    auditMetadata: [
                        'platform_user_id' => $platformUserId,
                        'decision' => 'APPROVE',
                        'notes' => $notes,
                        'approval_item_id' => $approvalItemId,
                    ],
                );

                return ['ok' => true, 'period' => $locked->fresh('branch'), 'approval_item_id' => $approvalItemId];
            });
        } catch (DomainBlockException $e) {
            return [
                'ok' => false,
                'status' => $e->httpStatus,
                'block' => $e->payload,
                'error' => $e->payload->ruleCode->value,
                'message' => $e->payload->userMessage,
            ];
        }

        return $result;
    }

    public function openReopenWindow(AccountingPeriod $period, User $taActor): void
    {
        DB::transaction(function () use ($period, $taActor): void {
            $locked = AccountingPeriod::query()
                ->where('tenant_id', $period->tenant_id)
                ->lockForUpdate()
                ->find($period->id);

            if (! $locked instanceof AccountingPeriod || $locked->status !== 'LOCKED') {
                return;
            }

            $locked->forceFill([
                'status' => 'REOPENED_48H',
                'reopen_count' => (int) $locked->reopen_count + 1,
                'reopen_window_ends_at' => now()->addHours(48),
            ])->save();

            if ($locked->branch_id !== null && $locked->branch_id !== '') {
                $branchName = $locked->branch?->name ?? 'Cabang';
                $this->notifications->notifyBranchMembers($locked->tenant_id, $locked->branch_id, [
                    'category' => 'SYSTEM',
                    'severity' => 'WARNING',
                    'title' => "Periode Dibuka Kembali (48 Jam): {$locked->period_year_month}",
                    'body' => "Periode {$locked->period_year_month} ({$branchName}) dibuka sementara selama 48 jam oleh {$taActor->full_name}.",
                    'action_url' => '/dashboard',
                    'target_type' => 'accounting_period',
                    'target_id' => $locked->id,
                    'metadata' => [
                        'period_year_month' => $locked->period_year_month,
                        'branch_name' => $branchName,
                    ],
                ], excludeUserId: $taActor->id);
            }
        });
    }
}

