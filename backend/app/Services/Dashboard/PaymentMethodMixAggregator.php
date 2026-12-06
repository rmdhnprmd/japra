<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use Illuminate\Support\Facades\DB;

/**
 * Aggregates POS payment method distribution (Cash, QRIS, Card, Transfer, E-Wallet, Split).
 */
final class PaymentMethodMixAggregator
{
    /**
     * @return array{
     *   window_days: int,
     *   total_amount: float,
     *   total_orders: int,
     *   methods: list<array{
     *     key: string,
     *     label: string,
     *     amount: float,
     *     orders_count: int,
     *     share_pct: float
     *   }>
     * }
     */
    public function build(string $tenantId, ?string $branchId, int $windowDays = 30): array
    {
        $since = now()->subDays($windowDays);

        $rows = DB::table('pos_orders')
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['COMMITTED', 'PAID'])
            ->where('transaction_timestamp', '>=', $since)
            ->groupBy('payment_method')
            ->selectRaw('payment_method, COUNT(*) as orders_count, COALESCE(SUM(total_amount), 0) as total_amount')
            ->get();

        $coreMethods = [
            'CASH' => 'Cash',
            'QRIS' => 'QRIS',
            'CARD' => 'Card',
            'TRANSFER' => 'Transfer',
        ];
        $coreOrder = array_flip(array_keys($coreMethods));

        $buckets = [];
        foreach ($coreMethods as $key => $label) {
            $buckets[$key] = [
                'key' => $key,
                'label' => $label,
                'amount' => 0.0,
                'orders_count' => 0,
            ];
        }

        foreach ($rows as $row) {
            $raw = strtoupper((string) ($row->payment_method ?? 'CASH'));
            [$key, $label] = match ($raw) {
                'CASH' => ['CASH', 'Cash'],
                'QRIS' => ['QRIS', 'QRIS'],
                'CARD', 'DEBIT_CARD' => ['CARD', 'Card'],
                'TRANSFER' => ['TRANSFER', 'Transfer'],
                'EWALLET' => ['EWALLET', 'E-Wallet'],
                'SPLIT' => ['SPLIT', 'Split'],
                default => ['OTHER', 'Other'],
            };

            if (! isset($buckets[$key])) {
                $buckets[$key] = [
                    'key' => $key,
                    'label' => $label,
                    'amount' => 0.0,
                    'orders_count' => 0,
                ];
            }

            $buckets[$key]['amount'] += (float) $row->total_amount;
            $buckets[$key]['orders_count'] += (int) $row->orders_count;
        }

        usort(
            $buckets,
            static fn (array $a, array $b): int => ($b['amount'] <=> $a['amount'])
                ?: (($coreOrder[$a['key']] ?? 99) <=> ($coreOrder[$b['key']] ?? 99)),
        );

        $totalAmount = array_sum(array_column($buckets, 'amount'));
        $totalOrders = array_sum(array_column($buckets, 'orders_count'));

        $methods = array_map(
            static fn (array $entry): array => [
                'key' => $entry['key'],
                'label' => $entry['label'],
                'amount' => round($entry['amount'], 2),
                'orders_count' => $entry['orders_count'],
                'share_pct' => $totalAmount > 0 ? round(($entry['amount'] / $totalAmount) * 100, 1) : 0.0,
            ],
            $buckets,
        );

        return [
            'window_days' => $windowDays,
            'total_amount' => round($totalAmount, 2),
            'total_orders' => $totalOrders,
            'methods' => $methods,
        ];
    }
}
