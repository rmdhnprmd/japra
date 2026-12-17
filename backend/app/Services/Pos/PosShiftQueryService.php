<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Actions\Pos\ManagePosShiftAction;
use App\Models\Branch;
use App\Models\PosShift;
use App\Models\Tenant;
use Illuminate\Support\Facades\DB;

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
        $shiftIds = $shifts->pluck('id')->all();

        $breakdownMap = [];
        if ($shiftIds !== []) {
            $channelRows = DB::table('pos_order_payments as pop')
                ->leftJoin('pos_payment_channels as ppc', 'ppc.id', '=', 'pop.pos_payment_channel_id')
                ->where('pop.tenant_id', $tenant->id)
                ->whereIn('pop.pos_shift_id', $shiftIds)
                ->whereNotExists(static function ($sub) use ($tenant): void {
                    $sub->selectRaw('1')
                        ->from('pos_voids as pv')
                        ->whereColumn('pv.pos_order_id', 'pop.pos_order_id')
                        ->where('pv.tenant_id', $tenant->id);
                })
                ->groupBy([
                    'pop.pos_shift_id',
                    'pop.pos_payment_channel_id',
                    'ppc.code',
                    'ppc.name',
                    'ppc.bank_name',
                    'pop.payment_method',
                    'pop.card_type',
                ])
                ->selectRaw('
                    pop.pos_shift_id,
                    pop.pos_payment_channel_id,
                    ppc.code as channel_code,
                    ppc.name as channel_name,
                    ppc.bank_name,
                    pop.payment_method,
                    pop.card_type,
                    COUNT(*) as tx_count,
                    SUM(pop.amount) as gross_amount,
                    SUM(pop.mdr_amount) as mdr_amount
                ')
                ->get();

            foreach ($channelRows as $row) {
                $breakdownMap[$row->pos_shift_id][] = [
                    'pos_payment_channel_id' => $row->pos_payment_channel_id !== null ? (string) $row->pos_payment_channel_id : null,
                    'channel_code' => $row->channel_code !== null ? (string) $row->channel_code : null,
                    'channel_name' => $row->channel_name !== null ? (string) $row->channel_name : (string) $row->payment_method,
                    'bank_name' => $row->bank_name !== null ? (string) $row->bank_name : null,
                    'payment_method' => (string) $row->payment_method,
                    'card_type' => $row->card_type !== null ? (string) $row->card_type : null,
                    'tx_count' => (int) $row->tx_count,
                    'gross_amount' => round((float) $row->gross_amount, 4),
                    'mdr_amount' => round((float) $row->mdr_amount, 4),
                ];
            }
        }

        return $shifts->map(function (PosShift $s) use ($expectedCashMap, $breakdownMap): array {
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
                'channel_breakdown' => $breakdownMap[$s->id] ?? [],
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
