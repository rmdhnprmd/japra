<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Services\Finance\BiJisdorRateProvider;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Synchronizes the official Bank Indonesia JISDOR USD/IDR exchange rate into tenant exchange_rates.
 */
final class SyncBiJisdorRatesAction
{
    public function __construct(
        private readonly BiJisdorRateProvider $provider,
        private readonly ManageExchangeRateAction $exchangeRateAction,
        private readonly ManageCurrencyAndRateAction $currencyAction,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, data: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function execute(string $tenantId, string $actorId, ?string $targetDate = null): array
    {
        $usd = DB::table('tenant_currencies')
            ->where('tenant_id', $tenantId)
            ->where('currency_code', 'USD')
            ->first();

        if ($usd !== null && ! (bool) $usd->is_active) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'CURRENCY_INACTIVE',
                'message' => 'USD currency is inactive. Reactivate USD before syncing BI JISDOR rates.',
            ];
        }

        $fetched = $this->provider->fetchLatestRate($targetDate);
        if (! $fetched['ok']) {
            return [
                'ok' => false,
                'status' => Response::HTTP_BAD_GATEWAY,
                'error' => $fetched['error'],
                'message' => $fetched['message'],
            ];
        }

        if ($usd === null) {
            $this->currencyAction->upsertCurrency($tenantId, $actorId, [
                'currency_code' => 'USD',
                'name' => 'US Dollar',
                'symbol' => '$',
                'decimal_places' => 2,
                'is_active' => true,
            ]);
        }

        $saved = $this->exchangeRateAction->upsertExchangeRate($tenantId, $actorId, [
            'from_currency' => 'USD',
            'to_currency' => 'IDR',
            'rate' => $fetched['rate'],
            'effective_date' => $fetched['effective_date'],
            'source' => 'BI_JISDOR',
            'notes' => 'Synced from Bank Indonesia JISDOR reference rate.',
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: null,
            actorId: $actorId,
            eventType: 'FINANCE_BI_JISDOR_SYNCED',
            targetType: 'exchange_rates',
            targetId: (string) $saved['id'],
            auditMetadata: [
                'pair' => 'USD/IDR',
                'rate' => $fetched['rate'],
                'effective_date' => $fetched['effective_date'],
            ],
        );

        return [
            'ok' => true,
            'data' => [
                'synced_count' => 1,
                'provider' => 'BI_JISDOR',
                'currency_code' => 'USD',
                'effective_date' => $fetched['effective_date'],
                'rate' => $fetched['rate'],
                'record' => $saved,
            ],
        ];
    }
}
