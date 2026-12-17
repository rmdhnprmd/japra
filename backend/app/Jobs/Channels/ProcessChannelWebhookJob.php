<?php

declare(strict_types=1);

namespace App\Jobs\Channels;

use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Auth\TenantSessionService;
use App\Services\Channels\ChannelAdapterRegistry;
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
 * Horizon worker for marketplace webhooks (Shopee / Tokopedia / TikTok Shop) — Tech 11 §1.2.
 * Resolves tenant pre-RLS via resolve_sales_channel_tenant(), reserves/releases stock with lockForUpdate(),
 * and posts balanced marketplace settlement journals via LedgerPostingService.
 */
final class ProcessChannelWebhookJob implements ShouldQueue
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
        $sanitized = JobFailureSanitizer::sanitize($exception, 'Webhook job exhausted retries.');
        $resolvedTenantId = null;

        try {
            $row = DB::connection('pgsql_write')
                ->table('channel_webhook_events')
                ->where('id', $this->webhookEventId)
                ->first(['resolved_tenant_id', 'status']);

            $resolvedTenantId = $row?->resolved_tenant_id ? (string) $row->resolved_tenant_id : null;

            if ($row !== null && $row->status !== 'PROCESSED') {
                DB::connection('pgsql_write')
                    ->table('channel_webhook_events')
                    ->where('id', $this->webhookEventId)
                    ->where('status', '!=', 'PROCESSED')
                    ->update([
                        'status' => 'FAILED',
                        'failure_reason' => $sanitized,
                        'processed_at' => now(),
                    ]);
            }
        } catch (Throwable) {
            // Ignore DB update error in failed()
        }

        Log::error('ProcessChannelWebhookJob exhausted retries (dead-letter)', JobFailureSanitizer::safeContext($exception, [
            'webhook_event_id' => $this->webhookEventId,
            'resolved_tenant_id' => $resolvedTenantId,
        ]));
    }

    public function handle(
        TenantSessionService $tenantSession,
        ChannelAdapterRegistry $registry,
        LedgerPostingService $ledger,
    ): void {
        $event = DB::connection('pgsql_write')
            ->table('channel_webhook_events')
            ->where('id', $this->webhookEventId)
            ->first();

        if ($event === null || $event->status === 'PROCESSED') {
            return;
        }

        /** @var array<string, mixed> $payload */
        $payload = json_decode((string) $event->payload, true) ?: [];
        $adapter = $registry->resolve((string) $event->provider);
        $normalized = $adapter->normalizeWebhookEvent($payload);

        $resolved = DB::connection('pgsql_write')->selectOne(
            'SELECT tenant_id, connection_id, branch_id FROM resolve_sales_channel_tenant(?, ?)',
            [(string) $event->provider, (string) $event->external_shop_id],
        );

        if ($resolved === null || empty($resolved->tenant_id)) {
            Log::warning('webhook.channel.unmatched_shop', [
                'provider' => (string) $event->provider,
                'webhook_event_id' => $this->webhookEventId,
            ]);

            DB::connection('pgsql_write')
                ->table('channel_webhook_events')
                ->where('id', $this->webhookEventId)
                ->update([
                    'status' => 'UNMATCHED_SHOP',
                    'failure_reason' => 'No active sales_channel_connections matched provider + external_shop_id.',
                    'processed_at' => now(),
                ]);

            return;
        }

        $tenantId = (string) $resolved->tenant_id;
        $connectionId = (string) $resolved->connection_id;
        $branchId = (string) $resolved->branch_id;

        DB::connection('pgsql_write')
            ->table('channel_webhook_events')
            ->where('id', $this->webhookEventId)
            ->update(['resolved_tenant_id' => $tenantId]);

        try {
            $tenantSession->runAsTenant($tenantId, function () use (
                $tenantId,
                $connectionId,
                $branchId,
                $normalized,
                $payload,
                $ledger,
            ): void {
                match ($normalized['event_type']) {
                    'ORDER_CREATED', 'ORDER_PAID' => $this->handleOrderPaid($tenantId, $connectionId, $branchId, $normalized, $payload),
                    'ORDER_CANCELLED' => $this->handleOrderCancelled($tenantId, $connectionId, $branchId, $normalized),
                    'PAYOUT_SETTLED' => $this->handlePayoutSettled($tenantId, $connectionId, $branchId, $normalized, $payload, $ledger),
                    default => null,
                };
            });

            DB::connection('pgsql_write')
                ->table('channel_webhook_events')
                ->where('id', $this->webhookEventId)
                ->update([
                    'status' => 'PROCESSED',
                    'processed_at' => now(),
                ]);

            Log::info('webhook.channel.processed', [
                'tenant_id' => $tenantId,
                'provider' => (string) $event->provider,
                'webhook_event_id' => $this->webhookEventId,
                'event_type' => $normalized['event_type'],
            ]);
        } catch (Throwable $e) {
            Log::error('webhook.channel.failed', JobFailureSanitizer::safeContext($e, [
                'tenant_id' => $tenantId,
                'provider' => (string) $event->provider,
                'webhook_event_id' => $this->webhookEventId,
            ]));
            DB::connection('pgsql_write')
                ->table('channel_webhook_events')
                ->where('id', $this->webhookEventId)
                ->update([
                    'status' => 'FAILED',
                    'failure_reason' => JobFailureSanitizer::sanitize($e),
                    'processed_at' => now(),
                ]);

            throw $e;
        }
    }

    /**
     * @param  array<string, mixed>  $normalized
     * @param  array<string, mixed>  $rawPayload
     */
    private function handleOrderPaid(
        string $tenantId,
        string $connectionId,
        string $branchId,
        array $normalized,
        array $rawPayload,
    ): void {
        $externalOrderId = (string) ($normalized['external_order_id'] ?? Uuid::v7()->toRfc4122());

        $existing = DB::table('sales_channel_orders')
            ->where('tenant_id', $tenantId)
            ->where('connection_id', $connectionId)
            ->where('external_order_id', $externalOrderId)
            ->lockForUpdate()
            ->first();

        if ($existing !== null && in_array($existing->status, ['ORDER_SYNCED', 'SHIPPED', 'PAYOUT_SETTLED'], true)) {
            return;
        }

        /** @var list<array{external_sku_id: string, external_variant_id: ?string, qty: float}> $items */
        $items = $normalized['items'];
        $requiredByProduct = [];
        $unmappedSkus = [];

        foreach ($items as $item) {
            $mapping = DB::table('channel_sku_mappings')
                ->where('tenant_id', $tenantId)
                ->where('connection_id', $connectionId)
                ->where('external_sku_id', $item['external_sku_id'])
                ->when(
                    $item['external_variant_id'] !== null,
                    static fn ($q) => $q->where('external_variant_id', $item['external_variant_id']),
                    static fn ($q) => $q->whereNull('external_variant_id'),
                )
                ->first(['product_id', 'product_uom_id']);

            if ($mapping === null) {
                $unmappedSkus[] = $item['external_sku_id'];

                continue;
            }

            $conversion = 1.0;
            if ($mapping->product_uom_id !== null) {
                $uom = DB::table('product_uoms')
                    ->where('tenant_id', $tenantId)
                    ->where('id', $mapping->product_uom_id)
                    ->first(['conversion_to_base']);
                if ($uom !== null) {
                    $conversion = max(0.0001, (float) $uom->conversion_to_base);
                }
            }

            $productId = (string) $mapping->product_id;
            $requiredByProduct[$productId] = ($requiredByProduct[$productId] ?? 0.0) + ($item['qty'] * $conversion);
        }

        $status = 'ORDER_SYNCED';
        $reservedProducts = [];

        if ($items === [] || $unmappedSkus !== []) {
            $status = 'UNMAPPED_SKU_HOLD';
        } else {
            ksort($requiredByProduct);
            $lockedStocks = [];
            $hasShortage = false;

            foreach ($requiredByProduct as $productId => $neededQty) {
                $stock = DB::table('branch_product_stocks')
                    ->where('tenant_id', $tenantId)
                    ->where('branch_id', $branchId)
                    ->where('product_id', $productId)
                    ->lockForUpdate()
                    ->first();

                $available = $stock !== null
                    ? ((float) $stock->on_hand_qty - (float) $stock->committed_qty)
                    : 0.0;

                if ($stock === null || $available + 0.0001 < $neededQty) {
                    $hasShortage = true;
                    break;
                }

                $lockedStocks[$productId] = ['stock' => $stock, 'qty' => $neededQty];
            }

            if ($hasShortage) {
                $status = 'OUT_OF_STOCK_CONFLICT';
            } else {
                foreach ($lockedStocks as $productId => $entry) {
                    $newCommitted = round((float) $entry['stock']->committed_qty + $entry['qty'], 4);
                    DB::table('branch_product_stocks')
                        ->where('id', $entry['stock']->id)
                        ->update([
                            'committed_qty' => number_format($newCommitted, 4, '.', ''),
                            'updated_at' => now(),
                        ]);
                    $reservedProducts[$productId] = $entry['qty'];
                }
            }
        }

        $storedPayload = [
            'raw' => $rawPayload,
            'items' => $items,
            'unmapped_skus' => $unmappedSkus,
            'reserved_products' => $reservedProducts,
        ];

        $this->upsertOrder($tenantId, $branchId, $connectionId, $externalOrderId, [
            'status' => $status,
            'gross_amount' => number_format((float) $normalized['gross_amount'], 4, '.', ''),
            'marketplace_fee_amount' => number_format((float) $normalized['marketplace_fee_amount'], 4, '.', ''),
            'net_settlement_amount' => number_format((float) $normalized['net_settlement_amount'], 4, '.', ''),
            'tracking_number' => $normalized['tracking_number'],
            'payload' => json_encode($storedPayload, JSON_THROW_ON_ERROR),
        ]);

        foreach (array_keys($reservedProducts) as $productId) {
            PushChannelStockJob::dispatch($tenantId, $branchId, $productId);
        }
    }

    /**
     * @param  array<string, mixed>  $normalized
     */
    private function handleOrderCancelled(
        string $tenantId,
        string $connectionId,
        string $branchId,
        array $normalized,
    ): void {
        $externalOrderId = (string) ($normalized['external_order_id'] ?? '');
        if ($externalOrderId === '') {
            return;
        }

        $order = DB::table('sales_channel_orders')
            ->where('tenant_id', $tenantId)
            ->where('connection_id', $connectionId)
            ->where('external_order_id', $externalOrderId)
            ->lockForUpdate()
            ->first();

        if ($order === null || $order->status === 'CANCELLED') {
            return;
        }

        $releasedProducts = [];
        if ($order->status === 'ORDER_SYNCED') {
            /** @var array<string, mixed> $decoded */
            $decoded = json_decode((string) $order->payload, true) ?: [];
            $reserved = is_array($decoded['reserved_products'] ?? null) ? $decoded['reserved_products'] : [];
            ksort($reserved);

            foreach ($reserved as $productId => $qty) {
                $stock = DB::table('branch_product_stocks')
                    ->where('tenant_id', $tenantId)
                    ->where('branch_id', $branchId)
                    ->where('product_id', $productId)
                    ->lockForUpdate()
                    ->first();

                if ($stock !== null) {
                    $newCommitted = max(0.0, round((float) $stock->committed_qty - (float) $qty, 4));
                    DB::table('branch_product_stocks')
                        ->where('id', $stock->id)
                        ->update([
                            'committed_qty' => number_format($newCommitted, 4, '.', ''),
                            'updated_at' => now(),
                        ]);
                    $releasedProducts[] = (string) $productId;
                }
            }
        }

        DB::table('sales_channel_orders')
            ->where('id', $order->id)
            ->update([
                'status' => 'CANCELLED',
                'updated_at' => now(),
            ]);

        foreach ($releasedProducts as $productId) {
            PushChannelStockJob::dispatch($tenantId, $branchId, $productId);
        }
    }

    /**
     * @param  array<string, mixed>  $normalized
     * @param  array<string, mixed>  $rawPayload
     */
    private function handlePayoutSettled(
        string $tenantId,
        string $connectionId,
        string $branchId,
        array $normalized,
        array $rawPayload,
        LedgerPostingService $ledger,
    ): void {
        $settlementId = (string) ($normalized['settlement_id'] ?? '');
        $externalOrderId = (string) ($normalized['external_order_id'] ?? $settlementId ?: Uuid::v7()->toRfc4122());

        if ($settlementId !== '') {
            $alreadySettled = DB::table('sales_channel_orders')
                ->where('tenant_id', $tenantId)
                ->where('connection_id', $connectionId)
                ->where('settlement_id', $settlementId)
                ->where('status', 'PAYOUT_SETTLED')
                ->whereNotNull('journal_entry_id')
                ->lockForUpdate()
                ->exists();

            if ($alreadySettled) {
                return;
            }
        }

        $existingOrder = DB::table('sales_channel_orders')
            ->where('tenant_id', $tenantId)
            ->where('connection_id', $connectionId)
            ->where('external_order_id', $externalOrderId)
            ->lockForUpdate()
            ->first();

        if ($existingOrder !== null && $existingOrder->status === 'PAYOUT_SETTLED' && $existingOrder->journal_entry_id !== null) {
            return;
        }

        /** @var array<string, mixed> $existingPayload */
        $existingPayload = $existingOrder !== null
            ? (json_decode((string) $existingOrder->payload, true) ?: [])
            : [];
        $mergedPayload = array_merge($existingPayload, [
            'settlement_raw' => $rawPayload,
        ]);
        if (! array_key_exists('raw', $mergedPayload)) {
            $mergedPayload['raw'] = $rawPayload;
        }

        $gross = round((float) $normalized['gross_amount'], 4);
        $fee = round((float) $normalized['marketplace_fee_amount'], 4);
        $net = round((float) $normalized['net_settlement_amount'], 4);

        if ($gross <= 0.0 && ($net + $fee) > 0.0) {
            $gross = round($net + $fee, 4);
        }
        if (abs(($net + $fee) - $gross) > 0.0001) {
            $net = round(max(0.0, $gross - $fee), 4);
        }

        $actorId = $this->resolveSystemActorId($tenantId);
        $orderId = $this->upsertOrder($tenantId, $branchId, $connectionId, $externalOrderId, [
            'gross_amount' => number_format($gross, 4, '.', ''),
            'marketplace_fee_amount' => number_format($fee, 4, '.', ''),
            'net_settlement_amount' => number_format($net, 4, '.', ''),
            'settlement_id' => $settlementId !== '' ? $settlementId : null,
            'payload' => json_encode($mergedPayload, JSON_THROW_ON_ERROR),
        ]);

        $journalEntryId = null;
        if ($gross > 0.0 && $actorId !== null) {
            $lines = [
                [
                    'coa_code' => SystemCoaCatalog::XENDIT_CLEARING,
                    'debit' => $net,
                    'credit' => 0.0,
                    'memo' => "Marketplace settlement net ({$externalOrderId})",
                ],
                [
                    'coa_code' => SystemCoaCatalog::AR,
                    'debit' => 0.0,
                    'credit' => $gross,
                    'memo' => "Marketplace receivable settled ({$externalOrderId})",
                ],
            ];
            if ($fee > 0.0) {
                $lines[] = [
                    'coa_code' => SystemCoaCatalog::BANK_ADMIN_EXPENSE,
                    'debit' => $fee,
                    'credit' => 0.0,
                    'memo' => "Marketplace commission fee ({$externalOrderId})",
                ];
            }

            $journal = $ledger->post(
                tenantId: $tenantId,
                branchId: $branchId,
                actorId: $actorId,
                sourceType: 'CHANNEL_SETTLEMENT',
                sourceId: $orderId,
                description: "Marketplace Payout Settlement {$settlementId} ({$externalOrderId})",
                lines: $lines,
            );
            $journalEntryId = $journal->id;
        }

        DB::table('sales_channel_orders')
            ->where('id', $orderId)
            ->update([
                'status' => 'PAYOUT_SETTLED',
                'settlement_id' => $settlementId !== '' ? $settlementId : null,
                'journal_entry_id' => $journalEntryId,
                'settled_at' => now(),
                'updated_at' => now(),
            ]);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function upsertOrder(
        string $tenantId,
        string $branchId,
        string $connectionId,
        string $externalOrderId,
        array $attributes,
    ): string {
        $existing = DB::table('sales_channel_orders')
            ->where('tenant_id', $tenantId)
            ->where('connection_id', $connectionId)
            ->where('external_order_id', $externalOrderId)
            ->lockForUpdate()
            ->first(['id']);

        if ($existing !== null) {
            DB::table('sales_channel_orders')
                ->where('id', $existing->id)
                ->update(array_merge($attributes, ['updated_at' => now()]));

            return (string) $existing->id;
        }

        $id = Uuid::v7()->toRfc4122();
        DB::table('sales_channel_orders')->insert(array_merge([
            'id' => $id,
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'connection_id' => $connectionId,
            'external_order_id' => $externalOrderId,
            'status' => 'ORDER_SYNCED',
            'gross_amount' => '0.0000',
            'marketplace_fee_amount' => '0.0000',
            'net_settlement_amount' => '0.0000',
            'is_sample_data' => false,
            'created_at' => now(),
            'updated_at' => now(),
        ], $attributes));

        return $id;
    }

    private function resolveSystemActorId(string $tenantId): ?string
    {
        $admin = DB::table('users')
            ->where('tenant_id', $tenantId)
            ->orderBy('created_at')
            ->first(['id']);

        return $admin !== null ? (string) $admin->id : null;
    }
}
