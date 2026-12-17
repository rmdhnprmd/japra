<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Enums\RuleCode;
use App\Enums\SecurityAuditEventType;
use App\Models\Branch;
use App\Models\PosOrder;
use App\Models\PosShift;
use App\Models\User;
use Symfony\Component\Uid\Uuid;

/**
 * Detects offline POS order anomalies: catalog price variance, excessive offline discount,
 * client total tamper, revoked manager PIN, and manual clock calibration.
 */
final class PosOrderAnomalyDetector
{
    public function __construct(
        private readonly PosSyncAuditAndQuarantineService $auditService,
    ) {}

    /**
     * @param  array<string, mixed>  $rawOrder
     * @param  array<string, mixed>  $batchPayload
     * @param  array{subtotal_amount: float, discount_amount: float, total_amount: float}  $computedTotals
     */
    public function detectAndRecord(
        string $tenantId,
        Branch $branch,
        PosShift $shift,
        PosOrder $order,
        string $actorId,
        array $rawOrder,
        array $batchPayload,
        array $computedTotals,
        float $priceVarianceTotal,
    ): ?string {
        $anomalyDetected = null;

        $discountAmt = (float) ($computedTotals['manual_discount_amount'] ?? $computedTotals['discount_amount']);
        $discountBase = max(0.0, $computedTotals['subtotal_amount']);
        $discountPct = $discountBase > 0.0 ? ($discountAmt / $discountBase) * 100.0 : 0.0;
        $shiftDiscountBefore = (float) PosOrder::query()
            ->where('tenant_id', $tenantId)
            ->where('pos_shift_id', $shift->id)
            ->where('id', '!=', $order->id)
            ->sum('discount_amount');

        $hasValidManagerAuth = false;
        if (! empty($rawOrder['authorizer_user_id']) && Uuid::isValid((string) $rawOrder['authorizer_user_id'])) {
            $authUser = User::query()->where('tenant_id', $tenantId)->where('status', 'ACTIVE')->with('roles')->find((string) $rawOrder['authorizer_user_id']);
            $hasValidManagerAuth = $authUser instanceof User
                && ($authUser->hasRole('BRANCH_MANAGER') || $authUser->acting_as_bm_branch_id === $branch->id || $authUser->isTenantAdmin());
        }

        $exceedsOfflineDiscountLimit = $discountAmt > 0.0 && ! $hasValidManagerAuth && (
            $discountPct > PosDeviceAuthService::OFFLINE_DISCOUNT_MAX_PCT
            || ($shiftDiscountBefore + $discountAmt) > PosDeviceAuthService::OFFLINE_DISCOUNT_MAX_AMOUNT_PER_SHIFT
        );
        $clientTotal = isset($rawOrder['total_amount']) ? (float) $rawOrder['total_amount'] : $computedTotals['total_amount'];
        $totalTamperDiff = abs($clientTotal - $computedTotals['total_amount']);
        $unusualDiscount = ! empty($rawOrder['flag_unusual_discount']) || $exceedsOfflineDiscountLimit;

        if ($priceVarianceTotal >= 1.0 || ($discountAmt > 0.0 && $unusualDiscount) || $totalTamperDiff >= 5.0) {
            $this->auditService->upsertAnomalyAudit(
                tenantId: $tenantId,
                branchId: $branch->id,
                posOrderId: $order->id,
                shiftId: $shift->id,
                cashierId: $actorId,
                ruleCode: RuleCode::ANOMALY_FLAG_NEEDS_AUDIT->value,
                discrepancyAmount: round($priceVarianceTotal + ($unusualDiscount ? $discountAmt : 0.0) + ($totalTamperDiff >= 5.0 ? $totalTamperDiff : 0.0), 4),
                details: [
                    'price_variance' => $priceVarianceTotal,
                    'discount_amount' => $discountAmt,
                    'exceeds_offline_discount_limit' => $exceedsOfflineDiscountLimit,
                    'client_total_tamper_diff' => $totalTamperDiff >= 5.0 ? $totalTamperDiff : 0.0,
                    'receipt_number' => $order->receipt_number,
                ],
            );
            $anomalyDetected = RuleCode::ANOMALY_FLAG_NEEDS_AUDIT->value;
        }

        if (! empty($rawOrder['authorizer_user_id']) && isset($rawOrder['authorizer_pin_version'])) {
            $authorizer = User::query()->where('tenant_id', $tenantId)->find((string) $rawOrder['authorizer_user_id']);
            if ($authorizer instanceof User && (int) $rawOrder['authorizer_pin_version'] < (int) $authorizer->pin_verifiers_version) {
                $this->auditService->upsertAnomalyAudit(
                    tenantId: $tenantId,
                    branchId: $branch->id,
                    posOrderId: $order->id,
                    shiftId: $shift->id,
                    cashierId: $actorId,
                    ruleCode: RuleCode::REVOKED_MANAGER_PIN_USED_OFFLINE->value,
                    discrepancyAmount: (float) ($rawOrder['discount_amount'] ?? $order->total_amount),
                    details: [
                        'used_pin_version' => (int) $rawOrder['authorizer_pin_version'],
                        'current_pin_version' => (int) $authorizer->pin_verifiers_version,
                    ],
                    revokedAuthorizerId: $authorizer->id,
                    pinRevokedAt: $authorizer->pos_pin_rotated_at,
                );
                $anomalyDetected = RuleCode::REVOKED_MANAGER_PIN_USED_OFFLINE->value;
            }
        }

        if ((bool) ($rawOrder['manual_clock_calibrated'] ?? ($batchPayload['manual_clock_calibrated'] ?? false))) {
            $this->auditService->upsertAnomalyAudit(
                tenantId: $tenantId,
                branchId: $branch->id,
                posOrderId: $order->id,
                shiftId: $shift->id,
                cashierId: $actorId,
                ruleCode: SecurityAuditEventType::FLAG_MANUAL_CLOCK_CALIBRATED->value,
                discrepancyAmount: 0.0,
                details: [
                    'calibrated_at' => $rawOrder['transaction_timestamp'] ?? now()->toIso8601String(),
                    'receipt_number' => $order->receipt_number,
                ],
            );
            $anomalyDetected = SecurityAuditEventType::FLAG_MANUAL_CLOCK_CALIBRATED->value;
        }

        return $anomalyDetected;
    }
}
