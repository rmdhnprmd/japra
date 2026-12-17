<?php

declare(strict_types=1);

namespace App\Services\Finance;

use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Resolves transaction currency code & exchange rate to functional IDR using
 * controlled overrides, tenant exchange_rates table, or live BI JISDOR fallback for USD.
 */
final class TransactionCurrencyResolver
{
    public function __construct(
        private readonly FxAccountingService $fxAccounting,
        private readonly BiJisdorRateProvider $jisdorProvider,
    ) {}

    /**
     * @return array{ok: true, currency_code: string, exchange_rate: float, source: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function resolve(
        string $tenantId,
        ?string $currencyCode = null,
        ?string $transactionDate = null,
        ?float $overrideRate = null,
        bool $persistFetchedRate = true,
    ): array {
        $code = strtoupper(trim((string) ($currencyCode ?: 'IDR')));
        if (strlen($code) !== 3) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_CURRENCY_CODE',
                'message' => 'Currency code must be a valid 3-letter ISO code.',
            ];
        }

        if ($code === 'IDR') {
            return [
                'ok' => true,
                'currency_code' => 'IDR',
                'exchange_rate' => 1.0,
                'source' => 'BASE',
            ];
        }

        if ($overrideRate !== null && $overrideRate > 0.0) {
            return [
                'ok' => true,
                'currency_code' => $code,
                'exchange_rate' => round($overrideRate, 6),
                'source' => 'OVERRIDE',
            ];
        }

        $effectiveDate = $transactionDate !== null && trim($transactionDate) !== ''
            ? substr(trim($transactionDate), 0, 10)
            : now('Asia/Jakarta')->toDateString();

        $storedRate = $this->fxAccounting->resolveLatestRate($tenantId, $code, 'IDR', $effectiveDate);
        if ($storedRate !== null && $storedRate > 0.0) {
            return [
                'ok' => true,
                'currency_code' => $code,
                'exchange_rate' => round($storedRate, 6),
                'source' => 'EXCHANGE_RATES_TABLE',
            ];
        }

        if ($code === 'USD') {
            $fetched = $this->jisdorProvider->fetchLatestRate($effectiveDate);
            if ($fetched['ok']) {
                $rate = round((float) $fetched['rate'], 6);
                $rateDate = $fetched['effective_date'];

                if ($persistFetchedRate) {
                    DB::table('exchange_rates')->upsert([
                        [
                            'id' => Uuid::v7()->toRfc4122(),
                            'tenant_id' => $tenantId,
                            'from_currency' => 'USD',
                            'to_currency' => 'IDR',
                            'rate' => number_format($rate, 6, '.', ''),
                            'effective_date' => $rateDate,
                            'source' => 'BI_JISDOR',
                            'notes' => 'Auto-fetched BI JISDOR rate during transaction entry',
                        ],
                    ], ['tenant_id', 'from_currency', 'to_currency', 'effective_date'], ['rate', 'source', 'notes']);
                }

                return [
                    'ok' => true,
                    'currency_code' => 'USD',
                    'exchange_rate' => $rate,
                    'source' => 'BI_JISDOR',
                ];
            }
        }

        return [
            'ok' => false,
            'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
            'error' => 'EXCHANGE_RATE_NOT_FOUND',
            'message' => "No active exchange rate found for {$code}/IDR on or before {$effectiveDate}. Please sync BI JISDOR or enter an override rate.",
        ];
    }
}
