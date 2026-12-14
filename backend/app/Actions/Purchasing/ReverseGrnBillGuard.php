<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\GoodsReceivedNote;
use App\Models\GoodsReceivedNoteLine;
use App\Models\PurchaseOrder;
use App\Models\SupplierBill;
use Symfony\Component\HttpFoundation\Response;

/**
 * Verifies that reversing a POSTED GRN will not leave active/verified Supplier Bills under-covered.
 */
final class ReverseGrnBillGuard
{
    private const ACTIVE_BILL_STATUSES = [
        'PENDING_VERIFICATION',
        'VERIFIED',
        'APPROVED',
        'PARTIALLY_PAID',
        'PAID',
    ];

    /**
     * @return array{ok: false, status: int, error: string, message: string}|null
     */
    public function check(string $tenantId, PurchaseOrder $po, GoodsReceivedNote $grn): ?array
    {
        $activeBills = SupplierBill::query()
            ->with('lines')
            ->where('tenant_id', $tenantId)
            ->where('purchase_order_id', $po->id)
            ->whereIn('status', self::ACTIVE_BILL_STATUSES)
            ->get();

        if ($activeBills->isEmpty()) {
            return null;
        }

        $billedQty = 0.0;
        $billedSubtotal = 0.0;
        /** @var array<string, float> $billedQtyByPoLine */
        $billedQtyByPoLine = [];
        /** @var array<string, float> $billedSubtotalByPoLine */
        $billedSubtotalByPoLine = [];

        foreach ($activeBills as $bill) {
            foreach ($bill->lines as $line) {
                $qty = (float) $line->qty;
                $lineSub = round($qty * (float) $line->unit_price, 4);
                $billedQty += $qty;
                $billedSubtotal += $lineSub;

                if ($line->purchase_order_line_id !== null && $line->purchase_order_line_id !== '') {
                    $poLineId = (string) $line->purchase_order_line_id;
                    $billedQtyByPoLine[$poLineId] = ($billedQtyByPoLine[$poLineId] ?? 0.0) + $qty;
                    $billedSubtotalByPoLine[$poLineId] = round(($billedSubtotalByPoLine[$poLineId] ?? 0.0) + $lineSub, 4);
                }
            }
        }
        $billedSubtotal = round($billedSubtotal, 4);

        $remainingLines = GoodsReceivedNoteLine::query()
            ->join('goods_received_notes as grn', 'grn.id', '=', 'goods_received_note_lines.goods_received_note_id')
            ->where('goods_received_note_lines.tenant_id', $tenantId)
            ->where('grn.purchase_order_id', $po->id)
            ->where('grn.status', 'POSTED')
            ->where('grn.id', '!=', $grn->id)
            ->select([
                'goods_received_note_lines.purchase_order_line_id',
                'goods_received_note_lines.received_qty',
                'goods_received_note_lines.line_total',
            ])
            ->get();

        $remainingQty = 0.0;
        $remainingSubtotal = 0.0;
        /** @var array<string, float> $remainingQtyByPoLine */
        $remainingQtyByPoLine = [];
        /** @var array<string, float> $remainingSubtotalByPoLine */
        $remainingSubtotalByPoLine = [];

        foreach ($remainingLines as $line) {
            $qty = (float) $line->received_qty;
            $lineTotal = (float) $line->line_total;
            $remainingQty += $qty;
            $remainingSubtotal += $lineTotal;

            if ($line->purchase_order_line_id !== null && $line->purchase_order_line_id !== '') {
                $poLineId = (string) $line->purchase_order_line_id;
                $remainingQtyByPoLine[$poLineId] = ($remainingQtyByPoLine[$poLineId] ?? 0.0) + $qty;
                $remainingSubtotalByPoLine[$poLineId] = round(($remainingSubtotalByPoLine[$poLineId] ?? 0.0) + $lineTotal, 4);
            }
        }
        $remainingSubtotal = round($remainingSubtotal, 4);

        foreach ($billedQtyByPoLine as $poLineId => $lineBilledQty) {
            $lineRemQty = $remainingQtyByPoLine[$poLineId] ?? 0.0;
            $lineBilledSub = $billedSubtotalByPoLine[$poLineId] ?? 0.0;
            $lineRemSub = $remainingSubtotalByPoLine[$poLineId] ?? 0.0;

            if ($lineBilledQty > ($lineRemQty + 0.0001) || $lineBilledSub > ($lineRemSub + 1.0)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'GRN_LINKED_TO_SUPPLIER_BILL',
                    'message' => "Cannot reverse {$grn->grn_number} because active or verified Supplier Bills on PO {$po->po_number} depend on this received quantity.",
                ];
            }
        }

        if ($billedQty > ($remainingQty + 0.0001) || $billedSubtotal > ($remainingSubtotal + 1.0)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'GRN_LINKED_TO_SUPPLIER_BILL',
                'message' => "Cannot reverse {$grn->grn_number} because active or verified Supplier Bills on PO {$po->po_number} depend on this received quantity.",
            ];
        }

        return null;
    }
}
