<?php

declare(strict_types=1);

namespace App\Services\Finance;

use App\Models\JournalEntry;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

/**
 * Handles PSAK 10 / IAS 21 FX journal posting for realized settlements and period-end unrealized revaluation.
 */
final class FxAccountingService
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
    ) {}

    public function resolveLatestRate(string $tenantId, string $fromCurrency, string $toCurrency = 'IDR', ?string $asOfDate = null): ?float
    {
        $from = strtoupper(trim($fromCurrency));
        $to = strtoupper(trim($toCurrency));

        if ($from === $to) {
            return 1.0;
        }

        $query = DB::table('exchange_rates')
            ->where('tenant_id', $tenantId)
            ->where('from_currency', $from)
            ->where('to_currency', $to);

        if ($asOfDate !== null && $asOfDate !== '') {
            $query->where('effective_date', '<=', $asOfDate);
        }

        $direct = $query->orderByDesc('effective_date')->orderByDesc('id')->value('rate');
        if ($direct !== null && (float) $direct > 0) {
            return (float) $direct;
        }

        $invQuery = DB::table('exchange_rates')
            ->where('tenant_id', $tenantId)
            ->where('from_currency', $to)
            ->where('to_currency', $from);

        if ($asOfDate !== null && $asOfDate !== '') {
            $invQuery->where('effective_date', '<=', $asOfDate);
        }

        $inverse = $invQuery->orderByDesc('effective_date')->orderByDesc('id')->value('rate');
        if ($inverse !== null && (float) $inverse > 0) {
            return round(1.0 / (float) $inverse, 6);
        }

        return null;
    }

    /**
     * Posts realized FX settlement journal for AR or AP foreign currency exposure.
     */
    public function postRealizedSettlement(
        string $tenantId,
        string $branchId,
        string $actorId,
        string $fxTransactionId,
        string $direction,
        string $referenceCode,
        string $currencyCode,
        float $foreignAmount,
        float $bookingBaseAmount,
        float $settlementBaseAmount,
        float $settlementRate,
        CarbonInterface $postingDate,
        ?string $idempotencyKey = null,
    ): JournalEntry {
        $dir = strtoupper($direction);
        $lines = [];

        if ($dir === 'AR') {
            $gainLoss = round($settlementBaseAmount - $bookingBaseAmount, 4);
            $lines[] = [
                'coa_code' => SystemCoaCatalog::BANK,
                'debit' => $settlementBaseAmount,
                'memo' => sprintf('FX AR settlement %s (%.2f %s @ %.4f)', $referenceCode, $foreignAmount, $currencyCode, $settlementRate),
            ];
            $lines[] = [
                'coa_code' => SystemCoaCatalog::AR,
                'credit' => $bookingBaseAmount,
                'memo' => sprintf('Clear AR %s at booking base', $referenceCode),
            ];
            if ($gainLoss > 0.0001) {
                $lines[] = [
                    'coa_code' => SystemCoaCatalog::FX_GAIN,
                    'credit' => $gainLoss,
                    'memo' => sprintf('Realized FX gain on AR %s', $referenceCode),
                ];
            } elseif ($gainLoss < -0.0001) {
                $lines[] = [
                    'coa_code' => SystemCoaCatalog::FX_LOSS,
                    'debit' => abs($gainLoss),
                    'memo' => sprintf('Realized FX loss on AR %s', $referenceCode),
                ];
            }
        } else {
            $gainLoss = round($bookingBaseAmount - $settlementBaseAmount, 4);
            $lines[] = [
                'coa_code' => SystemCoaCatalog::AP,
                'debit' => $bookingBaseAmount,
                'memo' => sprintf('Clear AP %s at booking base', $referenceCode),
            ];
            $lines[] = [
                'coa_code' => SystemCoaCatalog::BANK,
                'credit' => $settlementBaseAmount,
                'memo' => sprintf('FX AP settlement %s (%.2f %s @ %.4f)', $referenceCode, $foreignAmount, $currencyCode, $settlementRate),
            ];
            if ($gainLoss > 0.0001) {
                $lines[] = [
                    'coa_code' => SystemCoaCatalog::FX_GAIN,
                    'credit' => $gainLoss,
                    'memo' => sprintf('Realized FX gain on AP %s', $referenceCode),
                ];
            } elseif ($gainLoss < -0.0001) {
                $lines[] = [
                    'coa_code' => SystemCoaCatalog::FX_LOSS,
                    'debit' => abs($gainLoss),
                    'memo' => sprintf('Realized FX loss on AP %s', $referenceCode),
                ];
            }
        }

        return $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            sourceType: 'FX_SETTLEMENT',
            sourceId: $fxTransactionId,
            description: sprintf('FX %s Settlement %s (%s)', $dir, $referenceCode, $currencyCode),
            lines: $lines,
            postingDate: $postingDate,
            idempotencyKey: $idempotencyKey,
            currencyCode: $currencyCode,
            exchangeRate: $settlementRate,
        );
    }

    /**
     * Posts period-end unrealized FX revaluation journal for open AR/AP positions.
     */
    public function postUnrealizedRevaluation(
        string $tenantId,
        string $branchId,
        string $actorId,
        string $runId,
        string $currencyCode,
        float $closingRate,
        float $arUnrealizedDelta,
        float $apUnrealizedDelta,
        CarbonInterface $asOfDate,
        ?string $idempotencyKey = null,
    ): ?JournalEntry {
        $lines = [];

        if ($arUnrealizedDelta > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::AR, 'debit' => $arUnrealizedDelta, 'memo' => "Unrealized FX gain reval AR ({$currencyCode})"];
            $lines[] = ['coa_code' => SystemCoaCatalog::FX_GAIN, 'credit' => $arUnrealizedDelta, 'memo' => "Unrealized FX gain reval AR ({$currencyCode})"];
        } elseif ($arUnrealizedDelta < -0.0001) {
            $loss = abs($arUnrealizedDelta);
            $lines[] = ['coa_code' => SystemCoaCatalog::FX_LOSS, 'debit' => $loss, 'memo' => "Unrealized FX loss reval AR ({$currencyCode})"];
            $lines[] = ['coa_code' => SystemCoaCatalog::AR, 'credit' => $loss, 'memo' => "Unrealized FX loss reval AR ({$currencyCode})"];
        }

        if ($apUnrealizedDelta > 0.0001) {
            $lines[] = ['coa_code' => SystemCoaCatalog::AP, 'debit' => $apUnrealizedDelta, 'memo' => "Unrealized FX gain reval AP ({$currencyCode})"];
            $lines[] = ['coa_code' => SystemCoaCatalog::FX_GAIN, 'credit' => $apUnrealizedDelta, 'memo' => "Unrealized FX gain reval AP ({$currencyCode})"];
        } elseif ($apUnrealizedDelta < -0.0001) {
            $loss = abs($apUnrealizedDelta);
            $lines[] = ['coa_code' => SystemCoaCatalog::FX_LOSS, 'debit' => $loss, 'memo' => "Unrealized FX loss reval AP ({$currencyCode})"];
            $lines[] = ['coa_code' => SystemCoaCatalog::AP, 'credit' => $loss, 'memo' => "Unrealized FX loss reval AP ({$currencyCode})"];
        }

        if ($lines === []) {
            return null;
        }

        return $this->ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actorId,
            sourceType: 'FX_REVALUATION',
            sourceId: $runId,
            description: sprintf('Period-End FX Revaluation %s @ %.4f (%s)', $currencyCode, $closingRate, $asOfDate->toDateString()),
            lines: $lines,
            postingDate: $asOfDate,
            idempotencyKey: $idempotencyKey,
            currencyCode: $currencyCode,
            exchangeRate: $closingRate,
        );
    }
}
