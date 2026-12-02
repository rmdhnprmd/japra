<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosShift;
use App\Models\PosShiftEvent;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles POS Shift Blind Cash Count close and Force Close (with BM Cover-Shift SoD).
 */
final class PosShiftCloseService
{
    public function __construct(
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly PosShiftCashCalculator $cashCalculator,
        private readonly PosShiftVarianceService $varianceService,
    ) {}

    /**
     * Closes a shift (Blind Cash Count) or executes Force Close Shift.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, shift: PosShift, approval_item_id: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function closeShift(
        Tenant $tenant,
        User $actor,
        PosShift $shift,
        array $data,
        bool $isForceClose = false,
        ?string $ipAddress = null,
    ): array {
        if ($shift->status !== 'OPEN') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SHIFT_ALREADY_CLOSED',
                'message' => "Shift {$shift->shift_number} is already {$shift->status}.",
            ];
        }

        // PRD 17 §6.1: BM cannot Force Close their own Cover Shift -> must escalate to TA
        if ($isForceClose && $shift->is_cover_shift && $shift->cashier_user_id === $actor->id && ! $actor->isTenantAdmin()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard($shift->cashier_user_id, $actor->id),
            ];
        }

        $expectedCash = $this->cashCalculator->computeExpectedClosingCash($tenant->id, $shift);
        $actualCash = round((float) $data['actual_closing_cash'], 4);
        $variance = round($actualCash - $expectedCash, 4);
        $resolution = isset($data['variance_resolution']) ? strtoupper((string) $data['variance_resolution']) : 'EXPENSE_OR_OVERAGE';

        if (abs($variance) >= 1.0 && ! in_array($resolution, ['EXPENSE_OR_OVERAGE', 'STAFF_RECEIVABLE'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'VARIANCE_RESOLUTION_REQUIRED',
                'message' => 'Select EXPENSE_OR_OVERAGE or STAFF_RECEIVABLE to resolve the closing cash variance.',
            ];
        }

        $approvalItemId = null;

        DB::transaction(function () use (
            $tenant,
            $actor,
            $shift,
            $data,
            $isForceClose,
            $expectedCash,
            $actualCash,
            $variance,
            $resolution,
            $ipAddress,
            &$approvalItemId,
        ): void {
            $hasVariance = abs($variance) >= 1.0;
            $branch = Branch::query()->where('tenant_id', $tenant->id)->findOrFail($shift->branch_id);
            $resolved = $this->varianceService->resolveCloseVariance(
                tenant: $tenant,
                branch: $branch,
                actor: $actor,
                shift: $shift,
                expectedCash: $expectedCash,
                actualCash: $actualCash,
                variance: $variance,
                resolution: $resolution,
                nonEscalatedStatus: $isForceClose ? 'FORCE_CLOSED' : 'CLOSED',
                summaryLabel: 'Cover Shift',
                ipAddress: $ipAddress,
            );

            $approvalItemId = $resolved['approval_item_id'];
            $finalStatus = $resolved['final_status'];

            $shift->forceFill([
                'status' => $finalStatus,
                'expected_closing_cash' => number_format($expectedCash, 4, '.', ''),
                'actual_closing_cash' => number_format($actualCash, 4, '.', ''),
                'closing_cash_variance' => number_format($variance, 4, '.', ''),
                'variance_resolution' => $hasVariance ? $resolution : null,
                'variance_journal_entry_id' => $resolved['journal_id'],
                'shortage_claim_id' => $resolved['claim_id'],
                'approval_item_id' => $approvalItemId,
                'closed_at' => now(),
                'closed_by' => $actor->id,
                'close_notes' => $data['notes'] ?? null,
            ])->save();

            PosShiftEvent::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $shift->branch_id,
                'pos_shift_id' => $shift->id,
                'event_type' => $isForceClose ? 'FORCE_CLOSED' : 'CLOSED',
                'amount' => number_format($actualCash, 4, '.', ''),
                'actor_id' => $actor->id,
                'notes' => $data['notes'] ?? ($isForceClose ? 'Force close shift' : 'Register closed (Blind Cash Count)'),
                'is_sample_data' => false,
            ]);

            PosDevice::query()
                ->where('tenant_id', $tenant->id)
                ->where('id', $shift->device_id)
                ->update(['last_shift_status' => $finalStatus]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $shift->branch_id,
                actorId: $actor->id,
                eventType: $isForceClose ? 'POS_SHIFT_FORCE_CLOSED' : 'POS_SHIFT_CLOSED',
                targetType: 'pos_shift',
                targetId: $shift->id,
                auditMetadata: [
                    'expected_closing_cash' => $expectedCash,
                    'actual_closing_cash' => $actualCash,
                    'closing_cash_variance' => $variance,
                    'variance_resolution' => $hasVariance ? $resolution : null,
                    'escalated_to_ta' => $resolved['requires_ta_escalation'],
                ],
                ipAddress: $ipAddress,
            );
        });

        $freshShift = $shift->fresh(['cashier:id,full_name,staff_id', 'device:id,device_name']);
        $freshShift?->setAttribute('cashier_name', $freshShift->cashier?->full_name);

        return [
            'ok' => true,
            'shift' => $freshShift,
            'approval_item_id' => $approvalItemId,
        ];
    }
}
