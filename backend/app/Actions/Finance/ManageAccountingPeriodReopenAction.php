<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\AccountingPeriod;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles Accounting Period reopen requests (48h Tier-2 TA window & 3rd+ Platform Compliance escalation)
 * and opens approved 48-hour reopen windows (PRD 05 §6.7.1).
 */
final class ManageAccountingPeriodReopenAction
{
    public function __construct(
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly NotificationDispatcher $notifications,
    ) {}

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
