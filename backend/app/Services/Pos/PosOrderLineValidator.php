<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\PosShift;
use App\Models\PosSyncInbox;

/**
 * Validates and resolves raw offline POS order lines against the master catalog, UoM, and branch pricing.
 */
final class PosOrderLineValidator
{
    public function __construct(
        private readonly PosStockAndLedgerHelper $helper,
        private readonly PosSyncAuditAndQuarantineService $auditService,
    ) {}

    /**
     * @param  array<string, mixed>  $rawOrder
     * @return array{
     *   ok: true,
     *   resolved_lines: list<array<string, mixed>>,
     *   calc_lines: list<array{qty: float, unit_price: float, tax_rate: float, discount_amount: float}>,
     *   price_variance_total: float,
     *   line_discount_sum: float
     * }|array{ok: false}
     */
    public function validateAndResolve(
        PosSyncInbox $inbox,
        Branch $branch,
        PosShift $shift,
        array $rawOrder,
        string $clientUuid,
        string $receiptNo,
    ): array {
        $tenantId = $inbox->tenant_id;
        $rawLines = (array) ($rawOrder['lines'] ?? []);
        if ($rawLines === []) {
            $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'EMPTY_ORDER_LINES', 'POS receipt has zero line items.', $rawOrder, $shift);

            return ['ok' => false];
        }

        $resolvedLines = [];
        $calcLines = [];
        $priceVarianceTotal = 0.0;
        $lineDiscountSum = 0.0;

        foreach ($rawLines as $rawLine) {
            if (! is_array($rawLine)) {
                $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'INVALID_LINE_PAYLOAD', 'Corrupt line item payload.', $rawOrder, $shift);

                return ['ok' => false];
            }

            $res = $this->helper->resolveProductAndUom($tenantId, $rawLine);
            if (! $res['ok']) {
                $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, $res['error_code'], $res['reason'], $rawOrder, $shift);

                return ['ok' => false];
            }

            $product = $res['product'];
            $qty = (float) ($rawLine['qty'] ?? 0);
            $expectedPrice = $this->helper->resolveCatalogUnitPrice($branch, $product, $res['uom_name'], $res['conversion']);
            $unitPrice = isset($rawLine['unit_price_snapshot']) ? (float) $rawLine['unit_price_snapshot'] : $expectedPrice;
            $taxRate = $this->helper->resolveEffectiveTaxRate($branch, $product);
            $discountAmt = (float) ($rawLine['discount_amount'] ?? 0);

            if ($qty <= 0.0) {
                $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'INVALID_QTY', 'Line item quantity must be positive.', $rawOrder, $shift);

                return ['ok' => false];
            }
            if ($unitPrice < 0.0 || $discountAmt < 0.0) {
                $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'INVALID_LINE_AMOUNTS', 'Line unit price and discount cannot be negative.', $rawOrder, $shift);

                return ['ok' => false];
            }

            $cappedLineDisc = min(round($qty * $unitPrice), round($discountAmt));
            $lineTotal = max(0.0, round($qty * $unitPrice - $cappedLineDisc, 4));
            $lineDiscountSum += $cappedLineDisc;

            $priceDiff = abs($unitPrice - $expectedPrice) * $qty;
            if ($priceDiff >= 1.0) {
                $priceVarianceTotal += $priceDiff;
            }

            $lineNoteRaw = isset($rawLine['note']) && is_scalar($rawLine['note']) ? trim((string) $rawLine['note']) : '';
            $lineNote = $lineNoteRaw !== '' ? mb_substr($lineNoteRaw, 0, 160) : null;

            $calcLines[] = ['qty' => $qty, 'unit_price' => $unitPrice, 'tax_rate' => $taxRate, 'discount_amount' => $cappedLineDisc];
            $resolvedLines[] = [
                'product' => $product,
                'uom_name' => $res['uom_name'],
                'conversion' => $res['conversion'],
                'qty' => $qty,
                'unit_price_snapshot' => $unitPrice,
                'tax_rate_snapshot' => $taxRate,
                'discount_amount' => $cappedLineDisc,
                'line_total' => $lineTotal,
                'note' => $lineNote,
            ];
        }

        return [
            'ok' => true,
            'resolved_lines' => $resolvedLines,
            'calc_lines' => $calcLines,
            'price_variance_total' => $priceVarianceTotal,
            'line_discount_sum' => $lineDiscountSum,
        ];
    }
}
