<?php

declare(strict_types=1);

namespace App\Services\Hr;

use App\Models\Employee;
use App\Models\TaxTerBracket;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * PP 58/2023 & PMK 168/2023 PPh 21 Calculation Engine:
 * - Months Jan-Nov: Monthly TER Category A/B/C lookup (including combined monthly+THR in same tax period)
 * - Supports GROSS (employee-borne), NETT (employer-borne without gross-up), and GROSS_UP (convergent tax allowance)
 * - Month Dec or employee resignation month: Annual Pasal 17 UU HPP reconciliation minus Jan-Nov paid PPh 21
 */
final class Pph21TerCalculator
{
    /** @var array<string, list<array{bracket_order: int, min_gross: float, max_gross: float|null, rate_percent: float}>>|null */
    private ?array $bracketCache = null;

    public function lookupTerRatePercent(string $terCategory, float $monthlyTaxableGross): float
    {
        if ($monthlyTaxableGross <= 0.0) {
            return 0.0;
        }

        $brackets = $this->getBracketsForCategory($terCategory);
        foreach ($brackets as $bracket) {
            if ($bracket['max_gross'] === null || $monthlyTaxableGross <= $bracket['max_gross']) {
                return (float) $bracket['rate_percent'];
            }
        }

        return 34.0;
    }

    /**
     * Computes progressive annual tax per UU HPP Pasal 17 (5% / 15% / 25% / 30% / 35%).
     *
     * @return array{pkp: float, annual_tax: float, tiers: list<array{bracket: string, taxable_amount: float, rate_percent: float, tax: float}>}
     */
    public function calculatePasal17Progressive(float $annualNetIncome, string $ptkpStatus): array
    {
        $ptkp = (float) Pph21TerCatalog::resolveAnnualPtkp($ptkpStatus);
        $rawPkp = max(0.0, $annualNetIncome - $ptkp);
        // UU PPh Pasal 17(4): PKP rounded down to nearest Rp 1.000
        $pkp = floor($rawPkp / 1000.0) * 1000.0;

        $remaining = $pkp;
        $prevLimit = 0.0;
        $totalTax = 0.0;
        $tiers = [];

        foreach (Pph21TerCatalog::PASAL_17_BRACKETS as $bracket) {
            if ($remaining <= 0.0) {
                break;
            }

            $limit = $bracket['limit'];
            $rate = $bracket['rate'];
            $width = $limit !== null ? ($limit - $prevLimit) : $remaining;
            $slice = min($remaining, $width);
            $tierTax = round($slice * $rate, 0);

            $tiers[] = [
                'bracket' => $limit !== null
                    ? sprintf('Rp %s - Rp %s', number_format($prevLimit, 0, ',', '.'), number_format($limit, 0, ',', '.'))
                    : sprintf('> Rp %s', number_format($prevLimit, 0, ',', '.')),
                'taxable_amount' => $slice,
                'rate_percent' => round($rate * 100, 2),
                'tax' => $tierTax,
            ];

            $totalTax += $tierTax;
            $remaining -= $slice;
            if ($limit !== null) {
                $prevLimit = $limit;
            }
        }

        return [
            'pkp' => $pkp,
            'annual_tax' => round($totalTax, 0),
            'tiers' => $tiers,
        ];
    }

    /**
     * Computes PPh 21 for a single employee payroll line.
     *
     * @param  array{
     *   period_year_month: string,
     *   pph21_mode: string,
     *   cash_taxable_gross: float,
     *   bpjs_taxable_employer_benefit: float,
     *   current_jht_jp_employee: float,
     *   force_annual_reconciliation?: bool,
     *   same_month_prior_gross?: float,
     *   same_month_prior_pph21?: float,
     *   ytd_prior_gross?: float,
     *   ytd_prior_jht_jp_employee?: float,
     *   ytd_prior_pph21_paid?: float,
     *   months_worked_in_year?: int
     * }  $params
     * @return array<string, mixed>
     */
    public function calculate(string $tenantId, Employee $employee, array $params): array
    {
        $periodYm = (string) $params['period_year_month'];
        $month = (int) substr($periodYm, 5, 2);
        $year = (int) substr($periodYm, 0, 4);

        $mode = $this->normalizeMode((string) ($params['pph21_mode'] ?? 'GROSS'));
        $ptkpStatus = strtoupper((string) ($employee->ptkp_status ?: 'TK/0'));
        $terCategory = Pph21TerCatalog::resolveCategory($ptkpStatus);

        $cashGross = max(0.0, round((float) ($params['cash_taxable_gross'] ?? 0.0), 4));
        $bpjsBenefit = max(0.0, round((float) ($params['bpjs_taxable_employer_benefit'] ?? 0.0), 4));
        $currentBaseTaxableGross = round($cashGross + $bpjsBenefit, 4);
        $currentJhtJpEmp = max(0.0, round((float) ($params['current_jht_jp_employee'] ?? 0.0), 4));

        $isResignMonth = $this->isResignMonth($employee, $periodYm);
        $isAnnualReconciliation = (bool) ($params['force_annual_reconciliation'] ?? false)
            || $month === 12
            || $isResignMonth;

        if ($isAnnualReconciliation) {
            return $this->computeAnnualReconciliation(
                tenantId: $tenantId,
                employee: $employee,
                year: $year,
                periodYm: $periodYm,
                mode: $mode,
                ptkpStatus: $ptkpStatus,
                terCategory: $terCategory,
                currentBaseTaxableGross: $currentBaseTaxableGross,
                currentJhtJpEmp: $currentJhtJpEmp,
                isResignMonth: $isResignMonth,
                params: $params,
            );
        }

        // Jan-Nov: Combine with any prior payroll run (e.g. MONTHLY + THR) in the SAME period_year_month per PMK 168/2023
        $sameMonthPrior = array_key_exists('same_month_prior_gross', $params)
            ? [
                'gross' => (float) $params['same_month_prior_gross'],
                'pph21' => (float) ($params['same_month_prior_pph21'] ?? 0.0),
            ]
            : $this->fetchSameMonthPriorTotals($tenantId, $employee->id, $periodYm);

        $priorMonthGross = max(0.0, round($sameMonthPrior['gross'], 4));
        $priorMonthPph21 = round($sameMonthPrior['pph21'], 4);
        $combinedBaseGross = round($priorMonthGross + $currentBaseTaxableGross, 4);

        $grossUpAllowance = 0.0;
        if ($mode === 'GROSS_UP') {
            $solved = $this->solveTerGrossUp($terCategory, $combinedBaseGross, $priorMonthPph21);
            $grossUpAllowance = $solved['allowance'];
            $combinedTaxableGross = round($combinedBaseGross + $grossUpAllowance, 4);
            $terRatePercent = $solved['rate_percent'];
            $combinedPeriodTax = $solved['combined_tax'];
            $pph21Due = $solved['current_tax'];
        } else {
            $combinedTaxableGross = $combinedBaseGross;
            $terRatePercent = $this->lookupTerRatePercent($terCategory, $combinedTaxableGross);
            $combinedPeriodTax = round($combinedTaxableGross * ($terRatePercent / 100.0), 0);
            $pph21Due = max(0.0, round($combinedPeriodTax - $priorMonthPph21, 0));
        }

        $currentTaxableGross = round($currentBaseTaxableGross + $grossUpAllowance, 4);
        $pph21Employee = $pph21Due;
        $pph21EmployerBorne = $mode === 'NETT' ? $pph21Due : 0.0;

        return [
            'pph21_mode' => $mode,
            'pph21_calculation_method' => 'TER_MONTHLY',
            'pph21_ter_category' => $terCategory,
            'pph21_ter_rate_percent' => $terRatePercent,
            'pph21_gross_up_allowance' => $grossUpAllowance,
            'pph21_employer_borne' => $pph21EmployerBorne,
            'pph21_taxable_gross' => $currentTaxableGross,
            'pph21_employee' => $pph21Employee,
            'pph21_annual_reconciliation_adjustment' => 0.0,
            'is_year_end_reconciliation' => false,
            'breakdown' => [
                'regulation' => Pph21TerCatalog::REGULATION_REF,
                'method' => 'TER_MONTHLY',
                'tax_treatment' => $mode,
                'ptkp_status' => $ptkpStatus,
                'ptkp_annual' => Pph21TerCatalog::resolveAnnualPtkp($ptkpStatus),
                'ter_category' => $terCategory,
                'ter_rate_percent' => $terRatePercent,
                'cash_taxable_gross' => $cashGross,
                'bpjs_taxable_employer_benefit' => $bpjsBenefit,
                'same_month_prior_gross' => $priorMonthGross,
                'same_month_prior_pph21' => $priorMonthPph21,
                'combined_period_taxable_gross' => $combinedTaxableGross,
                'combined_period_pph21_total' => $combinedPeriodTax,
                'gross_up_allowance' => $grossUpAllowance,
                'pph21_due' => $pph21Due,
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $params
     * @return array<string, mixed>
     */
    private function computeAnnualReconciliation(
        string $tenantId,
        Employee $employee,
        int $year,
        string $periodYm,
        string $mode,
        string $ptkpStatus,
        string $terCategory,
        float $currentBaseTaxableGross,
        float $currentJhtJpEmp,
        bool $isResignMonth,
        array $params,
    ): array {
        $ytd = array_key_exists('ytd_prior_gross', $params)
            ? [
                'gross' => (float) $params['ytd_prior_gross'],
                'jht_jp_employee' => (float) ($params['ytd_prior_jht_jp_employee'] ?? 0.0),
                'pph21_paid' => (float) ($params['ytd_prior_pph21_paid'] ?? 0.0),
                'months_count' => (int) ($params['months_worked_in_year'] ?? $this->resolveMonthsWorkedInYear($employee, $year, $periodYm)),
            ]
            : $this->fetchYtdPriorTotals($tenantId, $employee, $year, $periodYm);

        $priorGross = max(0.0, round($ytd['gross'], 4));
        $priorJhtJp = max(0.0, round($ytd['jht_jp_employee'], 4));
        $priorPph21Paid = round($ytd['pph21_paid'], 4);
        $monthsWorked = max(1, min(12, (int) ($params['months_worked_in_year'] ?? $ytd['months_count'])));

        $maxBiayaJabatan = 500_000.0 * $monthsWorked;

        $evaluateAnnual = function (float $allowance) use (
            $priorGross,
            $currentBaseTaxableGross,
            $priorJhtJp,
            $currentJhtJpEmp,
            $maxBiayaJabatan,
            $ptkpStatus,
            $priorPph21Paid,
        ): array {
            $annualGross = round($priorGross + $currentBaseTaxableGross + $allowance, 4);
            $biayaJabatan = min(round($annualGross * 0.05, 0), $maxBiayaJabatan);
            $annualJhtJp = round($priorJhtJp + $currentJhtJpEmp, 4);
            $annualNet = max(0.0, round($annualGross - $biayaJabatan - $annualJhtJp, 4));
            $pasal17 = $this->calculatePasal17Progressive($annualNet, $ptkpStatus);
            $decemberTax = round($pasal17['annual_tax'] - $priorPph21Paid, 0);

            return [
                'annual_gross' => $annualGross,
                'biaya_jabatan' => $biayaJabatan,
                'annual_jht_jp' => $annualJhtJp,
                'annual_net' => $annualNet,
                'pkp' => $pasal17['pkp'],
                'annual_tax' => $pasal17['annual_tax'],
                'tiers' => $pasal17['tiers'],
                'december_tax' => $decemberTax,
            ];
        };

        $grossUpAllowance = 0.0;
        if ($mode === 'GROSS_UP') {
            $guess = 0.0;
            for ($i = 0; $i < 40; $i++) {
                $eval = $evaluateAnnual($guess);
                $next = max(0.0, (float) $eval['december_tax']);
                if (abs($next - $guess) < 1.0) {
                    $guess = round($next, 0);
                    break;
                }
                $guess = round(($guess * 0.3) + ($next * 0.7), 0);
            }
            // Final integer fine-tune to verify fixed-point
            $bestDiff = PHP_FLOAT_MAX;
            $bestAllowance = $guess;
            for ($delta = -5; $delta <= 5; $delta++) {
                $cand = max(0.0, $guess + $delta);
                $eval = $evaluateAnnual($cand);
                $diff = abs(max(0.0, (float) $eval['december_tax']) - $cand);
                if ($diff < $bestDiff) {
                    $bestDiff = $diff;
                    $bestAllowance = $cand;
                }
            }
            $grossUpAllowance = $bestAllowance;
        }

        $final = $evaluateAnnual($grossUpAllowance);
        $pph21Due = (float) $final['december_tax'];
        $currentTaxableGross = round($currentBaseTaxableGross + $grossUpAllowance, 4);

        // Compare what TER alone would have charged on this month for audit transparency
        $terRefRate = $this->lookupTerRatePercent($terCategory, $currentTaxableGross);
        $pph21EmployerBorne = $mode === 'NETT' ? max(0.0, $pph21Due) : 0.0;

        return [
            'pph21_mode' => $mode,
            'pph21_calculation_method' => 'PASAL_17_ANNUAL',
            'pph21_ter_category' => $terCategory,
            'pph21_ter_rate_percent' => $terRefRate,
            'pph21_gross_up_allowance' => $grossUpAllowance,
            'pph21_employer_borne' => $pph21EmployerBorne,
            'pph21_taxable_gross' => $currentTaxableGross,
            'pph21_employee' => $pph21Due,
            'pph21_annual_reconciliation_adjustment' => $pph21Due,
            'is_year_end_reconciliation' => true,
            'breakdown' => [
                'regulation' => Pph21TerCatalog::REGULATION_REF.' / UU-HPP-Pasal-17',
                'method' => 'PASAL_17_ANNUAL',
                'reason' => $isResignMonth ? 'EMPLOYEE_RESIGNATION' : 'DECEMBER_YEAR_END',
                'tax_treatment' => $mode,
                'ptkp_status' => $ptkpStatus,
                'ptkp_annual' => Pph21TerCatalog::resolveAnnualPtkp($ptkpStatus),
                'months_worked_in_year' => $monthsWorked,
                'ytd_prior_gross' => $priorGross,
                'current_month_taxable_gross' => $currentTaxableGross,
                'annual_gross' => $final['annual_gross'],
                'biaya_jabatan' => $final['biaya_jabatan'],
                'biaya_jabatan_cap' => $maxBiayaJabatan,
                'annual_jht_jp_employee' => $final['annual_jht_jp'],
                'annual_net_income' => $final['annual_net'],
                'pkp' => $final['pkp'],
                'annual_pph21_pasal17' => $final['annual_tax'],
                'ytd_prior_pph21_paid' => $priorPph21Paid,
                'december_reconciliation_tax' => $pph21Due,
                'pasal17_tiers' => $final['tiers'],
                'gross_up_allowance' => $grossUpAllowance,
            ],
        ];
    }

    /**
     * Exact algebraic solver for PMK 168/2023 TER Gross-Up: finds minimum allowance A >= 0
     * such that total tax on (B0 + A) minus prior same-month tax equals A.
     *
     * @return array{allowance: float, rate_percent: float, combined_tax: float, current_tax: float}
     */
    private function solveTerGrossUp(string $terCategory, float $combinedBaseGross, float $priorMonthPph21): array
    {
        if ($combinedBaseGross <= 0.0) {
            return ['allowance' => 0.0, 'rate_percent' => 0.0, 'combined_tax' => 0.0, 'current_tax' => 0.0];
        }

        $brackets = $this->getBracketsForCategory($terCategory);
        foreach ($brackets as $bracket) {
            $r = (float) $bracket['rate_percent'] / 100.0;
            if ($r >= 1.0) {
                continue;
            }
            // Solve: A = round((B0 + A) * r) - priorPph21  =>  (B0 + A) = (B0 - priorPph21) / (1 - r)
            $candidateTotal = ($combinedBaseGross - $priorMonthPph21) / (1.0 - $r);
            if ($candidateTotal < $combinedBaseGross) {
                $candidateTotal = $combinedBaseGross;
            }

            $inBracket = $candidateTotal > $bracket['min_gross']
                && ($bracket['max_gross'] === null || $candidateTotal <= $bracket['max_gross']);
            $firstZeroBracket = $bracket['bracket_order'] === 1 && $candidateTotal <= ($bracket['max_gross'] ?? 0.0);

            if ($inBracket || $firstZeroBracket) {
                $allowance = max(0.0, round($candidateTotal - $combinedBaseGross, 0));
                $finalTotal = $combinedBaseGross + $allowance;
                $actualRate = $this->lookupTerRatePercent($terCategory, $finalTotal);
                $combinedTax = round($finalTotal * ($actualRate / 100.0), 0);
                $currentTax = max(0.0, round($combinedTax - $priorMonthPph21, 0));

                return [
                    'allowance' => $currentTax,
                    'rate_percent' => $actualRate,
                    'combined_tax' => $combinedTax,
                    'current_tax' => $currentTax,
                ];
            }
        }

        // Fixed-point fallback at boundary transition
        $allowance = 0.0;
        $rate = 0.0;
        $combinedTax = 0.0;
        for ($i = 0; $i < 25; $i++) {
            $total = $combinedBaseGross + $allowance;
            $rate = $this->lookupTerRatePercent($terCategory, $total);
            $combinedTax = round($total * ($rate / 100.0), 0);
            $next = max(0.0, round($combinedTax - $priorMonthPph21, 0));
            if (abs($next - $allowance) < 1.0) {
                $allowance = $next;
                break;
            }
            $allowance = $next;
        }

        return [
            'allowance' => $allowance,
            'rate_percent' => $rate,
            'combined_tax' => $combinedTax,
            'current_tax' => $allowance,
        ];
    }

    /**
     * @return list<array{bracket_order: int, min_gross: float, max_gross: float|null, rate_percent: float}>
     */
    private function getBracketsForCategory(string $category): array
    {
        $cat = strtoupper(trim($category));
        if (! in_array($cat, ['A', 'B', 'C'], true)) {
            $cat = 'A';
        }

        if ($this->bracketCache === null) {
            $rows = TaxTerBracket::query()
                ->orderBy('ter_category')
                ->orderBy('bracket_order')
                ->get(['ter_category', 'bracket_order', 'min_gross', 'max_gross', 'rate_percent']);

            if ($rows->isNotEmpty()) {
                $grouped = ['A' => [], 'B' => [], 'C' => []];
                foreach ($rows as $row) {
                    $grouped[$row->ter_category][] = [
                        'bracket_order' => (int) $row->bracket_order,
                        'min_gross' => (float) $row->min_gross,
                        'max_gross' => $row->max_gross !== null ? (float) $row->max_gross : null,
                        'rate_percent' => (float) $row->rate_percent,
                    ];
                }
                $this->bracketCache = $grouped;
            } else {
                $this->bracketCache = [
                    'A' => Pph21TerCatalog::bracketsForCategory('A'),
                    'B' => Pph21TerCatalog::bracketsForCategory('B'),
                    'C' => Pph21TerCatalog::bracketsForCategory('C'),
                ];
            }
        }

        return $this->bracketCache[$cat] ?? Pph21TerCatalog::bracketsForCategory($cat);
    }

    /**
     * Fetches prior payroll runs in the exact same YYYY-MM period (e.g. MONTHLY + THR combined per PMK 168/2023).
     *
     * @return array{gross: float, pph21: float}
     */
    private function fetchSameMonthPriorTotals(string $tenantId, string $employeeId, string $periodYm): array
    {
        $row = DB::table('payroll_batch_items as i')
            ->join('payroll_batches as b', 'b.id', '=', 'i.payroll_batch_id')
            ->where('b.tenant_id', $tenantId)
            ->where('i.tenant_id', $tenantId)
            ->where('i.employee_id', $employeeId)
            ->where('b.period_year_month', $periodYm)
            ->whereNotIn('b.status', ['REJECTED', 'REJECTED_BY_AUDITOR'])
            ->selectRaw('COALESCE(SUM(CASE WHEN i.pph21_taxable_gross > 0 THEN i.pph21_taxable_gross ELSE i.gross_salary END), 0) as total_gross, COALESCE(SUM(i.pph21_employee), 0) as total_pph21')
            ->first();

        return [
            'gross' => round((float) ($row?->total_gross ?? 0.0), 4),
            'pph21' => round((float) ($row?->total_pph21 ?? 0.0), 4),
        ];
    }

    /**
     * Fetches YTD Jan..current-1 totals (or prior same-month batches before current run) for Pasal 17 annual reconciliation.
     *
     * @return array{gross: float, jht_jp_employee: float, pph21_paid: float, months_count: int}
     */
    private function fetchYtdPriorTotals(string $tenantId, Employee $employee, int $year, string $currentPeriodYm): array
    {
        $yearPrefix = sprintf('%04d-', $year);

        $row = DB::table('payroll_batch_items as i')
            ->join('payroll_batches as b', 'b.id', '=', 'i.payroll_batch_id')
            ->where('b.tenant_id', $tenantId)
            ->where('i.tenant_id', $tenantId)
            ->where('i.employee_id', $employee->id)
            ->where('b.period_year_month', 'like', $yearPrefix.'%')
            ->where('b.period_year_month', '<=', $currentPeriodYm)
            ->whereNotIn('b.status', ['REJECTED', 'REJECTED_BY_AUDITOR'])
            ->selectRaw(
                'COALESCE(SUM(CASE WHEN i.pph21_taxable_gross > 0 THEN i.pph21_taxable_gross ELSE i.gross_salary END), 0) as total_gross, '
                .'COALESCE(SUM(i.bpjs_jht_employee + i.bpjs_jp_employee), 0) as total_jht_jp, '
                .'COALESCE(SUM(i.pph21_employee), 0) as total_pph21'
            )
            ->first();

        return [
            'gross' => round((float) ($row?->total_gross ?? 0.0), 4),
            'jht_jp_employee' => round((float) ($row?->total_jht_jp ?? 0.0), 4),
            'pph21_paid' => round((float) ($row?->total_pph21 ?? 0.0), 4),
            'months_count' => $this->resolveMonthsWorkedInYear($employee, $year, $currentPeriodYm),
        ];
    }

    private function resolveMonthsWorkedInYear(Employee $employee, int $year, string $currentPeriodYm): int
    {
        $currentMonth = (int) substr($currentPeriodYm, 5, 2);
        $startMonth = 1;
        if ($employee->joined_at !== null) {
            $joined = Carbon::parse($employee->joined_at);
            if ($joined->year > $year) {
                return 1;
            }
            if ($joined->year === $year) {
                $startMonth = $joined->month;
            }
        }

        $endMonth = $currentMonth;
        if ($employee->resigned_at !== null) {
            $resigned = Carbon::parse($employee->resigned_at);
            if ($resigned->year === $year && $resigned->month < $endMonth) {
                $endMonth = $resigned->month;
            }
        }

        return max(1, ($endMonth - $startMonth) + 1);
    }

    private function isResignMonth(Employee $employee, string $periodYm): bool
    {
        if ($employee->resigned_at === null) {
            return false;
        }

        return Carbon::parse($employee->resigned_at)->format('Y-m') === $periodYm;
    }

    private function normalizeMode(string $mode): string
    {
        $upper = strtoupper(trim($mode));

        return match ($upper) {
            'GROSS_UP' => 'GROSS_UP',
            'NETT' => 'NETT',
            'NET', 'GROSS' => $upper,
            default => 'GROSS',
        };
    }
}
