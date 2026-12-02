<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Pos\PosStockAndLedgerHelper;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves QRIS checkout intent line items against authoritative server catalog prices/taxes
 * and computes order totals.
 */
final class PosQrisIntentLineResolver
{
    public function __construct(
        private readonly PosStockAndLedgerHelper $helper,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, lines: list<array<string, mixed>>, order_type: string, order_label: ?string, subtotal_amount: float, discount_amount: float, service_charge_amount: float, tax_amount: float, total_amount: float}|array{ok: false, status: int, error: string, message: string}
     */
    public function resolveAndComputeTotals(Tenant $tenant, Branch $branch, array $data): array
    {
        $resolvedLines = [];
        $calcLines = [];

        foreach ((array) $data['lines'] as $rawLine) {
            $res = $this->helper->resolveProductAndUom($tenant->id, (array) $rawLine);
            if (! $res['ok']) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => $res['error_code'],
                    'message' => $res['reason'],
                ];
            }

            $qty = (float) $rawLine['qty'];
            // Always derive price and tax rate from authoritative server catalog (prevent client price tampering).
            $unitPrice = $this->helper->resolveCatalogUnitPrice($branch, $res['product'], $res['uom_name'], $res['conversion']);
            $taxRate = $this->helper->resolveEffectiveTaxRate($branch, $res['product']);
            $lineDisc = max(0.0, min(round($qty * $unitPrice), round((float) ($rawLine['discount_amount'] ?? 0))));
            $lineTotal = max(0.0, round($qty * $unitPrice - $lineDisc, 4));

            $calcLines[] = [
                'qty' => $qty,
                'unit_price' => $unitPrice,
                'tax_rate' => $taxRate,
                'discount_amount' => $lineDisc,
            ];

            $lineNote = isset($rawLine['note']) && is_string($rawLine['note']) && trim($rawLine['note']) !== ''
                ? mb_substr(trim($rawLine['note']), 0, 160)
                : null;

            $resolvedLines[] = [
                'product_id' => $res['product']->id,
                'sku' => $res['product']->sku,
                'uom_name' => $res['uom_name'],
                'qty' => $qty,
                'unit_price_snapshot' => $unitPrice,
                'tax_rate_snapshot' => $taxRate,
                'discount_amount' => $lineDisc,
                'line_total' => $lineTotal,
                'note' => $lineNote,
            ];
        }

        $rawOrderType = strtoupper(trim((string) ($data['order_type'] ?? 'DIRECT')));
        $orderType = in_array($rawOrderType, ['DIRECT', 'DINE_IN', 'TAKEAWAY', 'DELIVERY'], true) ? $rawOrderType : 'DIRECT';
        $rawOrderLabel = isset($data['order_label']) && is_string($data['order_label']) ? trim($data['order_label']) : '';
        $orderLabel = $rawOrderLabel !== '' ? mb_substr($rawOrderLabel, 0, 60) : null;

        $computed = $this->helper->computeOrderTotals($branch, $calcLines, (float) ($data['discount_amount'] ?? 0));
        if ($computed['total_amount'] <= 0.0) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_ORDER_TOTAL',
                'message' => 'Total pembayaran QRIS harus lebih besar dari Rp 0.',
            ];
        }

        return [
            'ok' => true,
            'lines' => $resolvedLines,
            'order_type' => $orderType,
            'order_label' => $orderLabel,
            'subtotal_amount' => $computed['subtotal_amount'],
            'discount_amount' => $computed['discount_amount'],
            'service_charge_amount' => $computed['service_charge_amount'],
            'tax_amount' => $computed['tax_amount'],
            'total_amount' => $computed['total_amount'],
        ];
    }
}
