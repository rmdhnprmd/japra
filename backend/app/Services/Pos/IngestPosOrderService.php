<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Enums\RuleCode;
use App\Enums\SecurityAuditEventType;
use App\Events\Pos\PosBatchCommittedEvent;
use App\Models\Branch;
use App\Models\PaymentTransaction;
use App\Models\PosDevice;
use App\Models\PosOrder;
use App\Models\PosOrderAnomalyAudit;
use App\Models\PosQuarantinedItem;
use App\Models\PosShift;
use App\Models\PosShiftEvent;
use App\Models\PosSyncFailedItem;
use App\Models\PosSyncInbox;
use App\Models\PosVoid;
use App\Models\QuarantinedOfflineBatch;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Idempotent per-receipt ingestion service called by ProcessPosSyncBatchJob (Horizon worker / sync queue).
 * Enforces Redis Redlock (`lock:pos_order_ingest:{tenant}:{uuid}`), Shift Handoff sync,
 * Case B QRIS Fallback conflict resolution, Stale (>30d) quarantine routing,
 * Granular failed-item isolation, Revoked PIN & Manual Clock anomaly detection, and Reverb broadcast.
 */
final class IngestPosOrderService
{
    public function __construct(
        private readonly PosStockAndLedgerHelper $helper,
        private readonly MovingAverageValuationService $valuation,
        private readonly LedgerPostingService $ledger,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function processInboxBatch(PosSyncInbox $inbox): void
    {
        $tenantId = $inbox->tenant_id;
        $branch = Branch::query()->where('tenant_id', $tenantId)->findOrFail($inbox->branch_id);
        $device = PosDevice::query()->where('tenant_id', $tenantId)->findOrFail($inbox->device_id);
        $payload = is_array($inbox->payload) ? $inbox->payload : [];

        $inbox->forceFill(['status' => 'PROCESSING'])->save();

        // 1. Ingest offline shift lifecycle events first (FIFO)
        foreach ((array) ($payload['shifts'] ?? []) as $shiftData) {
            if (is_array($shiftData)) {
                $this->ingestOfflineShift($tenantId, $branch, $device, $shiftData);
            }
        }

        // 2. Process individual receipts with granular failure isolation
        $committedUuids = [];
        $resolvedUuids = [];
        $quarantinedUuids = [];
        $failedCount = 0;
        $staleItems = [];
        $anomalies = [];

        foreach ((array) ($payload['orders'] ?? []) as $rawOrder) {
            if (! is_array($rawOrder)) {
                continue;
            }

            $clientUuid = (string) ($rawOrder['client_generated_uuid'] ?? '');
            $receiptNo = (string) ($rawOrder['receipt_number'] ?? 'OFF-UNKNOWN');
            if ($clientUuid === '' || ! Uuid::isValid($clientUuid)) {
                $failedCount++;
                $this->recordFailedItem($inbox, $branch->id, Uuid::v7()->toRfc4122(), $receiptNo, 'INVALID_CLIENT_UUID', 'Missing or invalid UUIDv7 client_generated_uuid.', $rawOrder);

                continue;
            }

            $lock = Cache::lock("lock:pos_order_ingest:{$tenantId}:{$clientUuid}", 30);
            if (! $lock->get()) {
                continue;
            }

            try {
                $outcome = $this->ingestSingleOrder($inbox, $branch, $device, $rawOrder, $payload);
                match ($outcome['status']) {
                    'COMMITTED' => $committedUuids[] = $clientUuid,
                    'RESOLVED' => $resolvedUuids[] = $clientUuid,
                    'QUARANTINED' => $staleItems[] = ['uuid' => $clientUuid, 'receipt' => $receiptNo, 'raw' => $rawOrder],
                    'FAILED' => $failedCount++,
                    default => null,
                };
                if (! empty($outcome['anomaly_code'])) {
                    $anomalies[] = $outcome['anomaly_code'];
                }
            } finally {
                $lock->release();
            }
        }

        // 3. Process offline Same-Shift Voids if any
        foreach ((array) ($payload['voids'] ?? []) as $rawVoid) {
            if (is_array($rawVoid)) {
                $this->ingestOfflineVoid($tenantId, $branch, $rawVoid);
            }
        }

        // 4. Route stale (>30d) transactions to quarantine batch if present
        if ($staleItems !== []) {
            $qBatch = QuarantinedOfflineBatch::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'branch_id' => $branch->id,
                'device_id' => $device->id,
                'quarantine_batch_id' => Uuid::v7()->toRfc4122(),
                'reason_code' => 'OFFLINE_TRANSACTION_STALE_AUDIT_REQUIRED',
                'status' => 'PENDING_REVIEW',
                'payload' => ['orders' => array_column($staleItems, 'raw')],
                'receipt_count' => count($staleItems),
                'total_amount' => array_sum(array_map(static fn (array $s): float => (float) ($s['raw']['total_amount'] ?? 0), $staleItems)),
            ]);

            foreach ($staleItems as $s) {
                if (! PosQuarantinedItem::query()->where('tenant_id', $tenantId)->where('client_generated_uuid', $s['uuid'])->exists()) {
                    PosQuarantinedItem::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenantId,
                        'branch_id' => $branch->id,
                        'device_id' => $device->id,
                        'quarantined_batch_ref_id' => $qBatch->id,
                        'client_generated_uuid' => $s['uuid'],
                        'receipt_number' => $s['receipt'],
                        'reason_code' => 'OFFLINE_TRANSACTION_STALE_AUDIT_REQUIRED',
                        'status' => 'PENDING_REVIEW',
                        'payload' => $s['raw'],
                    ]);
                }
                $quarantinedUuids[] = $s['uuid'];
            }
        }

        $finalStatus = $failedCount > 0 ? 'FAILED' : 'COMMITTED';
        $inbox->forceFill([
            'status' => $finalStatus,
            'committed_at' => $failedCount === 0 ? now() : null,
            'failed_reason' => $failedCount > 0 ? "{$failedCount} receipt(s) isolated in pos_sync_failed_items." : null,
            'audit_metadata' => array_merge((array) $inbox->audit_metadata, [
                'committed_client_uuids' => array_values(array_unique($committedUuids)),
                'resolved_client_uuids' => array_values(array_unique($resolvedUuids)),
                'quarantined_acknowledged_uuids' => array_values(array_unique($quarantinedUuids)),
                'anomalies_detected' => array_values(array_unique($anomalies)),
            ]),
        ])->save();

        $pendingFailed = (int) PosSyncFailedItem::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branch->id)
            ->whereIn('item_status', ['FAILED_PENDING', 'RESUBMITTED'])
            ->count();

        $device->forceFill([
            'last_synced_at' => now(),
            'pending_queue_count' => $pendingFailed,
            'oldest_unsynced_tx_at' => $pendingFailed > 0 ? $device->oldest_unsynced_tx_at : null,
        ])->save();

        event(new PosBatchCommittedEvent(
            tenantId: $tenantId,
            deviceId: $device->id,
            batchId: $inbox->id,
            batchIdempotencyKey: $inbox->batch_idempotency_key,
            status: $finalStatus,
            committedClientUuids: array_values(array_unique($committedUuids)),
            resolvedClientUuids: array_values(array_unique($resolvedUuids)),
        ));
    }

    /**
     * @param  array<string, mixed>  $rawOrder
     * @param  array<string, mixed>  $batchPayload
     * @return array{status: string, anomaly_code?: string}
     */
    private function ingestSingleOrder(
        PosSyncInbox $inbox,
        Branch $branch,
        PosDevice $device,
        array $rawOrder,
        array $batchPayload,
    ): array {
        $tenantId = $inbox->tenant_id;
        $clientUuid = (string) $rawOrder['client_generated_uuid'];
        $receiptNo = (string) ($rawOrder['receipt_number'] ?? 'OFF-'.substr($clientUuid, 0, 8));

        // 1. Check Layer 3 PostgreSQL deduplication across pos_orders & pos_quarantined_items
        if (PosOrder::query()->where('tenant_id', $tenantId)->where('client_generated_uuid', $clientUuid)->exists()) {
            return ['status' => 'COMMITTED'];
        }
        if (PosQuarantinedItem::query()->where('tenant_id', $tenantId)->where('client_generated_uuid', $clientUuid)->exists()) {
            return ['status' => 'RESOLVED'];
        }

        $txTime = Carbon::parse((string) ($rawOrder['transaction_timestamp'] ?? now()));

        // 2. Stale (> 30 days) offline transaction quarantine (PRD 04)
        if ($txTime->lt(now()->subDays(30))) {
            return ['status' => 'QUARANTINED'];
        }

        // 3. Check Case B QRIS Late Settlement Conflict (webhook already SETTLED while tablet was offline)
        $abortedIntentId = isset($rawOrder['aborted_qris_intent_id']) && Uuid::isValid((string) $rawOrder['aborted_qris_intent_id'])
            ? (string) $rawOrder['aborted_qris_intent_id']
            : null;

        if ($abortedIntentId !== null) {
            $intent = PaymentTransaction::query()
                ->where('tenant_id', $tenantId)
                ->where('reference_type', 'POS_CHECKOUT_INTENT')
                ->where('reference_id', $abortedIntentId)
                ->lockForUpdate()
                ->first();

            if ($intent instanceof PaymentTransaction && $intent->status === 'SETTLED' && $intent->pos_order_id !== null) {
                $actorId = (string) ($rawOrder['cashier_user_id'] ?? $device->active_cashier_user_id ?? $device->paired_by ?? '');
                $cashAmount = round((float) ($rawOrder['total_amount'] ?? 0), 4);

                if ($cashAmount > 0.0001 && $actorId !== '') {
                    $this->ledger->post(
                        tenantId: $tenantId,
                        branchId: $branch->id,
                        actorId: $actorId,
                        sourceType: 'QRIS_LATE_CONFLICT_CASH',
                        sourceId: $intent->pos_order_id,
                        description: "Fallback cash suspense for settled QRIS {$receiptNo}",
                        lines: [
                            ['coa_code' => SystemCoaCatalog::CASH, 'debit' => $cashAmount, 'memo' => "Cash drawer collected on fallback {$receiptNo}"],
                            ['coa_code' => SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY, 'credit' => $cashAmount, 'memo' => 'Customer overpayment suspense (QRIS + Cash)'],
                        ],
                        postingDate: $txTime,
                        idempotencyKey: $clientUuid,
                    );
                }

                $this->upsertAnomalyAudit(
                    tenantId: $tenantId,
                    branchId: $branch->id,
                    posOrderId: $intent->pos_order_id,
                    shiftId: $rawOrder['pos_shift_id'] ?? null,
                    cashierId: $actorId !== '' ? $actorId : null,
                    ruleCode: SecurityAuditEventType::QRIS_LATE_SETTLEMENT_CONFLICT->value,
                    discrepancyAmount: $cashAmount,
                    details: [
                        'case' => 'CASE_B_WEBHOOK_FIRST',
                        'aborted_qris_intent_id' => $abortedIntentId,
                        'fallback_cash_client_uuid' => $clientUuid,
                        'fallback_receipt_number' => $receiptNo,
                    ],
                );

                $intent->forceFill(['conflict_detected' => true])->save();

                return ['status' => 'RESOLVED', 'anomaly_code' => SecurityAuditEventType::QRIS_LATE_SETTLEMENT_CONFLICT->value];
            }
        }

        // 4. Resolve or create Shift
        $shift = $this->resolveShiftForOrder($tenantId, $branch, $device, $rawOrder);
        $actorId = (string) ($rawOrder['cashier_user_id'] ?? $shift->cashier_user_id);

        // 5. Resolve product lines (isolate failures per receipt!)
        $rawLines = (array) ($rawOrder['lines'] ?? []);
        if ($rawLines === []) {
            $this->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'EMPTY_ORDER_LINES', 'POS receipt has zero line items.', $rawOrder, $shift);

            return ['status' => 'FAILED'];
        }

        $resolvedLines = [];
        $priceVarianceTotal = 0.0;

        foreach ($rawLines as $rawLine) {
            if (! is_array($rawLine)) {
                $this->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'INVALID_LINE_PAYLOAD', 'Corrupt line item payload.', $rawOrder, $shift);

                return ['status' => 'FAILED'];
            }

            $res = $this->helper->resolveProductAndUom($tenantId, $rawLine);
            if (! $res['ok']) {
                $this->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, $res['error_code'], $res['reason'], $rawOrder, $shift);

                return ['status' => 'FAILED'];
            }

            $product = $res['product'];
            $qty = (float) ($rawLine['qty'] ?? 0);
            $unitPrice = (float) ($rawLine['unit_price_snapshot'] ?? $product->default_sell_price);
            $taxRate = (float) ($rawLine['tax_rate_snapshot'] ?? $product->tax_rate);
            $discountAmt = (float) ($rawLine['discount_amount'] ?? 0);
            $lineTotal = (float) ($rawLine['line_total'] ?? max(0.0, round($qty * $unitPrice - $discountAmt, 4)));

            if ($qty <= 0.0) {
                $this->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'INVALID_QTY', 'Line item quantity must be positive.', $rawOrder, $shift);

                return ['status' => 'FAILED'];
            }

            $expectedPrice = (float) $product->default_sell_price;
            $uomRow = $product->uoms->first(static fn ($u): bool => strcasecmp($u->uom_name, $res['uom_name']) === 0);
            if ($uomRow !== null && $uomRow->sell_price_override !== null) {
                $expectedPrice = (float) $uomRow->sell_price_override;
            } elseif ($res['conversion'] > 1.0) {
                $expectedPrice = round($expectedPrice * $res['conversion'], 4);
            }

            $priceDiff = abs($unitPrice - $expectedPrice) * $qty;
            if ($priceDiff >= 1.0) {
                $priceVarianceTotal += $priceDiff;
            }

            $resolvedLines[] = [
                'product' => $product,
                'uom_name' => $res['uom_name'],
                'conversion' => $res['conversion'],
                'qty' => $qty,
                'unit_price_snapshot' => $unitPrice,
                'tax_rate_snapshot' => $taxRate,
                'discount_amount' => $discountAmt,
                'line_total' => $lineTotal,
            ];
        }

        // 6. Commit immutable order, stock deduction, & GL journal
        $commit = $this->helper->commitImmutableOrder(
            tenantId: $tenantId,
            branch: $branch,
            shiftId: $shift->id,
            deviceId: $device->id,
            actorId: $actorId,
            resolvedLines: $resolvedLines,
            orderMeta: [
                'client_generated_uuid' => $clientUuid,
                'aborted_qris_intent_id' => $abortedIntentId,
                'receipt_number' => $receiptNo,
                'payment_method' => (string) ($rawOrder['payment_method'] ?? 'CASH'),
                'subtotal_amount' => (float) ($rawOrder['subtotal_amount'] ?? 0),
                'discount_amount' => (float) ($rawOrder['discount_amount'] ?? 0),
                'tax_amount' => (float) ($rawOrder['tax_amount'] ?? 0),
                'service_charge_amount' => (float) ($rawOrder['service_charge_amount'] ?? 0),
                'total_amount' => (float) ($rawOrder['total_amount'] ?? 0),
                'transaction_timestamp' => $txTime,
                'cashier_user_id' => $actorId,
                'customer_id' => $rawOrder['customer_id'] ?? null,
                'snapshot' => array_merge((array) ($rawOrder['snapshot'] ?? []), [
                    'manual_clock_calibrated' => (bool) ($rawOrder['manual_clock_calibrated'] ?? ($batchPayload['manual_clock_calibrated'] ?? false)),
                    'authorizer_user_id' => $rawOrder['authorizer_user_id'] ?? null,
                    'authorizer_pin_version' => $rawOrder['authorizer_pin_version'] ?? null,
                ]),
            ],
        );

        /** @var PosOrder $order */
        $order = $commit['order'];
        $anomalyDetected = null;

        // 7. Anomaly Checks: Price/Discount Variance, Revoked BM PIN, & Manual Clock Calibration
        $discountAmt = (float) ($rawOrder['discount_amount'] ?? 0);
        $unusualDiscount = ! empty($rawOrder['flag_unusual_discount']);
        if ($priceVarianceTotal >= 1.0 || ($discountAmt > 0.0 && $unusualDiscount)) {
            $this->upsertAnomalyAudit(
                tenantId: $tenantId,
                branchId: $branch->id,
                posOrderId: $order->id,
                shiftId: $shift->id,
                cashierId: $actorId,
                ruleCode: RuleCode::ANOMALY_FLAG_NEEDS_AUDIT->value,
                discrepancyAmount: round($priceVarianceTotal + ($unusualDiscount ? $discountAmt : 0.0), 4),
                details: [
                    'price_variance' => $priceVarianceTotal,
                    'discount_amount' => $discountAmt,
                    'receipt_number' => $order->receipt_number,
                ],
            );
            $anomalyDetected = RuleCode::ANOMALY_FLAG_NEEDS_AUDIT->value;
        }

        if (! empty($rawOrder['authorizer_user_id']) && isset($rawOrder['authorizer_pin_version'])) {
            $authorizer = User::query()->where('tenant_id', $tenantId)->find((string) $rawOrder['authorizer_user_id']);
            if ($authorizer instanceof User && (int) $rawOrder['authorizer_pin_version'] < (int) $authorizer->pin_verifiers_version) {
                $this->upsertAnomalyAudit(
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
            $this->upsertAnomalyAudit(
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

        return [
            'status' => 'COMMITTED',
            ...($anomalyDetected !== null ? ['anomaly_code' => $anomalyDetected] : []),
        ];
    }

    /**
     * @param  array<string, mixed>  $shiftData
     */
    private function ingestOfflineShift(string $tenantId, Branch $branch, PosDevice $device, array $shiftData): void
    {
        $clientUuid = (string) ($shiftData['client_generated_uuid'] ?? '');
        if ($clientUuid === '' || ! Uuid::isValid($clientUuid)) {
            return;
        }

        $cashierId = (string) ($shiftData['cashier_user_id'] ?? $device->active_cashier_user_id ?? $device->paired_by ?? '');
        if ($cashierId === '') {
            return;
        }

        $shift = PosShift::query()
            ->where('tenant_id', $tenantId)
            ->where('client_generated_uuid', $clientUuid)
            ->first();

        if (! $shift instanceof PosShift) {
            $isCover = (bool) ($shiftData['is_cover_shift'] ?? false);
            $openedAt = Carbon::parse((string) ($shiftData['opened_at'] ?? now()));
            $shift = PosShift::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'branch_id' => $branch->id,
                'device_id' => $device->id,
                'cashier_user_id' => $cashierId,
                'client_generated_uuid' => $clientUuid,
                'shift_number' => (string) ($shiftData['shift_number'] ?? $this->numberGenerator->next($tenantId, 'pos_shifts', 'shift_number', 'SH')),
                'is_cover_shift' => $isCover,
                'cover_shift_reason' => $shiftData['cover_shift_reason'] ?? null,
                'cover_shift_expires_at' => $isCover ? $openedAt->copy()->addHours(12) : null,
                'opening_cash_float' => number_format((float) ($shiftData['opening_cash_float'] ?? 0), 4, '.', ''),
                'status' => 'OPEN',
                'opened_at' => $openedAt,
                'offline_closed' => false,
                'is_sample_data' => false,
            ]);

            PosShiftEvent::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'branch_id' => $branch->id,
                'pos_shift_id' => $shift->id,
                'client_generated_uuid' => $clientUuid,
                'event_type' => 'OPENED',
                'amount' => number_format((float) ($shiftData['opening_cash_float'] ?? 0), 4, '.', ''),
                'actor_id' => $cashierId,
                'notes' => 'Offline shift opened and synced.',
                'is_sample_data' => false,
            ]);
        }

        foreach ((array) ($shiftData['events'] ?? []) as $ev) {
            if (! is_array($ev)) {
                continue;
            }
            $evUuid = isset($ev['client_generated_uuid']) && Uuid::isValid((string) $ev['client_generated_uuid'])
                ? (string) $ev['client_generated_uuid']
                : null;
            if ($evUuid !== null && PosShiftEvent::query()->where('tenant_id', $tenantId)->where('client_generated_uuid', $evUuid)->exists()) {
                continue;
            }
            $evType = strtoupper((string) ($ev['event_type'] ?? 'CASH_IN'));
            if (! in_array($evType, ['CASH_IN', 'CASH_OUT', 'SHIFT_CLOSED_OFFLINE'], true)) {
                continue;
            }

            PosShiftEvent::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'branch_id' => $branch->id,
                'pos_shift_id' => $shift->id,
                'client_generated_uuid' => $evUuid,
                'event_type' => $evType,
                'amount' => number_format((float) ($ev['amount'] ?? 0), 4, '.', ''),
                'actor_id' => (string) ($ev['actor_id'] ?? $cashierId),
                'notes' => $ev['notes'] ?? null,
                'is_sample_data' => false,
            ]);
        }

        if (in_array(strtoupper((string) ($shiftData['status'] ?? '')), ['CLOSED', 'SHIFT_CLOSED_OFFLINE'], true) && $shift->status === 'OPEN') {
            $expected = round((float) ($shiftData['expected_closing_cash'] ?? $shift->opening_cash_float), 4);
            $actual = round((float) ($shiftData['actual_closing_cash'] ?? $expected), 4);
            $variance = round($actual - $expected, 4);

            $shift->forceFill([
                'status' => 'CLOSED',
                'expected_closing_cash' => number_format($expected, 4, '.', ''),
                'actual_closing_cash' => number_format($actual, 4, '.', ''),
                'closing_cash_variance' => number_format($variance, 4, '.', ''),
                'closed_at' => Carbon::parse((string) ($shiftData['closed_at'] ?? now())),
                'closed_by' => $cashierId,
                'offline_closed' => true,
            ])->save();

            $device->forceFill(['last_shift_status' => 'CLOSED'])->save();
        }
    }

    /**
     * @param  array<string, mixed>  $rawOrder
     */
    private function resolveShiftForOrder(string $tenantId, Branch $branch, PosDevice $device, array $rawOrder): PosShift
    {
        if (! empty($rawOrder['pos_shift_id']) && Uuid::isValid((string) $rawOrder['pos_shift_id'])) {
            $byId = PosShift::query()->where('tenant_id', $tenantId)->find((string) $rawOrder['pos_shift_id']);
            if ($byId instanceof PosShift) {
                return $byId;
            }
        }

        $shiftClientUuid = $rawOrder['shift_client_generated_uuid'] ?? $rawOrder['pos_shift_client_uuid'] ?? null;
        if (! empty($shiftClientUuid) && Uuid::isValid((string) $shiftClientUuid)) {
            $byClient = PosShift::query()
                ->where('tenant_id', $tenantId)
                ->where('client_generated_uuid', (string) $shiftClientUuid)
                ->first();
            if ($byClient instanceof PosShift) {
                return $byClient;
            }
        }

        $open = PosShift::query()
            ->where('tenant_id', $tenantId)
            ->where('device_id', $device->id)
            ->where('status', 'OPEN')
            ->latest('opened_at')
            ->first();

        if ($open instanceof PosShift) {
            return $open;
        }

        $cashierId = (string) ($rawOrder['cashier_user_id'] ?? $device->active_cashier_user_id ?? $device->paired_by ?? '');

        return PosShift::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branch->id,
            'device_id' => $device->id,
            'cashier_user_id' => $cashierId,
            'client_generated_uuid' => (string) ($rawOrder['shift_client_generated_uuid'] ?? Uuid::v7()->toRfc4122()),
            'shift_number' => $this->numberGenerator->next($tenantId, 'pos_shifts', 'shift_number', 'SH'),
            'opening_cash_float' => '0.0000',
            'status' => 'OPEN',
            'opened_at' => Carbon::parse((string) ($rawOrder['transaction_timestamp'] ?? now())),
            'is_sample_data' => false,
        ]);
    }

    /**
     * @param  array<string, mixed>  $rawVoid
     */
    private function ingestOfflineVoid(string $tenantId, Branch $branch, array $rawVoid): void
    {
        $orderUuid = (string) ($rawVoid['order_client_generated_uuid'] ?? $rawVoid['order_client_uuid'] ?? '');
        $order = $orderUuid !== '' && Uuid::isValid($orderUuid)
            ? PosOrder::query()->where('tenant_id', $tenantId)->where('client_generated_uuid', $orderUuid)->with('lines')->first()
            : null;

        if (! $order instanceof PosOrder) {
            return;
        }

        if (PosVoid::query()->where('tenant_id', $tenantId)->where('pos_order_id', $order->id)->exists()) {
            return;
        }

        $authorizerId = (string) ($rawVoid['authorized_by_user_id'] ?? $rawVoid['authorizer_user_id'] ?? $order->cashier_user_id);
        $authorizer = User::query()->where('tenant_id', $tenantId)->find($authorizerId);
        $wasRevoked = $authorizer instanceof User
            && isset($rawVoid['authorizer_pin_version'])
            && (int) $rawVoid['authorizer_pin_version'] < (int) $authorizer->pin_verifiers_version;

        $totalCogs = 0.0;
        foreach ($order->lines as $line) {
            $in = $this->valuation->recordInbound(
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

        $revAmount = round((float) $order->total_amount - (float) $order->tax_amount, 4);
        $taxAmount = round((float) $order->tax_amount, 4);

        $lines = [
            ['coa_code' => SystemCoaCatalog::SALES_RETURNS, 'debit' => $revAmount, 'memo' => "Offline POS void {$order->receipt_number}"],
        ];
        if ($taxAmount > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'debit' => $taxAmount, 'memo' => "Void tax reversal {$order->receipt_number}"];
        }
        $lines[] = ['coa_code' => SystemCoaCatalog::CASH, 'credit' => (float) $order->total_amount, 'memo' => "Cash returned on void {$order->receipt_number}"];
        if ($totalCogs > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => round($totalCogs, 4), 'memo' => 'Restocked voided POS items'];
            $lines[] = ['coa_code' => SystemCoaCatalog::COGS, 'credit' => round($totalCogs, 4), 'memo' => 'COGS reversal on POS void'];
        }

        $je = $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branch->id,
            actorId: $authorizerId,
            sourceType: 'POS_VOID',
            sourceId: $order->id,
            description: "POS Void {$order->receipt_number}",
            lines: $lines,
        );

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
            'authorized_by_user_id' => $authorizerId,
            'used_offline_pin' => true,
            'was_revoked_pin' => $wasRevoked,
            'reversal_journal_entry_id' => $je->id,
            'voided_at' => Carbon::parse((string) ($rawVoid['voided_at'] ?? now())),
            'is_sample_data' => false,
        ]);

        if ($wasRevoked && $authorizer instanceof User) {
            $this->upsertAnomalyAudit(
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
        }
    }

    /**
     * @param  array<string, mixed>  $rawOrder
     */
    private function recordFailedItem(
        PosSyncInbox $inbox,
        string $branchId,
        string $clientUuid,
        string $receiptNumber,
        string $errorCode,
        string $reason,
        array $rawOrder,
        ?PosShift $shift = null,
    ): void {
        if (PosSyncFailedItem::query()->where('tenant_id', $inbox->tenant_id)->where('pos_sync_inbox_id', $inbox->id)->where('client_generated_uuid', $clientUuid)->exists()) {
            return;
        }

        PosSyncFailedItem::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $inbox->tenant_id,
            'branch_id' => $branchId,
            'pos_sync_inbox_id' => $inbox->id,
            'client_generated_uuid' => $clientUuid,
            'receipt_number' => $receiptNumber,
            'error_code' => $errorCode,
            'failure_reason' => $reason,
            'item_status' => 'FAILED_PENDING',
            'payload' => array_merge($rawOrder, [
                'is_cover_shift' => $shift?->is_cover_shift ?? (bool) ($rawOrder['is_cover_shift'] ?? false),
            ]),
        ]);
    }

    /**
     * @param  array<string, mixed>  $details
     */
    private function upsertAnomalyAudit(
        string $tenantId,
        string $branchId,
        string $posOrderId,
        ?string $shiftId,
        ?string $cashierId,
        string $ruleCode,
        float $discrepancyAmount,
        array $details,
        ?string $revokedAuthorizerId = null,
        mixed $pinRevokedAt = null,
    ): void {
        $exists = PosOrderAnomalyAudit::query()
            ->where('tenant_id', $tenantId)
            ->where('pos_order_id', $posOrderId)
            ->where('rule_code', $ruleCode)
            ->exists();

        if ($exists) {
            return;
        }

        PosOrderAnomalyAudit::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'pos_order_id' => $posOrderId,
            'pos_shift_id' => $shiftId,
            'cashier_user_id' => $cashierId,
            'rule_code' => $ruleCode,
            'status' => 'PENDING_AUDIT',
            'revoked_authorizer_id' => $revokedAuthorizerId,
            'pin_revoked_at' => $pinRevokedAt,
            'discrepancy_amount' => number_format($discrepancyAmount, 4, '.', ''),
            'details' => $details,
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $cashierId,
            eventType: $ruleCode,
            ruleCode: in_array($ruleCode, array_column(RuleCode::cases(), 'value'), true) ? $ruleCode : null,
            targetType: 'pos_order',
            targetId: $posOrderId,
            auditMetadata: $details,
        );
    }
}
