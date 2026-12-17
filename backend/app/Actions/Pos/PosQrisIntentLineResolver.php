<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Actions\Crm\ManageLoyaltyAccountAction;
use App\Actions\Crm\ManageVoucherAction;
use App\Models\Branch;
use App\Models\Tenant;
use App\Services\Crm\CrmEntitlementGuard;
use App\Services\Pos\PosStockAndLedgerHelper;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves QRIS checkout intent line items against authoritative server catalog prices/taxes
 * and computes order totals (including optional voucher discount & loyalty point redemption).
 */
final class PosQrisIntentLineResolver
{
    public function __construct(
        private readonly PosStockAndLedgerHelper $helper,
        private readonly ManageVoucherAction $voucherAction,
        private readonly ManageLoyaltyAccountAction $loyaltyAction,
        private readonly CrmEntitlementGuard $crmEntitlement,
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

        $afterLineDisc = 0.0;
        foreach ($calcLines as $cl) {
            $afterLineDisc += max(0.0, round($cl['qty'] * $cl['unit_price']) - $cl['discount_amount']);
        }

        $customerId = isset($data['customer_id']) && is_string($data['customer_id']) && trim($data['customer_id']) !== ''
            ? trim($data['customer_id'])
            : null;
        $voucherCode = isset($data['voucher_code']) && is_string($data['voucher_code']) && trim($data['voucher_code']) !== ''
            ? strtoupper(trim($data['voucher_code']))
            : null;
        $voucherDiscount = 0.0;
        if ($voucherCode !== null) {
            if ($this->crmEntitlement->check($tenant) !== null) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'error' => 'CRM_NOT_ENTITLED', 'message' => 'CRM voucher requires active CRM entitlement.'];
            }
            $vCheck = $this->voucherAction->validateVoucher($tenant, $voucherCode, $afterLineDisc, $customerId);
            if (! $vCheck['ok']) {
                return ['ok' => false, 'status' => $vCheck['status'], 'error' => $vCheck['error'], 'message' => $vCheck['message']];
            }
            $voucherDiscount = (float) $vCheck['discount_amount'];
        }

        $manualCartDiscount = max(0.0, round((float) ($data['discount_amount'] ?? 0) - $voucherDiscount));
        $computed = $this->helper->computeOrderTotals($branch, $calcLines, round($manualCartDiscount + $voucherDiscount, 4));

        $redeemedPoints = max(0, (int) ($data['redeemed_points'] ?? 0));
        $loyaltyRedeemAmount = 0.0;
        if ($redeemedPoints > 0) {
            if ($customerId === null) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CUSTOMER_REQUIRED_FOR_LOYALTY', 'message' => 'Customer ID is required to redeem loyalty points.'];
            }
            $preview = $this->loyaltyAction->previewRedemption($tenant->id, $customerId, $redeemedPoints);
            if (! $preview['ok']) {
                return ['ok' => false, 'status' => $preview['status'], 'error' => $preview['error'], 'message' => $preview['message']];
            }
            $loyaltyRedeemAmount = min($computed['total_amount'], (float) $preview['monetary_value']);
        }

        $netPayable = max(0.0, round($computed['total_amount'] - $loyaltyRedeemAmount, 4));
        if ($netPayable <= 0.0) {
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
            'total_amount' => $netPayable,
            'gross_for_voucher' => $afterLineDisc,
            'voucher_code' => $voucherCode,
            'voucher_discount_amount' => $voucherDiscount,
            'redeemed_points' => $redeemedPoints,
            'loyalty_redeem_amount' => $loyaltyRedeemAmount,
        ];
    }
}
