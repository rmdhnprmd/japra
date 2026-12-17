<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages tenant currencies, currency lifecycle status, and overview summaries,
 * delegating dated exchange-rate CRUD to ManageExchangeRateAction.
 */
final class ManageCurrencyAndRateAction
{
    private readonly ManageExchangeRateAction $exchangeRateAction;

    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
        ?ManageExchangeRateAction $exchangeRateAction = null,
    ) {
        $this->exchangeRateAction = $exchangeRateAction ?? new ManageExchangeRateAction($auditLogger);
    }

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
    public function upsertCurrency(string $tenantId, ?string $actorId, array $data): array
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
     * @param  array<string, mixed>  $data
     * @return array{ok: true, data: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateCurrency(string $tenantId, string $actorId, string $currencyId, array $data): array
    {
        $row = DB::table('tenant_currencies')
            ->where('tenant_id', $tenantId)
            ->where('id', $currencyId)
            ->first();

        if ($row === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'CURRENCY_NOT_FOUND',
                'message' => 'Currency record not found.',
            ];
        }

        $code = strtoupper(trim((string) $row->currency_code));
        $name = trim((string) $data['name']);
        $symbol = array_key_exists('symbol', $data) && trim((string) ($data['symbol'] ?? '')) !== ''
            ? trim((string) $data['symbol'])
            : ((string) $row->symbol ?: $code);
        $decimalPlaces = array_key_exists('decimal_places', $data)
            ? (int) $data['decimal_places']
            : (int) $row->decimal_places;

        DB::table('tenant_currencies')
            ->where('tenant_id', $tenantId)
            ->where('id', $row->id)
            ->update([
                'name' => $name,
                'symbol' => $symbol,
                'decimal_places' => $decimalPlaces,
                'updated_at' => now(),
            ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: null,
            actorId: $actorId,
            eventType: 'FINANCE_CURRENCY_UPDATED',
            targetType: 'tenant_currencies',
            targetId: (string) $row->id,
            auditMetadata: ['currency_code' => $code, 'name' => $name, 'symbol' => $symbol],
        );

        return [
            'ok' => true,
            'data' => [
                'id' => (string) $row->id,
                'currency_code' => $code,
                'name' => $name,
                'symbol' => $symbol,
                'decimal_places' => $decimalPlaces,
                'is_base' => (bool) $row->is_base,
                'is_active' => (bool) $row->is_active,
            ],
        ];
    }

    /**
     * @return array{ok: true, data: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateCurrencyStatus(string $tenantId, string $actorId, string $currencyId, bool $isActive): array
    {
        $row = DB::table('tenant_currencies')
            ->where('tenant_id', $tenantId)
            ->where('id', $currencyId)
            ->first();

        if ($row === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_NOT_FOUND,
                'error' => 'CURRENCY_NOT_FOUND',
                'message' => 'Currency record not found.',
            ];
        }

        $code = strtoupper(trim((string) $row->currency_code));
        if (((bool) $row->is_base || $code === 'IDR') && ! $isActive) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'BASE_CURRENCY_LOCKED',
                'message' => 'Base currency IDR cannot be deactivated.',
            ];
        }

        if (! $isActive) {
            $hasOpenFx = DB::table('fx_transactions')
                ->where('tenant_id', $tenantId)
                ->where('currency_code', $code)
                ->where('status', 'OPEN')
                ->exists();

            if ($hasOpenFx) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'CURRENCY_HAS_OPEN_FX_POSITIONS',
                    'message' => "Currency {$code} still has open FX positions and cannot be deactivated.",
                ];
            }
        }

        DB::table('tenant_currencies')
            ->where('tenant_id', $tenantId)
            ->where('id', $row->id)
            ->update([
                'is_active' => $isActive,
                'updated_at' => now(),
            ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: null,
            actorId: $actorId,
            eventType: 'FINANCE_CURRENCY_STATUS_UPDATED',
            targetType: 'tenant_currencies',
            targetId: (string) $row->id,
            auditMetadata: ['currency_code' => $code, 'is_active' => $isActive],
        );

        return [
            'ok' => true,
            'data' => [
                'id' => (string) $row->id,
                'currency_code' => $code,
                'name' => (string) $row->name,
                'symbol' => (string) $row->symbol,
                'decimal_places' => (int) $row->decimal_places,
                'is_base' => (bool) $row->is_base,
                'is_active' => $isActive,
            ],
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listExchangeRates(string $tenantId, ?string $fromCurrency = null, int $limit = 100): array
    {
        return $this->exchangeRateAction->listExchangeRates($tenantId, $fromCurrency, $limit);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function upsertExchangeRate(string $tenantId, string $actorId, array $data): array
    {
        return $this->exchangeRateAction->upsertExchangeRate($tenantId, $actorId, $data);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, data: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateExchangeRate(string $tenantId, string $actorId, string $rateId, array $data): array
    {
        return $this->exchangeRateAction->updateExchangeRate($tenantId, $actorId, $rateId, $data);
    }

    /**
     * @return array{ok: true, deleted_id: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function deleteExchangeRate(string $tenantId, string $actorId, string $rateId): array
    {
        return $this->exchangeRateAction->deleteExchangeRate($tenantId, $actorId, $rateId);
    }
}
