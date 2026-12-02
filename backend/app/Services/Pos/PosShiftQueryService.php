<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Actions\Pos\ManagePosShiftAction;
use App\Models\Branch;
use App\Models\PosShift;
use App\Models\Tenant;

final class PosShiftQueryService
{
    public function __construct(
        private readonly ManagePosShiftAction $manageShift,
    ) {}

    /** @return list<array<string, mixed>> */
    public function listShifts(Tenant $tenant, ?Branch $branch, ?string $status): array
    {
        $shifts = PosShift::query()
            ->with(['branch:id,code,name', 'device:id,device_name,is_sandbox,status', 'cashier:id,full_name,staff_id', 'closer:id,full_name', 'events'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($status !== null && $status !== '', static fn ($q) => $q->where('status', strtoupper($status)))
            ->orderByDesc('opened_at')
            ->limit(60)
            ->get();

        $expectedCashMap = $this->manageShift->computeExpectedClosingCashMap($tenant->id, $shifts);

        return $shifts->map(function (PosShift $s) use ($expectedCashMap): array {
            $expectedCash = $s->status === 'OPEN'
                ? ($expectedCashMap[$s->id] ?? (float) $s->opening_cash_float)
                : (float) ($s->expected_closing_cash ?? 0);

            return [
                'id' => $s->id,
                'branch_id' => $s->branch_id,
                'branch_name' => $s->branch?->name,
                'device_id' => $s->device_id,
                'device_name' => $s->device?->device_name,
                'shift_number' => $s->shift_number,
                'cashier_user_id' => $s->cashier_user_id,
                'cashier_name' => $s->cashier?->full_name,
                'is_cover_shift' => (bool) $s->is_cover_shift,
                'cover_shift_reason' => $s->cover_shift_reason,
                'cover_shift_expires_at' => $s->cover_shift_expires_at?->toIso8601String(),
                'status' => $s->status,
                'opening_cash_float' => (float) $s->opening_cash_float,
                'expected_closing_cash' => $expectedCash,
                'actual_closing_cash' => $s->actual_closing_cash !== null ? (float) $s->actual_closing_cash : null,
                'closing_cash_variance' => $s->closing_cash_variance !== null ? (float) $s->closing_cash_variance : null,
                'variance_resolution' => $s->variance_resolution,
                'opened_at' => $s->opened_at?->toIso8601String(),
                'closed_at' => $s->closed_at?->toIso8601String(),
                'closed_by_name' => $s->closer?->full_name,
                'events' => $s->events->map(static fn ($e): array => [
                    'id' => $e->id,
                    'event_type' => $e->event_type,
                    'amount' => (float) $e->amount,
                    'notes' => $e->notes,
                    'created_at' => $e->created_at?->toIso8601String(),
                ])->values()->all(),
            ];
        })->values()->all();
    }
}
