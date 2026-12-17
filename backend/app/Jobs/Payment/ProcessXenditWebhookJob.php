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
use App\Services\Notifications\NotificationDispatcher;
use App\Services\Payment\XenditPayoutWebhookReconciler;
use App\Services\Payment\XenditSubscriptionWebhookReconciler;
use App\Services\Pos\PosStockAndLedgerHelper;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Support\Jobs\JobFailureSanitizer;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Uid\Uuid;
use Throwable;

/**
 * Asynchronous Xendit Webhook processor implementing:
 * - Pre-RLS tenant resolution via `resolve_xendit_webhook_tenant()`
 * - Single immutable `pos_orders` insert from `checkout_snapshot`
 * - Case A `QRIS_LATE_SETTLEMENT_CONFLICT` deterministic suspense journal if fallback cash order synced first
 */
final class ProcessXenditWebhookJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 5;

    /** @var list<int> */
    public array $backoff = [10, 30, 60, 180, 600];

    public int $timeout = 60;

    public int $maxExceptions = 5;

    public function __construct(
        public readonly string $webhookEventId,
    ) {
        $this->afterCommit();
        $this->onQueue('webhooks');
    }

    public function failed(?Throwable $exception): void
    {
        $sanitized = JobFailureSanitizer::sanitize($exception, 'Xendit webhook job exhausted retries.');
        $resolvedTenantId = null;

        try {
            $row = DB::connection('pgsql_write')
                ->table('payment_webhook_events')
                ->where('id', $this->webhookEventId)
                ->first(['resolved_tenant_id', 'status']);

            $resolvedTenantId = $row?->resolved_tenant_id ? (string) $row->resolved_tenant_id : null;

            if ($row !== null && $row->status !== 'PROCESSED') {
                DB::connection('pgsql_write')
                    ->table('payment_webhook_events')
                    ->where('id', $this->webhookEventId)
                    ->where('status', '!=', 'PROCESSED')
                    ->update([
                        'status' => 'FAILED',
                        'failure_reason' => $sanitized,
                        'processed_at' => now(),
                    ]);
            }
        } catch (Throwable) {
            // Never let dead-letter DB update mask the failure log
        }

        Log::error('ProcessXenditWebhookJob exhausted retries (dead-letter)', JobFailureSanitizer::safeContext($exception, [
            'webhook_event_id' => $this->webhookEventId,
            'resolved_tenant_id' => $resolvedTenantId,
        ]));

        if ($resolvedTenantId !== null && $resolvedTenantId !== '') {
            try {
                app(TenantSessionService::class)->runAsTenant($resolvedTenantId, function () use ($resolvedTenantId): void {
                    $notifications = app(NotificationDispatcher::class);
                    $adminIds = $notifications->tenantAdminUserIds($resolvedTenantId);
                    if ($adminIds === []) {
                        return;
                    }

                    $shortId = substr($this->webhookEventId, 0, 8);
                    $notifications->notifyUsers($resolvedTenantId, $adminIds, [
                        'category' => 'SYSTEM',
                        'severity' => 'DANGER',
                        'title' => "Webhook Pembayaran Gagal (#{$shortId})",
                        'body' => 'Pemrosesan webhook pembayaran masuk gagal setelah beberapa percobaan dan masuk antrean dead-letter.',
                        'action_url' => '/workspace/billing',
                        'target_type' => 'payment_webhook_event',
                        'target_id' => $this->webhookEventId,
                        'metadata' => [
                            'scope' => NotificationDispatcher::SCOPE_ROLE,
                            'dead_letter' => true,
                        ],
                    ]);
                });
            } catch (Throwable) {
                // Notification failure must never throw inside failed()
            }
        }
    }

    public function handle(
        TenantSessionService $tenantSession,
        PosStockAndLedgerHelper $helper,
        LedgerPostingService $ledger,
        DocumentNumberGenerator $numberGenerator,
        SecurityAuditLogger $auditLogger,
        XenditPayoutWebhookReconciler $payoutReconciler,
        XenditSubscriptionWebhookReconciler $subscriptionReconciler,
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
            Log::warning('webhook.xendit.unmatched_tenant', [
                'webhook_event_id' => $this->webhookEventId,
                'event_id' => $event->event_id,
            ]);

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
            $subscriptionReconciler,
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
                    webhookEventId: $event->event_id,
                );

                $reconciledSubscription = ! $reconciledPayout && $subscriptionReconciler->tryReconcile(
                    tenantId: $tenantId,
                    externalId: $externalId !== null ? (string) $externalId : null,
                    providerTxId: $providerTxId !== null ? (string) $providerTxId : null,
                    data: $data,
                );

                $reconciled = $reconciledPayout || $reconciledSubscription;

                $event->forceFill([
                    'status' => $reconciled ? 'PROCESSED' : 'IGNORED',
                    'failure_reason' => $reconciled ? null : 'No matching payment_transactions, payout_batch_items, or platform_subscription_invoices row found.',
                    'processed_at' => now(),
                ])->save();

                return;
            }

            $incomingStatus = strtoupper((string) ($data['status'] ?? 'SETTLED'));
            if (in_array($incomingStatus, ['EXPIRED', 'INACTIVE'], true)) {
                if ($tx->status === 'PENDING') {
                    $tx->forceFill(['status' => 'EXPIRED', 'raw_response' => $data])->save();
                    if ($tx->device_id !== null && $tx->reference_type === 'POS_CHECKOUT_INTENT') {
                        event(new PosPaymentReceivedEvent(
                            tenantId: $tenantId,
                            deviceId: (string) $tx->device_id,
                            intentId: $tx->reference_id,
                            paymentStatus: 'EXPIRED',
                        ));
                    }
                }
                $event->forceFill(['status' => 'PROCESSED', 'processed_at' => now()])->save();

                return;
            }

            if ($incomingStatus === 'FAILED') {
                if ($tx->status === 'PENDING') {
                    $tx->forceFill(['status' => 'FAILED', 'raw_response' => $data])->save();
                    if ($tx->device_id !== null && $tx->reference_type === 'POS_CHECKOUT_INTENT') {
                        event(new PosPaymentReceivedEvent(
                            tenantId: $tenantId,
                            deviceId: (string) $tx->device_id,
                            intentId: $tx->reference_id,
                            paymentStatus: 'FAILED',
                        ));
                    }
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

                Log::warning('payment.xendit.qris_late_settlement_conflict', [
                    'tenant_id' => $tenantId,
                    'branch_id' => $fallbackCashOrder->branch_id,
                    'pos_order_id' => $fallbackCashOrder->id,
                    'webhook_event_id' => $this->webhookEventId,
                ]);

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
                $netPayable = (float) ($snap['total_amount'] ?? $gross);
                $snapPayments = is_array($snap['payments'] ?? null) ? $snap['payments'] : [];
                if ($snapPayments === []) {
                    $snapPayments = [[
                        'pos_payment_channel_id' => $snap['qris_channel_id'] ?? null,
                        'payment_method' => 'QRIS',
                        'amount' => $gross,
                    ]];
                }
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
                        'payment_method' => count($snapPayments) > 1 ? 'SPLIT' : 'QRIS',
                        'pos_payment_channel_id' => $snap['qris_channel_id'] ?? null,
                        'payments' => $snapPayments,
                        'subtotal_amount' => (float) ($snap['subtotal_amount'] ?? $netPayable),
                        'discount_amount' => (float) ($snap['discount_amount'] ?? 0),
                        'tax_amount' => (float) ($snap['tax_amount'] ?? 0),
                        'service_charge_amount' => (float) ($snap['service_charge_amount'] ?? 0),
                        'total_amount' => $netPayable,
                        'fee_amount' => $fee,
                        'voucher_code' => $snap['voucher_code'] ?? null,
                        'voucher_discount_amount' => (float) ($snap['voucher_discount_amount'] ?? 0),
                        'redeemed_points' => (int) ($snap['redeemed_points'] ?? 0),
                        'loyalty_redeem_amount' => (float) ($snap['loyalty_redeem_amount'] ?? 0),
                        'gross_for_voucher' => (float) ($snap['gross_for_voucher'] ?? ($snap['subtotal_amount'] ?? $netPayable)),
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

            Log::info('webhook.xendit.processed', [
                'tenant_id' => $tenantId,
                'webhook_event_id' => $this->webhookEventId,
                'event_id' => $event->event_id,
                'payment_status' => $tx->status,
            ]);
        });
    }
}
