<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\EmployeeShortageClaim;
use App\Models\PosDevice;
use App\Models\PosShift;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use Symfony\Component\Uid\Uuid;

/**
 * Resolves POS shift closing cash variances via GL posting, staff shortage claims,
 * or Tenant Admin approval escalation for Manager Cover Shifts.
 */
final class PosShiftVarianceService
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
    ) {}

    /**
     * @return array{final_status: string, journal_id: ?string, claim_id: ?string, approval_item_id: ?string, requires_ta_escalation: bool}
     */
    public function resolveCloseVariance(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosShift $shift,
        float $expectedCash,
        float $actualCash,
        float $variance,
        string $resolution,
        string $nonEscalatedStatus,
        string $summaryLabel,
        ?string $ipAddress = null,
    ): array {
        $hasVariance = abs($variance) >= 1.0;
        $requiresTaEscalation = $hasVariance && $shift->is_cover_shift && ! $actor->isTenantAdmin();
        $finalStatus = $requiresTaEscalation ? 'EXCEPTION_RAISED' : $nonEscalatedStatus;
        $journalId = null;
        $claimId = null;
        $approvalItemId = null;

        if ($hasVariance && $requiresTaEscalation) {
            $sub = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'POS_COVER_SHIFT_VARIANCE',
                'subject_id' => $shift->id,
                'subject_reference' => $shift->shift_number ?? substr($shift->id, 0, 8),
                'subject_summary' => sprintf(
                    '%s %s cash variance Rp %s (requested: %s)',
                    $summaryLabel,
                    $shift->shift_number ?? '',
                    number_format($variance, 0, ',', '.'),
                    $resolution,
                ),
                'amount' => abs($variance),
                'action_payload' => [
                    'variance' => $variance,
                    'variance_resolution' => $resolution,
                    'expected_closing_cash' => $expectedCash,
                    'actual_closing_cash' => $actualCash,
                ],
            ], $ipAddress);

            if ($sub['ok']) {
                /** @var ApprovalItem $item */
                $item = $sub['item'];
                $item->forceFill(['tier_level' => 2, 'status' => 'ESCALATED'])->save();
                $approvalItemId = $item->id;
            }
        } elseif ($hasVariance) {
            $applied = $this->applyVarianceAccounting($tenant->id, $shift, $actor->id, $variance, $resolution);
            $journalId = $applied['journal_id'];
            $claimId = $applied['claim_id'];
        }

        return [
            'final_status' => $finalStatus,
            'journal_id' => $journalId,
            'claim_id' => $claimId,
            'approval_item_id' => $approvalItemId,
            'requires_ta_escalation' => $requiresTaEscalation,
        ];
    }

    /**
     * Executed by ApprovalOutcomeDispatcher when Tenant Admin approves POS_COVER_SHIFT_VARIANCE.
     */
    public function applyApprovedCoverShiftVariance(ApprovalItem $item, User $taActor): void
    {
        $shift = PosShift::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $shift instanceof PosShift || $shift->status !== 'EXCEPTION_RAISED') {
            return;
        }

        $variance = round((float) ($shift->closing_cash_variance ?? 0), 4);
        $resolution = (string) ($item->action_payload['variance_resolution'] ?? $shift->variance_resolution ?? 'EXPENSE_OR_OVERAGE');

        $applied = abs($variance) >= 1.0
            ? $this->applyVarianceAccounting($item->tenant_id, $shift, $taActor->id, $variance, $resolution)
            : ['journal_id' => null, 'claim_id' => null];

        $shift->forceFill([
            'status' => 'CLOSED',
            'variance_journal_entry_id' => $applied['journal_id'],
            'shortage_claim_id' => $applied['claim_id'],
        ])->save();

        PosDevice::query()
            ->where('tenant_id', $item->tenant_id)
            ->where('id', $shift->device_id)
            ->update(['last_shift_status' => 'CLOSED']);
    }

    /**
     * @return array{journal_id: string, claim_id: ?string}
     */
    private function applyVarianceAccounting(
        string $tenantId,
        PosShift $shift,
        string $actorId,
        float $variance,
        string $resolution,
    ): array {
        $absVar = round(abs($variance), 4);

        if ($variance < 0.0 && $resolution === 'STAFF_RECEIVABLE') {
            $claim = EmployeeShortageClaim::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'branch_id' => $shift->branch_id,
                'employee_user_id' => $shift->cashier_user_id,
                'source_type' => 'SHIFT_VARIANCE',
                'source_reference_id' => $shift->id,
                'total_claim_amount' => number_format($absVar, 4, '.', ''),
                'deducted_amount' => '0.0000',
                'remaining_balance' => number_format($absVar, 4, '.', ''),
                'status' => 'OPEN',
            ]);

            $je = $this->ledger->post(
                tenantId: $tenantId,
                branchId: $shift->branch_id,
                actorId: $actorId,
                sourceType: 'POS_SHIFT_VARIANCE',
                sourceId: $shift->id,
                description: "Cashier shortage claim ({$shift->shift_number})",
                lines: [
                    ['coa_code' => SystemCoaCatalog::EMPLOYEE_RECEIVABLE, 'debit' => $absVar, 'memo' => "Shortage claim on shift {$shift->shift_number}"],
                    ['coa_code' => SystemCoaCatalog::CASH, 'credit' => $absVar, 'memo' => "Cash drawer shortage {$shift->shift_number}"],
                ],
            );

            return ['journal_id' => $je->id, 'claim_id' => $claim->id];
        }

        $lines = $variance < 0.0
            ? [
                ['coa_code' => SystemCoaCatalog::CASH_SHORTAGE_EXPENSE, 'debit' => $absVar, 'memo' => "Cash shortage expense ({$shift->shift_number})"],
                ['coa_code' => SystemCoaCatalog::CASH, 'credit' => $absVar, 'memo' => "Cash drawer shortage ({$shift->shift_number})"],
            ]
            : [
                ['coa_code' => SystemCoaCatalog::CASH, 'debit' => $absVar, 'memo' => "Cash drawer overage ({$shift->shift_number})"],
                ['coa_code' => SystemCoaCatalog::OTHER_INCOME, 'credit' => $absVar, 'memo' => "Cash overage income ({$shift->shift_number})"],
            ];

        $je = $this->ledger->post(
            tenantId: $tenantId,
            branchId: $shift->branch_id,
            actorId: $actorId,
            sourceType: 'POS_SHIFT_VARIANCE',
            sourceId: $shift->id,
            description: "POS shift cash variance ({$shift->shift_number})",
            lines: $lines,
        );

        return ['journal_id' => $je->id, 'claim_id' => null];
    }
}
