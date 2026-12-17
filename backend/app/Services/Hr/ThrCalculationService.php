<?php

declare(strict_types=1);

namespace App\Services\Hr;

use App\Models\Employee;
use Illuminate\Support\Carbon;

/**
 * Permenaker No. 6/2016 Religious Holiday Allowance (THR Keagamaan) calculator:
 * - >= 12 completed months of service: 1x full fixed wage (monthly_base_salary + fixed_allowance_amount)
 * - 1 to <12 completed months: pro-rata (completed_months / 12) * fixed_wage
 * - <1 completed month (or missing join date / joined after holiday): 0
 */
final class ThrCalculationService
{
    /**
     * @return array{
     *   employee_id: string,
     *   joined_at: string|null,
     *   holiday_date: string,
     *   service_months: int,
     *   eligibility: string,
     *   prorate_ratio: float,
     *   fixed_wage_basis: float,
     *   thr_amount: float
     * }
     */
    public function calculateForEmployee(Employee $employee, Carbon $holidayDate, ?float $overrideFixedWage = null): array
    {
        $baseSalary = round((float) $employee->monthly_base_salary, 4);
        $fixedAllowance = round((float) $employee->fixed_allowance_amount, 4);
        $fixedWage = $overrideFixedWage !== null
            ? max(0.0, round($overrideFixedWage, 4))
            : round($baseSalary + $fixedAllowance, 4);

        if ($employee->joined_at === null) {
            return [
                'employee_id' => $employee->id,
                'joined_at' => null,
                'holiday_date' => $holidayDate->toDateString(),
                'service_months' => 0,
                'eligibility' => 'INELIGIBLE_NO_JOIN_DATE',
                'prorate_ratio' => 0.0,
                'fixed_wage_basis' => $fixedWage,
                'thr_amount' => 0.0,
            ];
        }

        $joinedAt = Carbon::parse($employee->joined_at)->startOfDay();
        $refDate = $holidayDate->copy()->startOfDay();

        if ($joinedAt->gt($refDate)) {
            return [
                'employee_id' => $employee->id,
                'joined_at' => $joinedAt->toDateString(),
                'holiday_date' => $refDate->toDateString(),
                'service_months' => 0,
                'eligibility' => 'INELIGIBLE_NOT_YET_JOINED',
                'prorate_ratio' => 0.0,
                'fixed_wage_basis' => $fixedWage,
                'thr_amount' => 0.0,
            ];
        }

        $completedMonths = (($refDate->year - $joinedAt->year) * 12)
            + ($refDate->month - $joinedAt->month)
            - ($refDate->day < $joinedAt->day ? 1 : 0);
        $completedMonths = max(0, $completedMonths);

        if ($completedMonths >= 12) {
            return [
                'employee_id' => $employee->id,
                'joined_at' => $joinedAt->toDateString(),
                'holiday_date' => $refDate->toDateString(),
                'service_months' => $completedMonths,
                'eligibility' => 'FULL',
                'prorate_ratio' => 1.0,
                'fixed_wage_basis' => $fixedWage,
                'thr_amount' => round($fixedWage, 2),
            ];
        }

        if ($completedMonths >= 1) {
            $ratio = round($completedMonths / 12.0, 6);
            $thrAmount = round(($completedMonths / 12.0) * $fixedWage, 2);

            return [
                'employee_id' => $employee->id,
                'joined_at' => $joinedAt->toDateString(),
                'holiday_date' => $refDate->toDateString(),
                'service_months' => $completedMonths,
                'eligibility' => 'PRO_RATA',
                'prorate_ratio' => $ratio,
                'fixed_wage_basis' => $fixedWage,
                'thr_amount' => $thrAmount,
            ];
        }

        return [
            'employee_id' => $employee->id,
            'joined_at' => $joinedAt->toDateString(),
            'holiday_date' => $refDate->toDateString(),
            'service_months' => 0,
            'eligibility' => 'INELIGIBLE_UNDER_1_MONTH',
            'prorate_ratio' => 0.0,
            'fixed_wage_basis' => $fixedWage,
            'thr_amount' => 0.0,
        ];
    }
}
