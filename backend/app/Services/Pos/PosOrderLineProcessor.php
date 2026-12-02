<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Product;
use App\Services\Inventory\MovingAverageValuationService;
use Carbon\CarbonInterface;
use Symfony\Component\Uid\Uuid;

/**
 * Deducts moving-average stock and builds `pos_order_lines` payloads for committed POS orders.
 */
final class PosOrderLineProcessor
{
    public function __construct(
        private readonly MovingAverageValuationService $valuation,
    ) {}

    /**
     * @param  list<array{
     *   product: Product,
     *   uom_name: string,
     *   conversion: float,
     *   qty: float,
     *   unit_price_snapshot: float,
     *   tax_rate_snapshot: float,
     *   discount_amount: float,
     *   line_total: float,
     *   note?: ?string
     * }>  $resolvedLines
     * @return array{
     *   line_payloads: list<array<string, mixed>>,
     *   total_cogs: float,
     *   negative_skus: list<string>,
     *   concurrent_candidates: list<array{product_id: string, qty_delta: float}>
     * }
     */
    public function processLines(
        string $tenantId,
        string $branchId,
        string $orderId,
        array $resolvedLines,
        CarbonInterface $txTime,
    ): array {
        $totalCogs = 0.0;
        $negativeSkus = [];
        $concurrentCandidates = [];
        $linePayloads = [];

        foreach ($resolvedLines as $line) {
            /** @var Product $product */
            $product = $line['product'];
            $baseQty = round((float) $line['qty'] * (float) $line['conversion'], 4);
            $unitCost = 0.0;

            if ($product->is_stock_tracked && $baseQty > 0.0) {
                $out = $this->valuation->recordOutbound(
                    tenantId: $tenantId,
                    branchId: $branchId,
                    productId: $product->id,
                    outQty: $baseQty,
                    movementType: 'POS_SALE',
                    referenceType: 'POS_ORDER',
                    referenceId: $orderId,
                    occurredAt: $txTime,
                    allowNegative: true,
                );

                $unitCost = $out['unit_cost'];
                $totalCogs += $out['total_cost'];

                if ((float) $out['stock']->on_hand_qty < 0.0) {
                    $negativeSkus[] = $product->sku;
                }

                $concurrentCandidates[] = ['product_id' => $product->id, 'qty_delta' => $baseQty];
            }

            $linePayloads[] = [
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'pos_order_id' => $orderId,
                'product_id' => $product->id,
                'uom_name' => $line['uom_name'],
                'qty' => number_format((float) $line['qty'], 4, '.', ''),
                'base_qty' => number_format($baseQty, 4, '.', ''),
                'unit_price_snapshot' => number_format((float) $line['unit_price_snapshot'], 4, '.', ''),
                'tax_rate_snapshot' => number_format((float) $line['tax_rate_snapshot'], 4, '.', ''),
                'cogs_unit_cost' => number_format($unitCost, 4, '.', ''),
                'discount_amount' => number_format((float) ($line['discount_amount'] ?? 0), 4, '.', ''),
                'line_total' => number_format((float) $line['line_total'], 4, '.', ''),
                'note' => isset($line['note']) && is_string($line['note']) && trim($line['note']) !== ''
                    ? mb_substr(trim($line['note']), 0, 160)
                    : null,
                'is_sample_data' => false,
            ];
        }

        return [
            'line_payloads' => $linePayloads,
            'total_cogs' => $totalCogs,
            'negative_skus' => $negativeSkus,
            'concurrent_candidates' => $concurrentCandidates,
        ];
    }
}
