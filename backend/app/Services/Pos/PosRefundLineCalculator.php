<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\PosOrder;
use App\Models\PosOrderLine;
use App\Models\PosRefund;
use App\Models\Tenant;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Validates and computes per-line refund quantities, tax reversals, and return conditions.
 */
final class PosRefundLineCalculator
{
    /**
     * @param  list<array<string, mixed>>  $requestedLines
     * @return array{ok: true, line_records: list<array<string, mixed>>, total_refund: float, tax_reversal: float, overall_condition: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function calculate(Tenant $tenant, Branch $branch, PosOrder $order, array $requestedLines): array
    {
        $alreadyRefunded = (float) PosRefund::query()
            ->where('tenant_id', $tenant->id)
            ->where('pos_order_id', $order->id)
            ->whereIn('status', ['PENDING_APPROVAL', 'APPROVED', 'PROCESSED'])
            ->sum('refund_amount');

        $lineRecords = [];
        $totalRefund = 0.0;
        $taxReversal = 0.0;
        $conditions = [];

        foreach ($requestedLines as $reqLine) {
            /** @var PosOrderLine|null $orderLine */
            $orderLine = $order->lines->firstWhere('id', (string) $reqLine['pos_order_line_id']);
            if (! $orderLine instanceof PosOrderLine) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_ORDER_LINE', 'message' => 'Refund line does not belong to this POS receipt.'];
            }

            $qty = round((float) $reqLine['qty'], 4);
            $prevQty = (float) DB::table('pos_refund_lines as prl')
                ->join('pos_refunds as pr', 'pr.id', '=', 'prl.pos_refund_id')
                ->where('pr.tenant_id', $tenant->id)
                ->where('pr.pos_order_id', $order->id)
                ->whereIn('pr.status', ['PENDING_APPROVAL', 'APPROVED', 'PROCESSED'])
                ->where('prl.pos_order_line_id', $orderLine->id)
                ->sum('prl.qty');

            if ($qty <= 0.0 || ($prevQty + $qty) > ((float) $orderLine->qty + 0.0001)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'REFUND_QTY_EXCEEDS_SOLD',
                    'message' => 'Refund quantity exceeds remaining refundable quantity on the receipt.',
                ];
            }

            $conversion = (float) $orderLine->qty > 0.0 ? ((float) $orderLine->base_qty / (float) $orderLine->qty) : 1.0;
            $baseQty = round($qty * $conversion, 4);
            $unitGross = (float) $orderLine->qty > 0.0 ? ((float) $orderLine->line_total / (float) $orderLine->qty) : (float) $orderLine->unit_price_snapshot;
            $lineNet = round($qty * $unitGross, 4);
            $taxRate = (float) $orderLine->tax_rate_snapshot;
            $lineTax = $branch->is_tax_inclusive
                ? round($lineNet - ($lineNet / (1.0 + $taxRate)), 4)
                : round($lineNet * $taxRate, 4);
            $lineTotal = $branch->is_tax_inclusive ? $lineNet : round($lineNet + $lineTax, 4);

            $cond = strtoupper((string) $reqLine['return_condition']);
            $conditions[$cond] = true;
            $totalRefund += $lineTotal;
            $taxReversal += $lineTax;

            $lineRecords[] = [
                'order_line' => $orderLine,
                'condition' => $cond,
                'qty' => $qty,
                'base_qty' => $baseQty,
                'unit_price' => (float) $orderLine->unit_price_snapshot,
                'tax_rate' => $taxRate,
                'line_total' => $lineTotal,
            ];
        }

        if (($alreadyRefunded + $totalRefund) > ((float) $order->total_amount + 0.01)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'REFUND_EXCEEDS_ORDER_TOTAL',
                'message' => 'Cumulative refund amount cannot exceed original POS receipt total.',
            ];
        }

        return [
            'ok' => true,
            'line_records' => $lineRecords,
            'total_refund' => $totalRefund,
            'tax_reversal' => $taxReversal,
            'overall_condition' => count($conditions) > 1 ? 'MIXED' : (string) array_key_first($conditions),
        ];
    }
}
