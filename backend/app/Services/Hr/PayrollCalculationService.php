<?php

declare(strict_types=1);

namespace App\Services\Hr;

use App\Models\Employee;
use Illuminate\Support\Facades\DB;

/**
 * Computes payroll earnings, PPh 21 (Net vs Gross-Up), BPJS Employee/Employer,
 * and PP No. 36/2021 <= 50% cashier shortage claim deduction caps (PRD 05 §6.7.5, PRD 23 §3.3).
 */
final class PayrollCalculationService
{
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
        $baseSalary = $allowBaseSalaryOverride && isset($input['base_salary'])
            ? round((float) $input['base_salary'], 4)
            : round((float) $employee->monthly_base_salary, 4);

        $allowances = round((float) ($input['allowances_amount'] ?? 0), 4);
        $overtime = round((float) ($input['overtime_amount'] ?? 0), 4);

        $pph21Mode = strtoupper((string) ($input['pph21_mode'] ?? 'NET'));
        if (! in_array($pph21Mode, ['NET', 'GROSS_UP'], true)) {
            $pph21Mode = 'NET';
        }

        $pph21Employee = round((float) ($input['pph21_employee'] ?? $input['pph21_amount'] ?? 0), 4);
        $pph21GrossUpAllowance = $pph21Mode === 'GROSS_UP' ? $pph21Employee : 0.0;

        $grossSalary = round($baseSalary + $allowances + $overtime + $pph21GrossUpAllowance, 4);

        $autoBpjs = (bool) ($input['auto_calculate_bpjs'] ?? false);
        $bpjsKesEmp = isset($input['bpjs_kes_employee'])
            ? round((float) $input['bpjs_kes_employee'], 4)
            : ($autoBpjs ? round($baseSalary * 0.01, 4) : 0.0);
        $bpjsJhtEmp = isset($input['bpjs_jht_employee'])
            ? round((float) $input['bpjs_jht_employee'], 4)
            : ($autoBpjs ? round($baseSalary * 0.02, 4) : 0.0);
        $bpjsJpEmp = isset($input['bpjs_jp_employee'])
            ? round((float) $input['bpjs_jp_employee'], 4)
            : ($autoBpjs ? round($baseSalary * 0.01, 4) : 0.0);

        $bpjsKesEr = isset($input['bpjs_kes_employer'])
            ? round((float) $input['bpjs_kes_employer'], 4)
            : ($autoBpjs ? round($baseSalary * 0.04, 4) : 0.0);
        $bpjsJkkEr = isset($input['bpjs_jkk_employer'])
            ? round((float) $input['bpjs_jkk_employer'], 4)
            : ($autoBpjs ? round($baseSalary * 0.0024, 4) : 0.0);
        $bpjsJkmEr = isset($input['bpjs_jkm_employer'])
            ? round((float) $input['bpjs_jkm_employer'], 4)
            : ($autoBpjs ? round($baseSalary * 0.0030, 4) : 0.0);
        $bpjsJhtEr = isset($input['bpjs_jht_employer'])
            ? round((float) $input['bpjs_jht_employer'], 4)
            : ($autoBpjs ? round($baseSalary * 0.0370, 4) : 0.0);
        $bpjsJpEr = isset($input['bpjs_jp_employer'])
            ? round((float) $input['bpjs_jp_employer'], 4)
            : ($autoBpjs ? round($baseSalary * 0.02, 4) : 0.0);

        $bpjsEmployerTotal = round($bpjsKesEr + $bpjsJkkEr + $bpjsJkmEr + $bpjsJhtEr + $bpjsJpEr, 4);
        $bpjsEmployeeTotal = round($bpjsKesEmp + $bpjsJhtEmp + $bpjsJpEmp, 4);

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

        $autoDeductClaims = (bool) ($input['auto_deduct_shortage_claims'] ?? true);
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
        $netTakeHomePay = round($grossSalary - $pph21Employee - $bpjsEmployeeTotal - $shortageDeduction, 4);

        if ($netTakeHomePay < 0.0) {
            throw new \InvalidArgumentException("Deductions exceed gross salary for {$employee->full_name}, resulting in negative take-home pay.");
        }

        return [
            'employee_id' => $employee->id,
            'base_salary' => $baseSalary,
            'allowances_amount' => $allowances,
            'overtime_amount' => $overtime,
            'pph21_mode' => $pph21Mode,
            'pph21_gross_up_allowance' => $pph21GrossUpAllowance,
            'gross_salary' => $grossSalary,
            'pph21_employee' => $pph21Employee,
            'bpjs_kes_employee' => $bpjsKesEmp,
            'bpjs_jht_employee' => $bpjsJhtEmp,
            'bpjs_jp_employee' => $bpjsJpEmp,
            'bpjs_employee_total' => $bpjsEmployeeTotal,
            'bpjs_kes_employer' => $bpjsKesEr,
            'bpjs_jkk_employer' => $bpjsJkkEr,
            'bpjs_jkm_employer' => $bpjsJkmEr,
            'bpjs_jht_employer' => $bpjsJhtEr,
            'bpjs_jp_employer' => $bpjsJpEr,
            'bpjs_employer_total' => $bpjsEmployerTotal,
            'shortage_claim_deduction' => $shortageDeduction,
            'shortage_claim_carry_forward' => $shortageCarryForward,
            'shortage_claim_id' => $shortageDeduction > 0.0 ? $firstClaimId : null,
            'net_take_home_pay' => $netTakeHomePay,
        ];
    }
}
