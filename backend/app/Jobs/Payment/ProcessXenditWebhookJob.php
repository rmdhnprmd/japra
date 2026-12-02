<?php

declare(strict_types=1);

namespace App\Jobs\Payment;

use App\Enums\SecurityAuditEventType;
use App\Events\Pos\PosPaymentReceivedEvent;
use App\Models\Branch;
use App\Models\PaymentTransaction;
use App\Models\PaymentWebhookEvent;
use App\Models\PosOrder;
use App\Models\PosOrderAnomalyAudit;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Auth\TenantSessionService;
use App\Services\Payment\XenditPayoutWebhookReconciler;
use App\Services\Pos\PosStockAndLedgerHelper;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Asynchronous Xendit Webhook processor implementing:
 * - Pre-RLS tenant resolution via `resolve_xendit_webhook_tenant()`
 * - Single immutable `pos_orders` insert from `checkout_snapshot`
 * - Case A `QRIS_LATE_SETTLEMENT_CONFLICT` deterministic suspense journal if fallback cash order synced first
 */
final class ProcessXenditWebhookJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function __construct(
        public readonly string $webhookEventId,
    ) {
        $this->afterCommit();
        $this->onQueue('webhooks');
    }

    public function handle(
        TenantSessionService $tenantSession,
        PosStockAndLedgerHelper $helper,
        LedgerPostingService $ledger,
        DocumentNumberGenerator $numberGenerator,
        SecurityAuditLogger $auditLogger,
        XenditPayoutWebhookReconciler $payoutReconciler,
    ): void {
        $event = PaymentWebhookEvent::on('pgsql_write')->find($this->webhookEventId);
        if (! $event instanceof PaymentWebhookEvent || $event->status === 'PROCESSED') {
            return;
        }

        $payload = is_array($event->payload) ? $event->payload : [];
        $data = is_array($payload['data'] ?? null) ? $payload['data'] : $payload;

        $businessId = $payload['business_id'] ?? $data['business_id'] ?? null;
        $externalId = $data['external_id'] ?? $data['reference_id'] ?? $payload['external_id'] ?? null;
        $providerTxId = $data['id'] ?? $payload['id'] ?? null;

        $resolved = DB::connection('pgsql_write')->selectOne(
            'SELECT resolve_xendit_webhook_tenant(?, ?, ?) AS tenant_id',
            [
                $businessId !== null ? (string) $businessId : null,
                $externalId !== null ? (string) $externalId : null,
                $providerTxId !== null ? (string) $providerTxId : null,
            ],
        );

        $tenantId = $resolved?->tenant_id ? (string) $resolved->tenant_id : null;
        if ($tenantId === null) {
            $event->forceFill([
                'status' => 'UNMATCHED_TENANT',
                'failure_reason' => 'Could not resolve tenant via resolve_xendit_webhook_tenant().',
                'processed_at' => now(),
            ])->save();

            return;
        }

        $event->forceFill(['resolved_tenant_id' => $tenantId])->save();

        $tenantSession->runAsTenant($tenantId, function () use (
            $tenantId,
            $event,
            $data,
            $externalId,
            $providerTxId,
            $helper,
            $ledger,
            $numberGenerator,
            $auditLogger,
            $payoutReconciler,
        ): void {
            $tx = PaymentTransaction::query()
                ->where('tenant_id', $tenantId)
                ->where(static function ($q) use ($externalId, $providerTxId): void {
                    if ($externalId !== null) {
                        $q->orWhere('xendit_external_id', (string) $externalId);
                    }
                    if ($providerTxId !== null) {
                        $q->orWhere('xendit_id', (string) $providerTxId);
                    }
                })
                ->lockForUpdate()
                ->first();

            if (! $tx instanceof PaymentTransaction) {
                $reconciledPayout = $payoutReconciler->tryReconcile(
                    tenantId: $tenantId,
                    externalId: $externalId !== null ? (string) $externalId : null,
                    providerTxId: $providerTxId !== null ? (string) $providerTxId : null,
                    data: $data,
                );

                $event->forceFill([
                    'status' => $reconciledPayout ? 'PROCESSED' : 'IGNORED',
                    'failure_reason' => $reconciledPayout ? null : 'No matching payment_transactions or payout_batch_items row found.',
                    'processed_at' => now(),
                ])->save();

                return;
            }

            $incomingStatus = strtoupper((string) ($data['status'] ?? 'SETTLED'));
            if (in_array($incomingStatus, ['EXPIRED', 'INACTIVE'], true)) {
                if ($tx->status === 'PENDING') {
                    $tx->forceFill(['status' => 'EXPIRED', 'raw_response' => $data])->save();
                }
                $event->forceFill(['status' => 'PROCESSED', 'processed_at' => now()])->save();

                return;
            }

            if ($incomingStatus === 'FAILED') {
                if ($tx->status === 'PENDING') {
                    $tx->forceFill(['status' => 'FAILED', 'raw_response' => $data])->save();
                }
                $event->forceFill(['status' => 'PROCESSED', 'processed_at' => now()])->save();

                return;
            }

            if ($tx->status === 'SETTLED') {
                $event->forceFill(['status' => 'PROCESSED', 'processed_at' => now()])->save();

                return;
            }

            $fee = isset($data['fee_amount']) ? round((float) $data['fee_amount'], 4) : round((float) $tx->fee_amount, 4);
            $gross = round((float) $tx->gross_amount, 4);
            $net = round(max(0.0, $gross - $fee), 4);

            // Check Case A: Did cash fallback order already sync with aborted_qris_intent_id?
            $fallbackCashOrder = PosOrder::query()
                ->where('tenant_id', $tenantId)
                ->where('aborted_qris_intent_id', $tx->reference_id)
                ->first();

            if ($fallbackCashOrder instanceof PosOrder) {
                $snapshot = is_array($tx->checkout_snapshot) ? $tx->checkout_snapshot : [];
                $actorId = (string) ($snapshot['cashier_user_id'] ?? $fallbackCashOrder->cashier_user_id);

                $ledger->post(
                    tenantId: $tenantId,
                    branchId: $fallbackCashOrder->branch_id,
                    actorId: $actorId,
                    sourceType: 'QRIS_LATE_SETTLEMENT_CONFLICT',
                    sourceId: $fallbackCashOrder->id,
                    description: "QRIS late settlement suspense ({$fallbackCashOrder->receipt_number})",
                    lines: [
                        ['coa_code' => SystemCoaCatalog::XENDIT_CLEARING, 'debit' => $net, 'memo' => "Xendit net settlement {$tx->xendit_external_id}"],
                        ...($fee > 0.0001 ? [['coa_code' => SystemCoaCatalog::BANK_ADMIN_EXPENSE, 'debit' => $fee, 'memo' => 'QRIS MDR fee']] : []),
                        ['coa_code' => SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY, 'credit' => $gross, 'memo' => 'Customer overpayment liability (Case A)'],
                    ],
                );

                PosOrderAnomalyAudit::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenantId,
                    'branch_id' => $fallbackCashOrder->branch_id,
                    'pos_order_id' => $fallbackCashOrder->id,
                    'pos_shift_id' => $fallbackCashOrder->pos_shift_id,
                    'cashier_user_id' => $fallbackCashOrder->cashier_user_id,
                    'rule_code' => SecurityAuditEventType::QRIS_LATE_SETTLEMENT_CONFLICT->value,
                    'status' => 'PENDING_AUDIT',
                    'discrepancy_amount' => number_format($gross, 4, '.', ''),
                    'details' => [
                        'case' => 'CASE_A_CASH_SYNCED_FIRST',
                        'qris_intent_id' => $tx->reference_id,
                        'xendit_id' => $tx->xendit_id,
                        'net_settlement' => $net,
                        'fee_amount' => $fee,
                    ],
                ]);

                $tx->forceFill([
                    'status' => 'SETTLED',
                    'fee_amount' => number_format($fee, 4, '.', ''),
                    'net_amount' => number_format($net, 4, '.', ''),
                    'paid_at' => now(),
                    'pos_order_id' => $fallbackCashOrder->id,
                    'conflict_detected' => true,
                    'raw_response' => $data,
                ])->save();

                $auditLogger->logTenantEvent(
                    tenantId: $tenantId,
                    branchId: $fallbackCashOrder->branch_id,
                    actorId: $actorId,
                    eventType: SecurityAuditEventType::QRIS_LATE_SETTLEMENT_CONFLICT->value,
                    targetType: 'pos_order',
                    targetId: $fallbackCashOrder->id,
                    auditMetadata: ['case' => 'CASE_A', 'qris_intent_id' => $tx->reference_id, 'gross_amount' => $gross],
                );

                $event->forceFill(['status' => 'PROCESSED', 'processed_at' => now()])->save();

                if ($tx->device_id !== null) {
                    event(new PosPaymentReceivedEvent(
                        tenantId: $tenantId,
                        deviceId: (string) $tx->device_id,
                        intentId: $tx->reference_id,
                        paymentStatus: 'SETTLED',
                        posOrderId: $fallbackCashOrder->id,
                        receiptNumber: $fallbackCashOrder->receipt_number,
                        conflictDetected: true,
                    ));
                }

                return;
            }

            // Normal QRIS settlement -> single immutable INSERT from checkout_snapshot
            if ($tx->reference_type === 'POS_CHECKOUT_INTENT' && is_array($tx->checkout_snapshot)) {
                $snap = $tx->checkout_snapshot;
                $branch = Branch::query()->where('tenant_id', $tenantId)->findOrFail((string) $snap['branch_id']);
                $actorId = (string) $snap['cashier_user_id'];
                $resolvedLines = [];

                foreach ((array) ($snap['lines'] ?? []) as $rawLine) {
                    $res = $helper->resolveProductAndUom($tenantId, (array) $rawLine);
                    if ($res['ok']) {
                        $resolvedLines[] = [
                            'product' => $res['product'],
                            'uom_name' => $res['uom_name'],
                            'conversion' => $res['conversion'],
                            'qty' => (float) $rawLine['qty'],
                            'unit_price_snapshot' => (float) $rawLine['unit_price_snapshot'],
                            'tax_rate_snapshot' => (float) $rawLine['tax_rate_snapshot'],
                            'discount_amount' => (float) ($rawLine['discount_amount'] ?? 0),
                            'line_total' => (float) $rawLine['line_total'],
                            'note' => isset($rawLine['note']) && is_string($rawLine['note']) && trim($rawLine['note']) !== ''
                                ? mb_substr(trim($rawLine['note']), 0, 160)
                                : null,
                        ];
                    }
                }

                $receiptNo = (string) ($snap['receipt_number'] ?? $numberGenerator->next($tenantId, 'pos_orders', 'receipt_number', 'POS'));
                $commit = $helper->commitImmutableOrder(
                    tenantId: $tenantId,
                    branch: $branch,
                    shiftId: (string) $snap['pos_shift_id'],
                    deviceId: (string) ($tx->device_id ?? $snap['device_id']),
                    actorId: $actorId,
                    resolvedLines: $resolvedLines,
                    orderMeta: [
                        'client_generated_uuid' => $tx->reference_id,
                        'receipt_number' => $receiptNo,
                        'payment_method' => 'QRIS',
                        'subtotal_amount' => (float) ($snap['subtotal_amount'] ?? $gross),
                        'discount_amount' => (float) ($snap['discount_amount'] ?? 0),
                        'tax_amount' => (float) ($snap['tax_amount'] ?? 0),
                        'service_charge_amount' => (float) ($snap['service_charge_amount'] ?? 0),
                        'total_amount' => $gross,
                        'fee_amount' => $fee,
                        'transaction_timestamp' => now(),
                        'cashier_user_id' => $actorId,
                        'customer_id' => $snap['customer_id'] ?? null,
                        'snapshot' => $snap,
                    ],
                );

                /** @var PosOrder $order */
                $order = $commit['order'];

                $tx->forceFill([
                    'status' => 'SETTLED',
                    'fee_amount' => number_format($fee, 4, '.', ''),
                    'net_amount' => number_format($net, 4, '.', ''),
                    'paid_at' => now(),
                    'pos_order_id' => $order->id,
                    'raw_response' => $data,
                ])->save();

                if ($tx->device_id !== null) {
                    event(new PosPaymentReceivedEvent(
                        tenantId: $tenantId,
                        deviceId: (string) $tx->device_id,
                        intentId: $tx->reference_id,
                        paymentStatus: 'SETTLED',
                        posOrderId: $order->id,
                        receiptNumber: $order->receipt_number,
                    ));
                }
            }

            $event->forceFill(['status' => 'PROCESSED', 'processed_at' => now()])->save();
        });
    }
}
