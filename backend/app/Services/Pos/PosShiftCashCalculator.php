<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\PosShift;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Computes expected closing cash balances for single or batched POS shifts,
 * accounting for split-tender CASH legs in `pos_order_payments`.
 */
final class PosShiftCashCalculator
{
    public function computeExpectedClosingCash(string $tenantId, PosShift $shift): float
    {
        $splitCashSales = (float) (DB::table('pos_order_payments')
            ->where('tenant_id', $tenantId)
            ->where('pos_shift_id', $shift->id)
            ->where('payment_method', 'CASH')
            ->sum('amount') ?? 0);

        $legacyCashSales = (float) (DB::table('pos_orders as po')
            ->where('po.tenant_id', $tenantId)
            ->where('po.pos_shift_id', $shift->id)
            ->where('po.payment_method', 'CASH')
            ->whereNotExists(static function ($sub) use ($tenantId): void {
                $sub->selectRaw('1')
                    ->from('pos_order_payments as pop')
                    ->whereColumn('pop.pos_order_id', 'po.id')
                    ->where('pop.tenant_id', $tenantId);
            })
            ->sum('po.total_amount') ?? 0);

        $splitCashVoids = (float) (DB::table('pos_voids as pv')
            ->join('pos_order_payments as pop', 'pop.pos_order_id', '=', 'pv.pos_order_id')
            ->where('pv.tenant_id', $tenantId)
            ->where('pv.pos_shift_id', $shift->id)
            ->where('pop.payment_method', 'CASH')
            ->sum('pop.amount') ?? 0);

        $legacyCashVoids = (float) (DB::table('pos_voids as pv')
            ->join('pos_orders as po', 'po.id', '=', 'pv.pos_order_id')
            ->where('pv.tenant_id', $tenantId)
            ->where('pv.pos_shift_id', $shift->id)
            ->where('po.payment_method', 'CASH')
            ->whereNotExists(static function ($sub) use ($tenantId): void {
                $sub->selectRaw('1')
                    ->from('pos_order_payments as pop')
                    ->whereColumn('pop.pos_order_id', 'po.id')
                    ->where('pop.tenant_id', $tenantId);
            })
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

        $cashSales = $splitCashSales + $legacyCashSales;
        $cashVoids = $splitCashVoids + $legacyCashVoids;

        return round((float) $shift->opening_cash_float + $cashSales + $cashIn - $cashOut - $cashVoids, 4);
    }

    /**
     * Batch-computes expected closing cash for all OPEN shifts in a collection.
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

        $splitSalesByShift = DB::table('pos_order_payments')
            ->selectRaw('pos_shift_id, SUM(amount) as total')
            ->where('tenant_id', $tenantId)
            ->whereIn('pos_shift_id', $openIds)
            ->where('payment_method', 'CASH')
            ->groupBy('pos_shift_id')
            ->pluck('total', 'pos_shift_id');

        $legacySalesByShift = DB::table('pos_orders as po')
            ->selectRaw('po.pos_shift_id, SUM(po.total_amount) as total')
            ->where('po.tenant_id', $tenantId)
            ->whereIn('po.pos_shift_id', $openIds)
            ->where('po.payment_method', 'CASH')
            ->whereNotExists(static function ($sub) use ($tenantId): void {
                $sub->selectRaw('1')
                    ->from('pos_order_payments as pop')
                    ->whereColumn('pop.pos_order_id', 'po.id')
                    ->where('pop.tenant_id', $tenantId);
            })
            ->groupBy('po.pos_shift_id')
            ->pluck('total', 'pos_shift_id');

        $splitVoidsByShift = DB::table('pos_voids as pv')
            ->join('pos_order_payments as pop', 'pop.pos_order_id', '=', 'pv.pos_order_id')
            ->selectRaw('pv.pos_shift_id, SUM(pop.amount) as total')
            ->where('pv.tenant_id', $tenantId)
            ->whereIn('pv.pos_shift_id', $openIds)
            ->where('pop.payment_method', 'CASH')
            ->groupBy('pv.pos_shift_id')
            ->pluck('total', 'pos_shift_id');

        $legacyVoidsByShift = DB::table('pos_voids as pv')
            ->join('pos_orders as po', 'po.id', '=', 'pv.pos_order_id')
            ->selectRaw('pv.pos_shift_id, SUM(pv.voided_amount) as total')
            ->where('pv.tenant_id', $tenantId)
            ->whereIn('pv.pos_shift_id', $openIds)
            ->where('po.payment_method', 'CASH')
            ->whereNotExists(static function ($sub) use ($tenantId): void {
                $sub->selectRaw('1')
                    ->from('pos_order_payments as pop')
                    ->whereColumn('pop.pos_order_id', 'po.id')
                    ->where('pop.tenant_id', $tenantId);
            })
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
            $cashSales = (float) ($splitSalesByShift[$shift->id] ?? 0) + (float) ($legacySalesByShift[$shift->id] ?? 0);
            $cashVoids = (float) ($splitVoidsByShift[$shift->id] ?? 0) + (float) ($legacyVoidsByShift[$shift->id] ?? 0);
            $cashIn = $cashInByShift[$shift->id] ?? 0.0;
            $cashOut = $cashOutByShift[$shift->id] ?? 0.0;

            $expectedMap[$shift->id] = round((float) $shift->opening_cash_float + $cashSales + $cashIn - $cashOut - $cashVoids, 4);
        }

        return $expectedMap;
    }
}
