<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Symfony\Component\Uid\Uuid;

class PayrollBatchItem extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'payroll_batch_items';

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'payroll_batch_id',
        'employee_id',
        'base_salary',
        'allowances_amount',
        'overtime_amount',
        'thr_amount',
        'bonus_amount',
        'pph21_mode',
        'pph21_gross_up_allowance',
        'pph21_employer_borne',
        'gross_salary',
        'pph21_employee',
        'pph21_ter_category',
        'pph21_ter_rate_percent',
        'pph21_taxable_gross',
        'pph21_annual_reconciliation_adjustment',
        'pph21_calculation_method',
        'pph21_breakdown_json',
        'bpjs_kes_employee',
        'bpjs_jht_employee',
        'bpjs_jp_employee',
        'bpjs_kes_employer',
        'bpjs_jkk_employer',
        'bpjs_jkm_employer',
        'bpjs_jht_employer',
        'bpjs_jp_employer',
        'bpjs_employer_total',
        'shortage_claim_deduction',
        'shortage_claim_carry_forward',
        'shortage_claim_id',
        'net_take_home_pay',
        'is_sample_data',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'pph21_breakdown_json' => 'array',
            'is_sample_data' => 'boolean',
        ];
    }

    public function payrollBatch(): BelongsTo
    {
        return $this->belongsTo(PayrollBatch::class, 'payroll_batch_id');
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }

    public function payslipDistributions(): HasMany
    {
        return $this->hasMany(PayslipDistribution::class, 'payroll_batch_item_id');
    }
}
