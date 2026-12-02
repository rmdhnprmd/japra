<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosShift;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Carbon;

/**
 * Finalizes offline-closed POS shifts after batch orders and voids have been ingested.
 */
final class PosShiftOfflineCloseService
{
    public function __construct(
        private readonly PosShiftCashCalculator $cashCalculator,
        private readonly PosShiftVarianceService $varianceService,
    ) {}

    /**
     * @param  array<string, mixed>  $shiftData
     */
    public function finalizeOfflineClose(
        Tenant $tenant,
        Branch $branch,
        PosDevice $device,
        PosShift $shift,
        User $actor,
        array $shiftData,
    ): void {
        if ($shift->status !== 'OPEN') {
            return;
        }

        $expectedCash = $this->cashCalculator->computeExpectedClosingCash($tenant->id, $shift);
        $actualCash = isset($shiftData['actual_closing_cash']) && is_numeric($shiftData['actual_closing_cash'])
            ? round((float) $shiftData['actual_closing_cash'], 4)
            : $expectedCash;
        $variance = round($actualCash - $expectedCash, 4);
        $rawRes = isset($shiftData['variance_resolution']) ? strtoupper((string) $shiftData['variance_resolution']) : 'EXPENSE_OR_OVERAGE';
        $resolution = in_array($rawRes, ['EXPENSE_OR_OVERAGE', 'STAFF_RECEIVABLE'], true)
            ? $rawRes
            : 'EXPENSE_OR_OVERAGE';

        $hasVariance = abs($variance) >= 1.0;
        $resolved = $this->varianceService->resolveCloseVariance(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            shift: $shift,
            expectedCash: $expectedCash,
            actualCash: $actualCash,
            variance: $variance,
            resolution: $resolution,
            nonEscalatedStatus: 'CLOSED',
            summaryLabel: 'Offline Cover Shift',
        );

        $shift->forceFill([
            'status' => $resolved['final_status'],
            'expected_closing_cash' => number_format($expectedCash, 4, '.', ''),
            'actual_closing_cash' => number_format($actualCash, 4, '.', ''),
            'closing_cash_variance' => number_format($variance, 4, '.', ''),
            'variance_resolution' => $hasVariance ? $resolution : null,
            'variance_journal_entry_id' => $resolved['journal_id'],
            'shortage_claim_id' => $resolved['claim_id'],
            'approval_item_id' => $resolved['approval_item_id'],
            'closed_at' => Carbon::parse((string) ($shiftData['closed_at'] ?? now())),
            'closed_by' => $actor->id,
            'offline_closed' => true,
        ])->save();

        $device->forceFill(['last_shift_status' => $resolved['final_status']])->save();
    }
}
