<?php

declare(strict_types=1);

namespace App\Services\Accounting;

/**
 * Pure classification and cash-delta allocation helpers for Direct Cash Flow reporting
 * (Operating, Investing, and Financing activities).
 */
final class CashFlowClassifier
{
    public const CATEGORY_OPERATING = 'OPERATING';

    public const CATEGORY_INVESTING = 'INVESTING';

    public const CATEGORY_FINANCING = 'FINANCING';

    /**
     * @param  list<string>  $cashBankCoaCodes
     */
    public function isCashEquivalentCode(string $code, array $cashBankCoaCodes = []): bool
    {
        $normalized = strtoupper(trim($code));
        if ($normalized === '') {
            return false;
        }

        if (in_array($normalized, $cashBankCoaCodes, true)) {
            return true;
        }

        return str_starts_with($normalized, '110') || str_starts_with($normalized, '111');
    }

    /**
     * Maps a non-cash counterpart COA to Operating, Investing, or Financing cash activity.
     */
    public function classifyCounterpart(string $code, string $accountType): string
    {
        $normalizedCode = strtoupper(trim($code));
        $normalizedType = strtoupper(trim($accountType));

        if (
            in_array($normalizedCode, [SystemCoaCatalog::ASSET_DISPOSAL_GAIN, SystemCoaCatalog::ASSET_DISPOSAL_LOSS], true)
            || str_starts_with($normalizedCode, '15')
            || str_starts_with($normalizedCode, '16')
            || str_starts_with($normalizedCode, '17')
            || str_starts_with($normalizedCode, '18')
            || str_starts_with($normalizedCode, '19')
        ) {
            return self::CATEGORY_INVESTING;
        }

        if (
            $normalizedType === 'EQUITY'
            || str_starts_with($normalizedCode, '22')
            || str_starts_with($normalizedCode, '23')
            || str_starts_with($normalizedCode, '24')
            || str_starts_with($normalizedCode, '25')
        ) {
            return self::CATEGORY_FINANCING;
        }

        return self::CATEGORY_OPERATING;
    }

    /**
     * Given all GL lines of a single posted journal entry, computes the net cash impact
     * and allocates it across non-cash counterpart lines (or returns [] for pure cash transfers).
     *
     * @param  list<array{
     *   coa_id: string,
     *   code: string,
     *   name: string,
     *   account_type: string,
     *   is_interbranch_clearing?: bool,
     *   debit: float,
     *   credit: float
     * }>  $lines
     * @param  list<string>  $cashBankCoaIds
     * @param  list<string>  $cashBankCoaCodes
     * @return list<array{
     *   category: string,
     *   coa_id: string,
     *   code: string,
     *   name: string,
     *   account_type: string,
     *   amount: float
     * }>
     */
    public function classifyJournalEntryLines(
        array $lines,
        array $cashBankCoaIds = [],
        array $cashBankCoaCodes = [],
        bool $eliminateInterbranch = false,
    ): array {
        $cashCoaIdSet = array_flip($cashBankCoaIds);
        $netCashDelta = 0.0;
        $counterparts = [];

        foreach ($lines as $line) {
            $coaId = (string) $line['coa_id'];
            $code = (string) $line['code'];
            $debit = (float) $line['debit'];
            $credit = (float) $line['credit'];

            if (isset($cashCoaIdSet[$coaId]) || $this->isCashEquivalentCode($code, $cashBankCoaCodes)) {
                $netCashDelta += ($debit - $credit);

                continue;
            }

            if ($eliminateInterbranch && ! empty($line['is_interbranch_clearing'])) {
                continue;
            }

            $counterparts[] = $line;
        }

        $netCashDelta = round($netCashDelta, 4);
        if (abs($netCashDelta) < 0.0001 || $counterparts === []) {
            return [];
        }

        // Preferred weights align with the sign of netCashDelta (inflows -> credits on counterparts,
        // outflows -> debits on counterparts); fall back to absolute line size if opposite signs cancel.
        $signedWeights = [];
        $absWeights = [];
        $signedWeightTotal = 0.0;
        $absWeightTotal = 0.0;

        foreach ($counterparts as $idx => $line) {
            $oppositeFlow = (float) $line['credit'] - (float) $line['debit'];
            $signedWeights[$idx] = ($oppositeFlow * $netCashDelta) > 0 ? abs($oppositeFlow) : 0.0;
            $absWeights[$idx] = abs($oppositeFlow) > 0.0001
                ? abs($oppositeFlow)
                : ((float) $line['debit'] + (float) $line['credit']);

            $signedWeightTotal += $signedWeights[$idx];
            $absWeightTotal += $absWeights[$idx];
        }

        $useSigned = $signedWeightTotal > 0.0001;
        $weights = $useSigned ? $signedWeights : $absWeights;
        $totalWeight = $useSigned ? $signedWeightTotal : $absWeightTotal;

        $allocations = [];
        $allocatedSum = 0.0;
        $lastIdx = count($counterparts) - 1;

        foreach ($counterparts as $idx => $line) {
            if ($idx === $lastIdx) {
                $amount = round($netCashDelta - $allocatedSum, 4);
            } elseif ($totalWeight > 0.0001) {
                $amount = round($netCashDelta * ($weights[$idx] / $totalWeight), 4);
                $allocatedSum += $amount;
            } else {
                $amount = round($netCashDelta / count($counterparts), 4);
                $allocatedSum += $amount;
            }

            if (abs($amount) < 0.0001 && count($counterparts) > 1) {
                continue;
            }

            $allocations[] = [
                'category' => $this->classifyCounterpart((string) $line['code'], (string) $line['account_type']),
                'coa_id' => (string) $line['coa_id'],
                'code' => (string) $line['code'],
                'name' => (string) $line['name'],
                'account_type' => (string) $line['account_type'],
                'amount' => $amount,
            ];
        }

        return $allocations;
    }
}
