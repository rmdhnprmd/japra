<?php

declare(strict_types=1);

namespace App\Jobs\Channels;

use App\Services\Auth\TenantSessionService;
use App\Services\Channels\ChannelAdapterRegistry;
use App\Services\Channels\ChannelTokenCipher;
use App\Support\Jobs\JobFailureSanitizer;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Contracts\Queue\ShouldQueueAfterCommit;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Debounced (5s) after-commit stock push job enforcing Safety Buffer Stock:
 * publishable_qty = MAX(0, available_qty - buffer_qty) — Tech 11 §1.2.
 */
final class PushChannelStockJob implements ShouldBeUnique, ShouldQueue, ShouldQueueAfterCommit
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $uniqueFor = 5;

    public int $tries = 5;

    /** @var list<int> */
    public array $backoff = [10, 30, 60, 180, 600];

    public int $timeout = 60;

    public int $maxExceptions = 5;

    public function __construct(
        public readonly string $tenantId,
        public readonly string $branchId,
        public readonly string $productId,
        public readonly bool $respectDebounce = true,
    ) {
        $this->afterCommit();
        $this->onQueue('webhooks');
    }

    public function failed(?Throwable $exception): void
    {
        Log::error('PushChannelStockJob exhausted retries (dead-letter)', JobFailureSanitizer::safeContext($exception, [
            'tenant_id' => $this->tenantId,
            'branch_id' => $this->branchId,
            'product_id' => $this->productId,
        ]));
    }

    public function uniqueId(): string
    {
        return "channel-stock:{$this->branchId}:{$this->productId}";
    }

    public function handle(
        TenantSessionService $tenantSession,
        ChannelAdapterRegistry $registry,
        ChannelTokenCipher $cipher,
    ): void {
        if ($this->respectDebounce) {
            $debounceKey = "channels:stock-debounce:{$this->branchId}:{$this->productId}";
            if (! Cache::add($debounceKey, true, 5)) {
                return;
            }
        }

        $tenantSession->runAsTenant($this->tenantId, function () use ($registry, $cipher): void {
            $stock = DB::table('branch_product_stocks')
                ->where('tenant_id', $this->tenantId)
                ->where('branch_id', $this->branchId)
                ->where('product_id', $this->productId)
                ->first(['on_hand_qty', 'committed_qty']);

            $available = $stock !== null
                ? max(0, (int) floor((float) $stock->on_hand_qty - (float) $stock->committed_qty))
                : 0;

            $rows = DB::table('channel_sku_mappings as m')
                ->join('sales_channel_connections as c', 'c.id', '=', 'm.connection_id')
                ->where('m.tenant_id', $this->tenantId)
                ->where('m.product_id', $this->productId)
                ->where('c.branch_id', $this->branchId)
                ->where('c.status', 'CHANNEL_CONNECTED')
                ->get([
                    'c.provider',
                    'c.external_shop_id',
                    'c.encrypted_tokens',
                    'c.buffer_qty',
                    'm.external_sku_id',
                    'm.external_variant_id',
                ]);

            foreach ($rows as $row) {
                $publishable = max(0, $available - (int) $row->buffer_qty);
                $tokens = $cipher->decrypt($row->encrypted_tokens);
                $adapter = $registry->resolve((string) $row->provider);

                $adapter->pushStock(
                    externalShopId: (string) $row->external_shop_id,
                    externalSkuId: (string) $row->external_sku_id,
                    externalVariantId: $row->external_variant_id !== null ? (string) $row->external_variant_id : null,
                    publishableQty: $publishable,
                    tokens: $tokens,
                );
            }
        });
    }
}
