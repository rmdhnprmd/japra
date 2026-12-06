<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\AccountingPeriod;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Executes Platform Compliance Clearance decisions for 3rd+ Accounting Period reopens
 * (APPROVE queues Tier 2 TA PIN confirmation; REJECT permanently vetoes reopening).
 */
final class DecidePeriodComplianceClearanceAction
{
    public function __construct(
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, period: AccountingPeriod, approval_item_id: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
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
}
