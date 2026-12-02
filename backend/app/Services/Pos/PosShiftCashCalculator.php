<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\PosShift;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Computes expected closing cash balances for single or batched POS shifts.
 */
final class PosShiftCashCalculator
{
    public function computeExpectedClosingCash(string $tenantId, PosShift $shift): float
    {
        $cashSales = (float) (DB::table('pos_orders')
            ->where('tenant_id', $tenantId)
            ->where('pos_shift_id', $shift->id)
            ->where('payment_method', 'CASH')
            ->sum('total_amount') ?? 0);

        $cashVoids = (float) (DB::table('pos_voids as pv')
            ->join('pos_orders as po', 'po.id', '=', 'pv.pos_order_id')
            ->where('pv.tenant_id', $tenantId)
            ->where('pv.pos_shift_id', $shift->id)
            ->where('po.payment_method', 'CASH')
            ->sum('pv.voided_amount') ?? 0);

        $cashIn = (float) (DB::table('pos_shift_events')
            ->where('tenant_id', $tenantId)
            ->where('pos_shift_id', $shift->id)
            ->where('event_type', 'CASH_IN')
            ->sum('amount') ?? 0);

        $cashOut = (float) (DB::table('pos_shift_events')
            ->where('tenant_id', $tenantId)
            ->where('pos_shift_id', $shift->id)
            ->where('event_type', 'CASH_OUT')
            ->sum('amount') ?? 0);

        return round((float) $shift->opening_cash_float + $cashSales + $cashIn - $cashOut - $cashVoids, 4);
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
        $openShifts = $shifts->filter(static fn (PosShift $shift): bool => $shift->status === 'OPEN');
        if ($openShifts->isEmpty()) {
            return [];
        }

        $openIds = $openShifts->pluck('id')->all();

        $salesByShift = DB::table('pos_orders')
            ->selectRaw('pos_shift_id, SUM(total_amount) as total')
            ->where('tenant_id', $tenantId)
            ->whereIn('pos_shift_id', $openIds)
            ->where('payment_method', 'CASH')
            ->groupBy('pos_shift_id')
            ->pluck('total', 'pos_shift_id');

        $voidsByShift = DB::table('pos_voids as pv')
            ->join('pos_orders as po', 'po.id', '=', 'pv.pos_order_id')
            ->selectRaw('pv.pos_shift_id, SUM(pv.voided_amount) as total')
            ->where('pv.tenant_id', $tenantId)
            ->whereIn('pv.pos_shift_id', $openIds)
            ->where('po.payment_method', 'CASH')
            ->groupBy('pv.pos_shift_id')
            ->pluck('total', 'pos_shift_id');

        $eventsByShift = DB::table('pos_shift_events')
            ->selectRaw('pos_shift_id, event_type, SUM(amount) as total')
            ->where('tenant_id', $tenantId)
            ->whereIn('pos_shift_id', $openIds)
            ->whereIn('event_type', ['CASH_IN', 'CASH_OUT'])
            ->groupBy('pos_shift_id', 'event_type')
            ->get();

        $cashInByShift = [];
        $cashOutByShift = [];
        foreach ($eventsByShift as $row) {
            if ($row->event_type === 'CASH_IN') {
                $cashInByShift[$row->pos_shift_id] = (float) $row->total;
            } elseif ($row->event_type === 'CASH_OUT') {
                $cashOutByShift[$row->pos_shift_id] = (float) $row->total;
            }
        }

        $expectedMap = [];
        foreach ($openShifts as $shift) {
            $cashSales = (float) ($salesByShift[$shift->id] ?? 0);
            $cashVoids = (float) ($voidsByShift[$shift->id] ?? 0);
            $cashIn = $cashInByShift[$shift->id] ?? 0.0;
            $cashOut = $cashOutByShift[$shift->id] ?? 0.0;

            $expectedMap[$shift->id] = round((float) $shift->opening_cash_float + $cashSales + $cashIn - $cashOut - $cashVoids, 4);
        }

        return $expectedMap;
    }
}
