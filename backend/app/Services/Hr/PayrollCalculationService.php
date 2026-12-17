<?php

declare(strict_types=1);

namespace App\Services\Hr;

use App\Models\Employee;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Computes payroll earnings, statutory BPJS (per-tenant wage caps & JKK risk classes),
 * PP 58/2023 & PMK 168/2023 PPh 21 TER / December Pasal 17 reconciliation, THR pro-rata/full,
 * and PP No. 36/2021 <= 50% cashier shortage claim deduction caps.
 */
final class PayrollCalculationService
{
    public function __construct(
        private readonly BpjsCalculator $bpjsCalculator,
        private readonly Pph21TerCalculator $pph21Calculator,
        private readonly ThrCalculationService $thrCalculator,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public function computeLine(
        string $tenantId,
        Employee $employee,
        array $input,
        bool $allowBaseSalaryOverride = false,
    ): array {
        $runType = strtoupper((string) ($input['run_type'] ?? 'MONTHLY'));
        if (! in_array($runType, ['MONTHLY', 'THR'], true)) {
            $runType = 'MONTHLY';
        }

        $periodYm = (string) ($input['period_year_month'] ?? now('Asia/Jakarta')->format('Y-m'));
        $config = $this->bpjsCalculator->configForTenant($tenantId);

        $defaultMode = strtoupper((string) ($config->default_pph21_method ?: 'GROSS'));
        $pph21Mode = strtoupper((string) ($input['pph21_mode'] ?? $defaultMode));
        if (! in_array($pph21Mode, ['GROSS', 'NET', 'NETT', 'GROSS_UP'], true)) {
            $pph21Mode = 'GROSS';
        }

        $thrMeta = null;
        if ($runType === 'THR') {
            $baseSalary = 0.0;
            $allowances = 0.0;
            $overtime = 0.0;
            $bonus = 0.0;

            $holidayDate = isset($input['thr_holiday_date']) && $input['thr_holiday_date'] !== null
                ? Carbon::parse((string) $input['thr_holiday_date'])
                : Carbon::parse("{$periodYm}-28");

            $thrMeta = $this->thrCalculator->calculateForEmployee($employee, $holidayDate);
            $thrAmount = array_key_exists('thr_amount', $input) && $input['thr_amount'] !== null
                ? round((float) $input['thr_amount'], 4)
                : (float) $thrMeta['thr_amount'];

            // BPJS Kesehatan & TK are calculated on regular monthly wages, not THR.
            $autoBpjs = (bool) ($input['auto_calculate_bpjs'] ?? false);
            $bpjs = $this->bpjsCalculator->calculate(
                tenantId: $tenantId,
                wageBasis: $autoBpjs ? (float) $employee->monthly_base_salary + (float) $employee->fixed_allowance_amount : 0.0,
                enabled: $autoBpjs,
                overrides: $input,
                config: $config,
            );
        } else {
            $baseSalary = $allowBaseSalaryOverride && isset($input['base_salary'])
                ? round((float) $input['base_salary'], 4)
                : round((float) $employee->monthly_base_salary, 4);

            $fixedAllowance = round((float) ($employee->fixed_allowance_amount ?? 0.0), 4);
            $allowances = array_key_exists('allowances_amount', $input) && $input['allowances_amount'] !== null
                ? round((float) $input['allowances_amount'], 4)
                : $fixedAllowance;
            $overtime = round((float) ($input['overtime_amount'] ?? 0.0), 4);
            $thrAmount = round((float) ($input['thr_amount'] ?? 0.0), 4);
            $bonus = round((float) ($input['bonus_amount'] ?? 0.0), 4);

            $bpjsBasis = round($baseSalary + $fixedAllowance, 4);
            $autoBpjs = (bool) ($input['auto_calculate_bpjs'] ?? false);
            $bpjs = $this->bpjsCalculator->calculate(
                tenantId: $tenantId,
                wageBasis: $bpjsBasis,
                enabled: $autoBpjs,
                overrides: $input,
                config: $config,
            );
        }

        $cashTaxableGross = round($baseSalary + $allowances + $overtime + $thrAmount + $bonus, 4);

        $explicitManualPph21 = (array_key_exists('pph21_employee', $input) && $input['pph21_employee'] !== null)
            || (array_key_exists('pph21_amount', $input) && $input['pph21_amount'] !== null);
        $forceAutoPph21 = ($input['auto_calculate_pph21'] ?? null) === true;

        if ($explicitManualPph21 && ! $forceAutoPph21) {
            $pph21Employee = round((float) ($input['pph21_employee'] ?? $input['pph21_amount'] ?? 0), 4);
            $pph21GrossUpAllowance = $pph21Mode === 'GROSS_UP' ? max(0.0, $pph21Employee) : 0.0;
            $pph21EmployerBorne = $pph21Mode === 'NETT' ? max(0.0, $pph21Employee) : 0.0;
            $terCategory = Pph21TerCatalog::resolveCategory((string) ($employee->ptkp_status ?: 'TK/0'));
            $terRatePercent = null;
            $taxableGross = round($cashTaxableGross + $bpjs['bpjs_taxable_employer_benefit'] + $pph21GrossUpAllowance, 4);
            $pph21Method = 'MANUAL_OVERRIDE';
            $reconciliationAdj = 0.0;
            $isYearEnd = false;
            $breakdown = [
                'method' => 'MANUAL_OVERRIDE',
                'tax_treatment' => $pph21Mode,
                'ptkp_status' => $employee->ptkp_status ?: 'TK/0',
                'ter_category' => $terCategory,
                'thr_meta' => $thrMeta,
            ];
        } else {
            $taxResult = $this->pph21Calculator->calculate($tenantId, $employee, [
                'period_year_month' => $periodYm,
                'pph21_mode' => $pph21Mode,
                'cash_taxable_gross' => $cashTaxableGross,
                'bpjs_taxable_employer_benefit' => $bpjs['bpjs_taxable_employer_benefit'],
                'current_jht_jp_employee' => round($bpjs['bpjs_jht_employee'] + $bpjs['bpjs_jp_employee'], 4),
                'force_annual_reconciliation' => (bool) ($input['force_annual_reconciliation'] ?? false),
                ...(array_key_exists('same_month_prior_gross', $input) ? ['same_month_prior_gross' => $input['same_month_prior_gross']] : []),
                ...(array_key_exists('same_month_prior_pph21', $input) ? ['same_month_prior_pph21' => $input['same_month_prior_pph21']] : []),
                ...(array_key_exists('ytd_prior_gross', $input) ? ['ytd_prior_gross' => $input['ytd_prior_gross']] : []),
                ...(array_key_exists('ytd_prior_jht_jp_employee', $input) ? ['ytd_prior_jht_jp_employee' => $input['ytd_prior_jht_jp_employee']] : []),
                ...(array_key_exists('ytd_prior_pph21_paid', $input) ? ['ytd_prior_pph21_paid' => $input['ytd_prior_pph21_paid']] : []),
                ...(array_key_exists('months_worked_in_year', $input) ? ['months_worked_in_year' => $input['months_worked_in_year']] : []),
            ]);

            $pph21Employee = (float) $taxResult['pph21_employee'];
            $pph21GrossUpAllowance = (float) $taxResult['pph21_gross_up_allowance'];
            $pph21EmployerBorne = (float) $taxResult['pph21_employer_borne'];
            $terCategory = (string) $taxResult['pph21_ter_category'];
            $terRatePercent = (float) $taxResult['pph21_ter_rate_percent'];
            $taxableGross = (float) $taxResult['pph21_taxable_gross'];
            $pph21Method = (string) $taxResult['pph21_calculation_method'];
            $reconciliationAdj = (float) $taxResult['pph21_annual_reconciliation_adjustment'];
            $isYearEnd = (bool) $taxResult['is_year_end_reconciliation'];
            $breakdown = $taxResult['breakdown'];
            if ($thrMeta !== null) {
                $breakdown['thr_meta'] = $thrMeta;
            }
        }

        $grossSalary = round($cashTaxableGross + $pph21GrossUpAllowance, 4);

        // Open Cashier Shortage Claims (PP No. 36/2021 Pasal 65 <= 50% gross_salary cap + carry-forward)
        $openClaims = $employee->user_id !== null
            ? DB::table('employee_shortage_claims')
                ->where('tenant_id', $tenantId)
                ->where('employee_user_id', $employee->user_id)
                ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED'])
                ->where('remaining_balance', '>', 0)
                ->orderBy('created_at')
                ->get(['id', 'remaining_balance'])
            : collect();

        $totalOpenClaim = round((float) $openClaims->sum('remaining_balance'), 4);
        $firstClaimId = $openClaims->first()?->id;

        $autoDeductClaims = (bool) ($input['auto_deduct_shortage_claims'] ?? ($runType !== 'THR'));
        $maxPp36Cap = round($grossSalary * 0.50, 4);

        $shortageDeduction = 0.0;
        if (array_key_exists('shortage_claim_deduction', $input) && $input['shortage_claim_deduction'] !== null) {
            $requestedDeduction = round((float) $input['shortage_claim_deduction'], 4);
            $autoCap = (bool) ($input['auto_cap_shortage'] ?? false);
            if ($requestedDeduction > ($maxPp36Cap + 0.0001) && ! $autoCap) {
                throw new \InvalidArgumentException(sprintf(
                    'PP 36/2021 Pasal 65 violation for %s: shortage deduction Rp %s exceeds 50%% gross cap (Rp %s).',
                    $employee->full_name,
                    number_format($requestedDeduction, 0, ',', '.'),
                    number_format($maxPp36Cap, 0, ',', '.'),
                ));
            }
            $shortageDeduction = min($totalOpenClaim > 0 ? $totalOpenClaim : $requestedDeduction, $maxPp36Cap, $requestedDeduction);
        } elseif ($autoDeductClaims && $totalOpenClaim > 0.0) {
            $shortageDeduction = min($totalOpenClaim, $maxPp36Cap);
        }

        $shortageCarryForward = max(0.0, round($totalOpenClaim - $shortageDeduction, 4));
        $pph21DeductedFromTakeHome = $pph21Mode === 'NETT' ? 0.0 : $pph21Employee;
        $netTakeHomePay = round($grossSalary - $pph21DeductedFromTakeHome - $bpjs['bpjs_employee_total'] - $shortageDeduction, 4);

        if ($netTakeHomePay < 0.0) {
            throw new \InvalidArgumentException("Deductions exceed gross salary for {$employee->full_name}, resulting in negative take-home pay.");
        }

        return [
            'employee_id' => $employee->id,
            'base_salary' => $baseSalary,
            'allowances_amount' => $allowances,
            'overtime_amount' => $overtime,
            'thr_amount' => $thrAmount,
            'bonus_amount' => $bonus,
            'pph21_mode' => $pph21Mode,
            'pph21_gross_up_allowance' => $pph21GrossUpAllowance,
            'pph21_employer_borne' => $pph21EmployerBorne,
            'gross_salary' => $grossSalary,
            'pph21_employee' => $pph21Employee,
            'pph21_ter_category' => $terCategory,
            'pph21_ter_rate_percent' => $terRatePercent,
            'pph21_taxable_gross' => $taxableGross,
            'pph21_annual_reconciliation_adjustment' => $reconciliationAdj,
            'pph21_calculation_method' => $pph21Method,
            'pph21_breakdown_json' => $breakdown,
            'is_year_end_reconciliation' => $isYearEnd,
            'bpjs_kes_employee' => $bpjs['bpjs_kes_employee'],
            'bpjs_jht_employee' => $bpjs['bpjs_jht_employee'],
            'bpjs_jp_employee' => $bpjs['bpjs_jp_employee'],
            'bpjs_employee_total' => $bpjs['bpjs_employee_total'],
            'bpjs_kes_employer' => $bpjs['bpjs_kes_employer'],
            'bpjs_jkk_employer' => $bpjs['bpjs_jkk_employer'],
            'bpjs_jkm_employer' => $bpjs['bpjs_jkm_employer'],
            'bpjs_jht_employer' => $bpjs['bpjs_jht_employer'],
            'bpjs_jp_employer' => $bpjs['bpjs_jp_employer'],
            'bpjs_employer_total' => $bpjs['bpjs_employer_total'],
            'shortage_claim_deduction' => $shortageDeduction,
            'shortage_claim_carry_forward' => $shortageCarryForward,
            'shortage_claim_id' => $shortageDeduction > 0.0 ? $firstClaimId : null,
            'net_take_home_pay' => $netTakeHomePay,
            'thr_meta' => $thrMeta,
        ];
    }
}
