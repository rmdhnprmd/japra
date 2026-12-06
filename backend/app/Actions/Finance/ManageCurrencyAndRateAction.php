<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Manages tenant currencies, dated exchange rates, and currency conversion lookups.
 */
final class ManageCurrencyAndRateAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function overview(string $tenantId): array
    {
        $currencies = $this->listCurrencies($tenantId);
        $ratesCount = DB::table('exchange_rates')->where('tenant_id', $tenantId)->count();
        $openPositions = DB::table('fx_transactions')
            ->where('tenant_id', $tenantId)
            ->where('status', 'OPEN')
            ->count();
        $realizedNet = (float) DB::table('fx_transactions')
            ->where('tenant_id', $tenantId)
            ->where('status', 'SETTLED')
            ->sum('realized_gain_loss_idr');
        $revalCount = DB::table('fx_revaluation_runs')
            ->where('tenant_id', $tenantId)
            ->count();

        return [
            'active_currencies_count' => count(array_filter($currencies, static fn (array $c): bool => (bool) $c['is_active'])),
            'exchange_rates_count' => $ratesCount,
            'open_fx_positions_count' => $openPositions,
            'realized_fx_net_idr' => round($realizedNet, 4),
            'revaluation_runs_count' => $revalCount,
            'base_currency' => 'IDR',
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listCurrencies(string $tenantId): array
    {
        $rows = DB::table('tenant_currencies')
            ->where('tenant_id', $tenantId)
            ->orderByDesc('is_base')
            ->orderBy('currency_code')
            ->get();

        $latestRateRows = DB::select(
            'SELECT DISTINCT ON (from_currency, to_currency)
                from_currency,
                to_currency,
                rate
             FROM exchange_rates
             WHERE tenant_id = ?
               AND (to_currency = ? OR from_currency = ?)
             ORDER BY from_currency, to_currency, effective_date DESC, id DESC',
            [$tenantId, 'IDR', 'IDR'],
        );

        /** @var array<string, float> $directRates */
        $directRates = [];
        /** @var array<string, float> $inverseRates */
        $inverseRates = [];

        foreach ($latestRateRows as $rateRow) {
            $from = strtoupper(trim((string) $rateRow->from_currency));
            $to = strtoupper(trim((string) $rateRow->to_currency));
            $rate = (float) $rateRow->rate;
            if ($rate <= 0.0) {
                continue;
            }
            if ($to === 'IDR') {
                $directRates[$from] = $rate;
            }
            if ($from === 'IDR') {
                $inverseRates[$to] = $rate;
            }
        }

        $resolveRateToIdr = static function (string $code) use ($directRates, $inverseRates): ?float {
            $normalized = strtoupper(trim($code));
            if ($normalized === 'IDR') {
                return 1.0;
            }
            if (isset($directRates[$normalized])) {
                return $directRates[$normalized];
            }
            if (isset($inverseRates[$normalized])) {
                return round(1.0 / $inverseRates[$normalized], 6);
            }

            return null;
        };

        $list = $rows->map(static fn (object $r): array => [
            'id' => (string) $r->id,
            'currency_code' => (string) $r->currency_code,
            'name' => (string) $r->name,
            'symbol' => (string) $r->symbol,
            'decimal_places' => (int) $r->decimal_places,
            'is_base' => (bool) $r->is_base,
            'is_active' => (bool) $r->is_active,
            'latest_rate_to_idr' => $resolveRateToIdr((string) $r->currency_code),
        ])->all();

        $hasIdr = array_filter($list, static fn (array $c): bool => $c['currency_code'] === 'IDR') !== [];
        if (! $hasIdr) {
            array_unshift($list, [
                'id' => 'base-idr',
                'currency_code' => 'IDR',
                'name' => 'Indonesian Rupiah',
                'symbol' => 'Rp',
                'decimal_places' => 0,
                'is_base' => true,
                'is_active' => true,
                'latest_rate_to_idr' => 1.0,
            ]);
        }

        return $list;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function upsertCurrency(string $tenantId, string $actorId, array $data): array
    {
        $code = strtoupper(trim((string) $data['currency_code']));
        $now = now();

        $existing = DB::table('tenant_currencies')
            ->where('tenant_id', $tenantId)
            ->where('currency_code', $code)
            ->first();

        if ($existing !== null) {
            DB::table('tenant_currencies')
                ->where('tenant_id', $tenantId)
                ->where('id', $existing->id)
                ->update([
                    'name' => trim((string) $data['name']),
                    'symbol' => trim((string) ($data['symbol'] ?? $code)),
                    'decimal_places' => (int) ($data['decimal_places'] ?? 2),
                    'is_active' => (bool) ($data['is_active'] ?? true),
                    'updated_at' => $now,
                ]);
            $id = (string) $existing->id;
        } else {
            $id = Uuid::v7()->toRfc4122();
            DB::table('tenant_currencies')->insert([
                'id' => $id,
                'tenant_id' => $tenantId,
                'currency_code' => $code,
                'name' => trim((string) $data['name']),
                'symbol' => trim((string) ($data['symbol'] ?? $code)),
                'decimal_places' => (int) ($data['decimal_places'] ?? 2),
                'is_base' => $code === 'IDR',
                'is_active' => (bool) ($data['is_active'] ?? true),
                'is_sample_data' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: null,
            actorId: $actorId,
            eventType: 'FINANCE_CURRENCY_UPSERTED',
            targetType: 'tenant_currencies',
            targetId: $id,
            auditMetadata: ['currency_code' => $code],
        );

        return [
            'id' => $id,
            'currency_code' => $code,
            'name' => trim((string) $data['name']),
            'symbol' => trim((string) ($data['symbol'] ?? $code)),
            'decimal_places' => (int) ($data['decimal_places'] ?? 2),
            'is_base' => $code === 'IDR',
            'is_active' => (bool) ($data['is_active'] ?? true),
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listExchangeRates(string $tenantId, ?string $fromCurrency = null, int $limit = 100): array
    {
        $query = DB::table('exchange_rates')
            ->where('tenant_id', $tenantId);

        if ($fromCurrency !== null && $fromCurrency !== '') {
            $query->where('from_currency', strtoupper(trim($fromCurrency)));
        }

        return $query
            ->orderByDesc('effective_date')
            ->orderByDesc('id')
            ->limit(max(1, min(200, $limit)))
            ->get()
            ->map(static fn (object $r): array => [
                'id' => (string) $r->id,
                'from_currency' => (string) $r->from_currency,
                'to_currency' => (string) $r->to_currency,
                'rate' => (float) $r->rate,
                'effective_date' => (string) $r->effective_date,
                'source' => (string) $r->source,
                'notes' => $r->notes !== null ? (string) $r->notes : null,
            ])
            ->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function upsertExchangeRate(string $tenantId, string $actorId, array $data): array
    {
        $from = strtoupper(trim((string) $data['from_currency']));
        $to = strtoupper(trim((string) ($data['to_currency'] ?? 'IDR')));
        $effectiveDate = (string) $data['effective_date'];
        $rate = round((float) $data['rate'], 6);
        $source = strtoupper((string) ($data['source'] ?? 'MANUAL'));
        $notes = isset($data['notes']) ? trim((string) $data['notes']) : null;
        $now = now();

        $existing = DB::table('exchange_rates')
            ->where('tenant_id', $tenantId)
            ->where('from_currency', $from)
            ->where('to_currency', $to)
            ->where('effective_date', $effectiveDate)
            ->first();

        if ($existing !== null) {
            DB::table('exchange_rates')
                ->where('tenant_id', $tenantId)
                ->where('id', $existing->id)
                ->update([
                    'rate' => number_format($rate, 6, '.', ''),
                    'source' => $source,
                    'notes' => $notes,
                    'created_by' => $actorId,
                    'updated_at' => $now,
                ]);
            $id = (string) $existing->id;
        } else {
            $id = Uuid::v7()->toRfc4122();
            DB::table('exchange_rates')->insert([
                'id' => $id,
                'tenant_id' => $tenantId,
                'from_currency' => $from,
                'to_currency' => $to,
                'rate' => number_format($rate, 6, '.', ''),
                'effective_date' => $effectiveDate,
                'source' => $source,
                'notes' => $notes,
                'created_by' => $actorId,
                'is_sample_data' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: null,
            actorId: $actorId,
            eventType: 'FINANCE_EXCHANGE_RATE_UPSERTED',
            targetType: 'exchange_rates',
            targetId: $id,
            auditMetadata: ['pair' => "{$from}/{$to}", 'rate' => $rate, 'effective_date' => $effectiveDate],
        );

        return [
            'id' => $id,
            'from_currency' => $from,
            'to_currency' => $to,
            'rate' => $rate,
            'effective_date' => $effectiveDate,
            'source' => $source,
            'notes' => $notes,
        ];
    }
}
