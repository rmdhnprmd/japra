<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Enums\RuleCode;
use App\Models\Branch;
use App\Models\PosOrder;
use App\Models\PosShift;
use App\Models\PosSyncInbox;
use App\Models\PosVoid;
use App\Models\User;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Symfony\Component\Uid\Uuid;

/**
 * Processes offline Same-Shift POS Voids with SoD, quota, and revoked-PIN checks,
 * restocking inventory and posting GL reversal entries.
 */
final class PosOfflineVoidService
{
    public function __construct(
        private readonly MovingAverageValuationService $valuation,
        private readonly PosOrderJournalPoster $journalPoster,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly PosSyncAuditAndQuarantineService $auditService,
    ) {}

    /**
     * @param  array<string, mixed>  $rawVoid
     * @return array{status: 'COMMITTED'|'FAILED', anomaly_code?: string}
     */
    public function ingestOfflineVoid(PosSyncInbox $inbox, Branch $branch, array $rawVoid): array
    {
        $tenantId = $inbox->tenant_id;
        $orderUuid = (string) ($rawVoid['order_client_generated_uuid'] ?? $rawVoid['order_client_uuid'] ?? '');
        $failureTargetUuid = Uuid::isValid($orderUuid) ? $orderUuid : Uuid::v7()->toRfc4122();
        $order = $orderUuid !== '' && Uuid::isValid($orderUuid)
            ? PosOrder::query()->where('tenant_id', $tenantId)->where('client_generated_uuid', $orderUuid)->with('lines')->first()
            : null;

        if (! $order instanceof PosOrder) {
            $this->auditService->recordFailedItem(
                $inbox,
                $branch->id,
                $failureTargetUuid,
                (string) ($rawVoid['receipt_number'] ?? 'VOID-OFFLINE'),
                'VOID_ORDER_NOT_FOUND',
                'Target POS receipt was not found for offline void synchronization.',
                $rawVoid,
            );

            return ['status' => 'FAILED'];
        }

        if ($order->branch_id !== $branch->id) {
            $this->auditService->recordFailedItem(
                $inbox,
                $branch->id,
                $order->client_generated_uuid,
                $order->receipt_number,
                'BRANCH_CONTEXT_MISMATCH',
                'Offline void belongs to a different branch.',
                $rawVoid,
            );

            return ['status' => 'FAILED'];
        }

        if (PosVoid::query()->where('tenant_id', $tenantId)->where('pos_order_id', $order->id)->exists()) {
            return ['status' => 'COMMITTED'];
        }

        $shift = PosShift::query()->where('tenant_id', $tenantId)->find($order->pos_shift_id);
        $authorizerId = trim((string) ($rawVoid['authorized_by_user_id'] ?? $rawVoid['authorizer_user_id'] ?? ''));
        $authorizer = $authorizerId !== '' && Uuid::isValid($authorizerId)
            ? User::query()->where('tenant_id', $tenantId)->where('status', 'ACTIVE')->with('roles')->find($authorizerId)
            : null;

        if (
            ! $authorizer instanceof User
            || (! $authorizer->hasRole('BRANCH_MANAGER') && $authorizer->acting_as_bm_branch_id !== $branch->id && ! $authorizer->isTenantAdmin())
        ) {
            $this->auditService->recordFailedItem(
                $inbox,
                $branch->id,
                $order->client_generated_uuid,
                $order->receipt_number,
                'UNAUTHORIZED_OFFLINE_VOID_AUTHORIZER',
                'Offline void requires a valid Branch Manager or Tenant Admin authorizer.',
                $rawVoid,
                $shift,
            );

            return ['status' => 'FAILED'];
        }

        if ($shift instanceof PosShift && $shift->is_cover_shift && $order->cashier_user_id === $authorizer->id && ! $authorizer->isTenantAdmin()) {
            $this->auditService->recordFailedItem(
                $inbox,
                $branch->id,
                $order->client_generated_uuid,
                $order->receipt_number,
                'SOD_SELF_APPROVAL',
                'Manager cannot self-authorize void on their own Cover Shift receipt.',
                $rawVoid,
                $shift,
            );

            return ['status' => 'FAILED'];
        }

        $existingVoidsCount = PosVoid::query()->where('tenant_id', $tenantId)->where('pos_shift_id', $order->pos_shift_id)->count();
        $existingVoidsAmount = (float) PosVoid::query()->where('tenant_id', $tenantId)->where('pos_shift_id', $order->pos_shift_id)->sum('voided_amount');
        if (
            $existingVoidsCount >= PosDeviceAuthService::OFFLINE_VOID_MAX_ITEMS_PER_SHIFT
            || ($existingVoidsAmount + (float) $order->total_amount) > PosDeviceAuthService::OFFLINE_VOID_MAX_AMOUNT_PER_SHIFT
        ) {
            $this->auditService->recordFailedItem(
                $inbox,
                $branch->id,
                $order->client_generated_uuid,
                $order->receipt_number,
                RuleCode::POS_OFFLINE_QUOTA_EXCEEDED->value,
                'Offline void quota exceeded (max 3 items / Rp 200.000 per shift).',
                $rawVoid,
                $shift,
            );

            return ['status' => 'FAILED'];
        }

        $wasRevoked = isset($rawVoid['authorizer_pin_version'])
            && (int) $rawVoid['authorizer_pin_version'] < (int) $authorizer->pin_verifiers_version;

        $totalCogs = 0.0;
        foreach ($order->lines as $line) {
            $this->valuation->recordInbound(
                tenantId: $tenantId,
                branchId: $branch->id,
                productId: $line->product_id,
                inQty: (float) $line->base_qty,
                inUnitCost: (float) $line->cogs_unit_cost,
                movementType: 'POS_VOID',
                referenceType: 'POS_ORDER',
                referenceId: $order->id,
                occurredAt: now(),
            );
            $totalCogs += round((float) $line->base_qty * (float) $line->cogs_unit_cost, 4);
        }

        $je = $this->journalPoster->postVoidReversal($tenantId, $branch->id, $authorizer->id, $order, $totalCogs);

        PosVoid::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branch->id,
            'pos_shift_id' => $order->pos_shift_id,
            'pos_order_id' => $order->id,
            'client_generated_uuid' => $rawVoid['client_generated_uuid'] ?? null,
            'void_number' => $this->numberGenerator->next($tenantId, 'pos_voids', 'void_number', 'VOD'),
            'voided_amount' => $order->total_amount,
            'tax_reversal_amount' => $order->tax_amount,
            'reason' => (string) ($rawVoid['reason'] ?? 'Offline same-shift void'),
            'requested_by_user_id' => (string) ($rawVoid['requested_by_user_id'] ?? $order->cashier_user_id),
            'authorized_by_user_id' => $authorizer->id,
            'used_offline_pin' => true,
            'was_revoked_pin' => $wasRevoked,
            'reversal_journal_entry_id' => $je->id,
            'voided_at' => Carbon::parse((string) ($rawVoid['voided_at'] ?? now())),
            'is_sample_data' => false,
        ]);

        if ($wasRevoked) {
            $this->auditService->upsertAnomalyAudit(
                tenantId: $tenantId,
                branchId: $branch->id,
                posOrderId: $order->id,
                shiftId: $order->pos_shift_id,
                cashierId: $order->cashier_user_id,
                ruleCode: RuleCode::REVOKED_MANAGER_PIN_USED_OFFLINE->value,
                discrepancyAmount: (float) $order->total_amount,
                details: ['void_receipt' => $order->receipt_number],
                revokedAuthorizerId: $authorizer->id,
                pinRevokedAt: $authorizer->pos_pin_rotated_at,
            );

            return ['status' => 'COMMITTED', 'anomaly_code' => RuleCode::REVOKED_MANAGER_PIN_USED_OFFLINE->value];
        }

        return ['status' => 'COMMITTED'];
    }
}
