<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosShift;
use App\Models\PosShiftEvent;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pos\PosShiftCashCalculator;
use App\Services\Pos\PosShiftCloseService;
use App\Services\Pos\PosShiftOfflineCloseService;
use App\Services\Pos\PosShiftOpenService;
use App\Services\Pos\PosShiftVarianceService;
use Illuminate\Support\Collection;

/**
 * Manages POS Shift Open, Cover Shift (12h expiry), Cash In/Out,
 * Blind Cash Count Close Register, Force Close Shift (with BM Cover-Shift SoD),
 * and Variance Resolution (Expense/Overage vs Staff Receivable PP 36/2021).
 */
final class ManagePosShiftAction
{
    public function __construct(
        private readonly PosShiftOpenService $openService,
        private readonly PosShiftCloseService $closeService,
        private readonly PosShiftOfflineCloseService $offlineCloseService,
        private readonly PosShiftVarianceService $varianceService,
        private readonly PosShiftCashCalculator $cashCalculator,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, shift: PosShift}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function openShift(Tenant $tenant, Branch $branch, PosDevice $device, User $actor, array $data, ?string $ipAddress = null): array
    {
        return $this->openService->openShift($tenant, $branch, $device, $actor, $data, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, event: PosShiftEvent}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function recordCashMovement(Tenant $tenant, User $actor, PosShift $shift, array $data): array
    {
        return $this->openService->recordCashMovement($tenant, $actor, $shift, $data);
    }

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
        return $this->closeService->closeShift($tenant, $actor, $shift, $data, $isForceClose, $ipAddress);
    }

    /**
     * Executed by ApprovalOutcomeDispatcher when Tenant Admin approves POS_COVER_SHIFT_VARIANCE.
     */
    public function applyApprovedCoverShiftVariance(ApprovalItem $item, User $taActor): void
    {
        $this->varianceService->applyApprovedCoverShiftVariance($item, $taActor);
    }

    public function computeExpectedClosingCash(string $tenantId, PosShift $shift): float
    {
        return $this->cashCalculator->computeExpectedClosingCash($tenantId, $shift);
    }

    /**
     * Batch-computes expected closing cash for all OPEN shifts in a collection
     * using 3 grouped queries instead of per-shift N+1 queries.
     *
     * @param  Collection<int, PosShift>  $shifts
     * @return array<string, float>
     */
    public function computeExpectedClosingCashMap(string $tenantId, Collection $shifts): array
    {
        return $this->cashCalculator->computeExpectedClosingCashMap($tenantId, $shifts);
    }

    /**
     * Finalizes an offline-closed POS shift after its batch orders and voids have been ingested,
     * recalculating expected closing cash server-side and posting variance GL/shortage claims.
     *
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
        $this->offlineCloseService->finalizeOfflineClose($tenant, $branch, $device, $shift, $actor, $shiftData);
    }
}
