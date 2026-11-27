<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Actions\Pos\ManagePosShiftAction;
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
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;
use Throwable;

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
        private readonly NotificationDispatcher $notifications,
        private readonly ManagePosShiftAction $shiftManager,
    ) {}

    public function processInboxBatch(PosSyncInbox $inbox): void
    {
        $tenantId = $inbox->tenant_id;
        $tenant = Tenant::query()->findOrFail($tenantId);
        $branch = Branch::query()->where('tenant_id', $tenantId)->findOrFail($inbox->branch_id);
        $device = PosDevice::query()->where('tenant_id', $tenantId)->findOrFail($inbox->device_id);
        $payload = is_array($inbox->payload) ? $inbox->payload : [];

        $inbox->forceFill(['status' => 'PROCESSING'])->save();

        // 1. Prepare offline shifts & record cash drawer movements first (FIFO), deferring shift closure until orders/voids are ingested
        foreach ((array) ($payload['shifts'] ?? []) as $shiftData) {
            if (is_array($shiftData)) {
                $this->prepareOfflineShift($tenantId, $branch, $device, $shiftData);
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
                // Isolate each receipt in a PostgreSQL SAVEPOINT so a single malformed receipt never aborts the outer transaction (SQLSTATE[25P02]).
                $outcome = DB::connection('pgsql_write')->transaction(
                    fn (): array => $this->ingestSingleOrder($inbox, $branch, $device, $rawOrder, $payload),
                );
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
            } catch (Throwable $exception) {
                $failedCount++;
                $this->recordFailedItem(
                    $inbox,
                    $branch->id,
                    $clientUuid,
                    $receiptNo,
                    'ORDER_INGEST_EXCEPTION',
                    mb_substr($exception->getMessage(), 0, 500),
                    $rawOrder,
                );
            } finally {
                try {
                    $lock->release();
                } catch (Throwable) {
                    // Never mask original ingestion result if cache lock release fails.
                }
            }
        }

        // 3. Process offline Same-Shift Voids with granular failure isolation
        foreach ((array) ($payload['voids'] ?? []) as $rawVoid) {
            if (! is_array($rawVoid)) {
                continue;
            }
            $voidOrderUuid = (string) ($rawVoid['order_client_generated_uuid'] ?? $rawVoid['order_client_uuid'] ?? '');
            $failureTargetUuid = Uuid::isValid($voidOrderUuid) ? $voidOrderUuid : Uuid::v7()->toRfc4122();
            try {
                $voidOutcome = DB::connection('pgsql_write')->transaction(
                    fn (): array => $this->ingestOfflineVoid($inbox, $branch, $rawVoid),
                );
                if ($voidOutcome['status'] === 'FAILED') {
                    $failedCount++;
                } elseif (! empty($voidOutcome['anomaly_code'])) {
                    $anomalies[] = $voidOutcome['anomaly_code'];
                }
            } catch (Throwable $exception) {
                $failedCount++;
                $this->recordFailedItem(
                    $inbox,
                    $branch->id,
                    $failureTargetUuid,
                    (string) ($rawVoid['receipt_number'] ?? 'VOID-OFFLINE'),
                    'VOID_INGEST_EXCEPTION',
                    mb_substr($exception->getMessage(), 0, 500),
                    $rawVoid,
                );
            }
        }

        // 4. Finalize offline-closed shifts AFTER orders & voids so server expected_closing_cash includes all cash sales/voids
        foreach ((array) ($payload['shifts'] ?? []) as $shiftData) {
            if (is_array($shiftData)) {
                $this->finalizeOfflineShiftClose($tenant, $branch, $device, $shiftData);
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

        if ($staleItems !== []) {
            $this->notifications->notifyRoles($tenantId, ['BRANCH_MANAGER'], [
                'category' => 'POS_SYNC',
                'severity' => 'WARNING',
                'title' => "Transaksi Offline Basi Terkarantina ({$device->device_name})",
                'body' => count($staleItems)." transaksi offline (>30 hari) dari {$device->device_name} masuk karantina audit.",
                'action_url' => '/pos',
                'target_type' => 'pos_sync_inbox',
                'target_id' => $inbox->id,
                'metadata' => [
                    'device_id' => $device->id,
                    'stale_count' => count($staleItems),
                ],
            ], branchId: $branch->id, includeTenantAdmins: true);
        } elseif ($failedCount > 0 || $anomalies !== []) {
            $this->notifications->notifyRoles($tenantId, ['BRANCH_MANAGER'], [
                'category' => 'POS_SYNC',
                'severity' => 'WARNING',
                'title' => "Sinkronisasi POS Perlu Perhatian ({$device->device_name})",
                'body' => $failedCount > 0
                    ? "{$failedCount} struk dari {$device->device_name} gagal diproses dan menunggu resolusi."
                    : "Terdeteksi anomali transaksi offline pada sinkronisasi {$device->device_name}.",
                'action_url' => '/pos',
                'target_type' => 'pos_sync_inbox',
                'target_id' => $inbox->id,
                'metadata' => [
                    'device_id' => $device->id,
                    'failed_count' => $failedCount,
                    'anomalies_detected' => array_values(array_unique($anomalies)),
                ],
            ], branchId: $branch->id, includeTenantAdmins: true);
        }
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
        $calcLines = [];
        $priceVarianceTotal = 0.0;
        $lineDiscountSum = 0.0;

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
            $expectedPrice = $this->helper->resolveCatalogUnitPrice($branch, $product, $res['uom_name'], $res['conversion']);
            $unitPrice = isset($rawLine['unit_price_snapshot']) ? (float) $rawLine['unit_price_snapshot'] : $expectedPrice;
            $taxRate = $this->helper->resolveEffectiveTaxRate($branch, $product);
            $discountAmt = (float) ($rawLine['discount_amount'] ?? 0);

            if ($qty <= 0.0) {
                $this->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'INVALID_QTY', 'Line item quantity must be positive.', $rawOrder, $shift);

                return ['status' => 'FAILED'];
            }
            if ($unitPrice < 0.0 || $discountAmt < 0.0) {
                $this->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'INVALID_LINE_AMOUNTS', 'Line unit price and discount cannot be negative.', $rawOrder, $shift);

                return ['status' => 'FAILED'];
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

            $calcLines[] = [
                'qty' => $qty,
                'unit_price' => $unitPrice,
                'tax_rate' => $taxRate,
                'discount_amount' => $cappedLineDisc,
            ];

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

        $rawDiscountOrder = (float) ($rawOrder['discount_amount'] ?? 0);
        if ($rawDiscountOrder < 0.0) {
            $this->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'INVALID_DISCOUNT_AMOUNT', 'Order discount cannot be negative.', $rawOrder, $shift);

            return ['status' => 'FAILED'];
        }

        $cartDiscountInput = max(0.0, round($rawDiscountOrder - $lineDiscountSum));
        $computedTotals = $this->helper->computeOrderTotals($branch, $calcLines, $cartDiscountInput);

        $rawOrderType = strtoupper(trim((string) ($rawOrder['order_type'] ?? ($rawOrder['snapshot']['order_type'] ?? 'DIRECT'))));
        $orderType = in_array($rawOrderType, ['DIRECT', 'DINE_IN', 'TAKEAWAY', 'DELIVERY'], true)
            ? $rawOrderType
            : 'DIRECT';
        $rawOrderLabel = $rawOrder['order_label'] ?? ($rawOrder['snapshot']['order_label'] ?? null);
        $trimmedOrderLabel = is_scalar($rawOrderLabel) ? trim((string) $rawOrderLabel) : '';
        $orderLabel = $trimmedOrderLabel !== '' ? mb_substr($trimmedOrderLabel, 0, 60) : null;

        // 6. Commit immutable order using server-computed arithmetic totals (prevents client total/tax manipulation)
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
                'subtotal_amount' => $computedTotals['subtotal_amount'],
                'discount_amount' => $computedTotals['discount_amount'],
                'tax_amount' => $computedTotals['tax_amount'],
                'service_charge_amount' => $computedTotals['service_charge_amount'],
                'total_amount' => $computedTotals['total_amount'],
                'transaction_timestamp' => $txTime,
                'cashier_user_id' => $actorId,
                'customer_id' => $rawOrder['customer_id'] ?? null,
                'snapshot' => array_merge((array) ($rawOrder['snapshot'] ?? []), [
                    'order_type' => $orderType,
                    'order_label' => $orderLabel,
                    'manual_clock_calibrated' => (bool) ($rawOrder['manual_clock_calibrated'] ?? ($batchPayload['manual_clock_calibrated'] ?? false)),
                    'authorizer_user_id' => $rawOrder['authorizer_user_id'] ?? null,
                    'authorizer_pin_version' => $rawOrder['authorizer_pin_version'] ?? null,
                ]),
            ],
        );

        /** @var PosOrder $order */
        $order = $commit['order'];
        $anomalyDetected = null;

        // 7. Anomaly Checks: Catalog Price Variance, Excessive Offline Discount (>10% or >Rp 300k/shift), Client Total Tamper, Revoked BM PIN, Clock Calibration
        $discountAmt = $computedTotals['discount_amount'];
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
            $this->upsertAnomalyAudit(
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
    private function prepareOfflineShift(string $tenantId, Branch $branch, PosDevice $device, array $shiftData): void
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
            ->where(static function ($q) use ($clientUuid): void {
                $q->where('client_generated_uuid', $clientUuid)
                    ->orWhere('id', $clientUuid);
            })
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
                'opening_cash_float' => number_format(max(0.0, (float) ($shiftData['opening_cash_float'] ?? 0)), 4, '.', ''),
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
                'amount' => number_format(max(0.0, (float) ($shiftData['opening_cash_float'] ?? 0)), 4, '.', ''),
                'actor_id' => $cashierId,
                'notes' => 'Offline shift opened and synced.',
                'is_sample_data' => false,
            ]);
        }

        $rawEvents = (array) ($shiftData['events'] ?? $shiftData['cash_movements'] ?? []);
        foreach ($rawEvents as $ev) {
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
            $evAmount = max(0.0, (float) ($ev['amount'] ?? 0));

            PosShiftEvent::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'branch_id' => $branch->id,
                'pos_shift_id' => $shift->id,
                'client_generated_uuid' => $evUuid,
                'event_type' => $evType,
                'amount' => number_format($evAmount, 4, '.', ''),
                'actor_id' => (string) ($ev['actor_id'] ?? $cashierId),
                'notes' => $ev['notes'] ?? null,
                'is_sample_data' => false,
            ]);
        }
    }

    /**
     * @param  array<string, mixed>  $shiftData
     */
    private function finalizeOfflineShiftClose(Tenant $tenant, Branch $branch, PosDevice $device, array $shiftData): void
    {
        if (! in_array(strtoupper((string) ($shiftData['status'] ?? '')), ['CLOSED', 'SHIFT_CLOSED_OFFLINE'], true)) {
            return;
        }

        $clientUuid = (string) ($shiftData['client_generated_uuid'] ?? '');
        if ($clientUuid === '' || ! Uuid::isValid($clientUuid)) {
            return;
        }

        $shift = PosShift::query()
            ->where('tenant_id', $tenant->id)
            ->where(static function ($q) use ($clientUuid): void {
                $q->where('client_generated_uuid', $clientUuid)
                    ->orWhere('id', $clientUuid);
            })
            ->first();

        if (! $shift instanceof PosShift || $shift->status !== 'OPEN') {
            return;
        }

        $closerId = (string) ($shiftData['cashier_user_id'] ?? $shift->cashier_user_id);
        $actor = User::query()->where('tenant_id', $tenant->id)->with('roles')->find($closerId)
            ?? User::query()->where('tenant_id', $tenant->id)->with('roles')->findOrFail($shift->cashier_user_id);

        $this->shiftManager->finalizeOfflineClose($tenant, $branch, $device, $shift, $actor, $shiftData);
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
    /**
     * @param  array<string, mixed>  $rawVoid
     * @return array{status: 'COMMITTED'|'FAILED', anomaly_code?: string}
     */
    private function ingestOfflineVoid(PosSyncInbox $inbox, Branch $branch, array $rawVoid): array
    {
        $tenantId = $inbox->tenant_id;
        $orderUuid = (string) ($rawVoid['order_client_generated_uuid'] ?? $rawVoid['order_client_uuid'] ?? '');
        $failureTargetUuid = Uuid::isValid($orderUuid) ? $orderUuid : Uuid::v7()->toRfc4122();
        $order = $orderUuid !== '' && Uuid::isValid($orderUuid)
            ? PosOrder::query()->where('tenant_id', $tenantId)->where('client_generated_uuid', $orderUuid)->with('lines')->first()
            : null;

        if (! $order instanceof PosOrder) {
            $this->recordFailedItem(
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
            $this->recordFailedItem(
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
            $this->recordFailedItem(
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
            $this->recordFailedItem(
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
            $this->recordFailedItem(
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

        $revAmount = round(max(0.0, (float) $order->total_amount - (float) $order->tax_amount), 4);
        $taxAmount = round((float) $order->tax_amount, 4);
        $creditCoa = $order->payment_method === 'CASH' ? SystemCoaCatalog::CASH : SystemCoaCatalog::XENDIT_CLEARING;

        $lines = [
            ['coa_code' => SystemCoaCatalog::SALES_RETURNS, 'debit' => $revAmount, 'memo' => "Offline POS void {$order->receipt_number}"],
        ];
        if ($taxAmount > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'debit' => $taxAmount, 'memo' => "Void tax reversal {$order->receipt_number}"];
        }
        $lines[] = ['coa_code' => $creditCoa, 'credit' => (float) $order->total_amount, 'memo' => "Refund voided {$order->payment_method} {$order->receipt_number}"];
        if ($totalCogs > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => round($totalCogs, 4), 'memo' => 'Restocked voided POS items'];
            $lines[] = ['coa_code' => SystemCoaCatalog::COGS, 'credit' => round($totalCogs, 4), 'memo' => 'COGS reversal on POS void'];
        }

        $je = $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branch->id,
            actorId: $authorizer->id,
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
            'authorized_by_user_id' => $authorizer->id,
            'used_offline_pin' => true,
            'was_revoked_pin' => $wasRevoked,
            'reversal_journal_entry_id' => $je->id,
            'voided_at' => Carbon::parse((string) ($rawVoid['voided_at'] ?? now())),
            'is_sample_data' => false,
        ]);

        if ($wasRevoked) {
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

            return ['status' => 'COMMITTED', 'anomaly_code' => RuleCode::REVOKED_MANAGER_PIN_USED_OFFLINE->value];
        }

        return ['status' => 'COMMITTED'];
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
