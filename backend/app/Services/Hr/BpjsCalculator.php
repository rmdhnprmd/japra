<?php

declare(strict_types=1);

namespace App\Services\Hr;

use App\Models\PayrollStatutoryConfig;

/**
 * Computes BPJS Kesehatan & Ketenagakerjaan contributions obeying per-tenant
 * statutory wage caps (Kesehatan Rp 12M default, JP configurable cap) and
 * JKK 5-tier risk class rates (0.24% - 1.74%).
 */
final class BpjsCalculator
{
    public function configForTenant(string $tenantId): PayrollStatutoryConfig
    {
        $config = PayrollStatutoryConfig::query()
            ->where('tenant_id', $tenantId)
            ->first();

        return $config instanceof PayrollStatutoryConfig
            ? $config
            : PayrollStatutoryConfig::defaultValuesForTenant($tenantId);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array{
     *   bpjs_basis: float,
     *   kes_basis: float,
     *   jp_basis: float,
     *   jkk_risk_class: string,
     *   jkk_rate: float,
     *   bpjs_kes_cap: float,
     *   bpjs_jp_cap: float,
     *   bpjs_kes_employee: float,
     *   bpjs_jht_employee: float,
     *   bpjs_jp_employee: float,
     *   bpjs_employee_total: float,
     *   bpjs_kes_employer: float,
     *   bpjs_jkk_employer: float,
     *   bpjs_jkm_employer: float,
     *   bpjs_jht_employer: float,
     *   bpjs_jp_employer: float,
     *   bpjs_employer_total: float,
     *   bpjs_taxable_employer_benefit: float
     * }
     */
    public function calculate(
        string $tenantId,
        float $wageBasis,
        bool $enabled = true,
        array $overrides = [],
        ?PayrollStatutoryConfig $config = null,
    ): array {
        $cfg = $config ?? $this->configForTenant($tenantId);
        $basis = max(0.0, round($wageBasis, 4));

        $kesCap = (float) $cfg->bpjs_kes_cap;
        $jpCap = (float) $cfg->bpjs_jp_cap;
        $jkkRate = (float) $cfg->jkk_rate;

        $kesBasis = ($enabled && $cfg->bpjs_kes_enabled) ? min($basis, $kesCap) : 0.0;
        $tkBasis = ($enabled && $cfg->bpjs_tk_enabled) ? $basis : 0.0;
        $jpBasis = ($enabled && $cfg->bpjs_tk_enabled) ? min($basis, $jpCap) : 0.0;

        $kesEmp = array_key_exists('bpjs_kes_employee', $overrides) && $overrides['bpjs_kes_employee'] !== null
            ? round((float) $overrides['bpjs_kes_employee'], 4)
            : ($enabled && $cfg->bpjs_kes_enabled ? round($kesBasis * (float) $cfg->bpjs_kes_employee_rate, 4) : 0.0);

        $jhtEmp = array_key_exists('bpjs_jht_employee', $overrides) && $overrides['bpjs_jht_employee'] !== null
            ? round((float) $overrides['bpjs_jht_employee'], 4)
            : ($enabled && $cfg->bpjs_tk_enabled ? round($tkBasis * (float) $cfg->bpjs_jht_employee_rate, 4) : 0.0);

        $jpEmp = array_key_exists('bpjs_jp_employee', $overrides) && $overrides['bpjs_jp_employee'] !== null
            ? round((float) $overrides['bpjs_jp_employee'], 4)
            : ($enabled && $cfg->bpjs_tk_enabled ? round($jpBasis * (float) $cfg->bpjs_jp_employee_rate, 4) : 0.0);

        $kesEr = array_key_exists('bpjs_kes_employer', $overrides) && $overrides['bpjs_kes_employer'] !== null
            ? round((float) $overrides['bpjs_kes_employer'], 4)
            : ($enabled && $cfg->bpjs_kes_enabled ? round($kesBasis * (float) $cfg->bpjs_kes_employer_rate, 4) : 0.0);

        $jkkEr = array_key_exists('bpjs_jkk_employer', $overrides) && $overrides['bpjs_jkk_employer'] !== null
            ? round((float) $overrides['bpjs_jkk_employer'], 4)
            : ($enabled && $cfg->bpjs_tk_enabled ? round($tkBasis * $jkkRate, 4) : 0.0);

        $jkmEr = array_key_exists('bpjs_jkm_employer', $overrides) && $overrides['bpjs_jkm_employer'] !== null
            ? round((float) $overrides['bpjs_jkm_employer'], 4)
            : ($enabled && $cfg->bpjs_tk_enabled ? round($tkBasis * (float) $cfg->bpjs_jkm_employer_rate, 4) : 0.0);

        $jhtEr = array_key_exists('bpjs_jht_employer', $overrides) && $overrides['bpjs_jht_employer'] !== null
            ? round((float) $overrides['bpjs_jht_employer'], 4)
            : ($enabled && $cfg->bpjs_tk_enabled ? round($tkBasis * (float) $cfg->bpjs_jht_employer_rate, 4) : 0.0);

        $jpEr = array_key_exists('bpjs_jp_employer', $overrides) && $overrides['bpjs_jp_employer'] !== null
            ? round((float) $overrides['bpjs_jp_employer'], 4)
            : ($enabled && $cfg->bpjs_tk_enabled ? round($jpBasis * (float) $cfg->bpjs_jp_employer_rate, 4) : 0.0);

        $empTotal = round($kesEmp + $jhtEmp + $jpEmp, 4);
        $erTotal = round($kesEr + $jkkEr + $jkmEr + $jhtEr + $jpEr, 4);

        // Under PMK 168/2023, employer-paid BPJS Kesehatan, JKK, and JKM are taxable benefits in monthly gross.
        $taxableBenefit = round($kesEr + $jkkEr + $jkmEr, 4);

        return [
            'bpjs_basis' => $basis,
            'kes_basis' => round($kesBasis, 4),
            'jp_basis' => round($jpBasis, 4),
            'jkk_risk_class' => (string) $cfg->jkk_risk_class,
            'jkk_rate' => $jkkRate,
            'bpjs_kes_cap' => $kesCap,
            'bpjs_jp_cap' => $jpCap,
            'bpjs_kes_employee' => $kesEmp,
            'bpjs_jht_employee' => $jhtEmp,
            'bpjs_jp_employee' => $jpEmp,
            'bpjs_employee_total' => $empTotal,
            'bpjs_kes_employer' => $kesEr,
            'bpjs_jkk_employer' => $jkkEr,
            'bpjs_jkm_employer' => $jkmEr,
            'bpjs_jht_employer' => $jhtEr,
            'bpjs_jp_employer' => $jpEr,
            'bpjs_employer_total' => $erTotal,
            'bpjs_taxable_employer_benefit' => $taxableBenefit,
        ];
    }
}
