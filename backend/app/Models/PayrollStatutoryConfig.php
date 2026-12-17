<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Symfony\Component\Uid\Uuid;

class PayrollStatutoryConfig extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'payroll_statutory_configs';

    /** @var array<string, float> */
    public const JKK_RISK_CLASSES = [
        'CLASS_1' => 0.0024,
        'CLASS_2' => 0.0054,
        'CLASS_3' => 0.0089,
        'CLASS_4' => 0.0127,
        'CLASS_5' => 0.0174,
    ];

    /** @var array<string, string> */
    public const JKK_RISK_LABELS = [
        'CLASS_1' => 'Kelompok I — Tingkat Risiko Sangat Rendah (0,24%)',
        'CLASS_2' => 'Kelompok II — Tingkat Risiko Rendah (0,54%)',
        'CLASS_3' => 'Kelompok III — Tingkat Risiko Sedang (0,89%)',
        'CLASS_4' => 'Kelompok IV — Tingkat Risiko Tinggi (1,27%)',
        'CLASS_5' => 'Kelompok V — Tingkat Risiko Sangat Tinggi (1,74%)',
    ];

    public const DEFAULT_BPJS_KES_CAP = 12_000_000.0;

    public const DEFAULT_BPJS_JP_CAP = 10_547_400.0;

    /** @var list<string> */
    protected $fillable = [
        'id',
        'tenant_id',
        'bpjs_kes_enabled',
        'bpjs_tk_enabled',
        'bpjs_kes_cap',
        'bpjs_jp_cap',
        'jkk_risk_class',
        'jkk_rate',
        'bpjs_kes_employee_rate',
        'bpjs_kes_employer_rate',
        'bpjs_jht_employee_rate',
        'bpjs_jht_employer_rate',
        'bpjs_jp_employee_rate',
        'bpjs_jp_employer_rate',
        'bpjs_jkm_employer_rate',
        'default_pph21_method',
        'payslip_password_mode',
        'company_npwp',
        'tax_signer_name',
        'tax_signer_npwp',
        'updated_by',
    ];

    public function newUniqueId(): string
    {
        return Uuid::v7()->toRfc4122();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'bpjs_kes_enabled' => 'boolean',
            'bpjs_tk_enabled' => 'boolean',
            'bpjs_kes_cap' => 'float',
            'bpjs_jp_cap' => 'float',
            'jkk_rate' => 'float',
            'bpjs_kes_employee_rate' => 'float',
            'bpjs_kes_employer_rate' => 'float',
            'bpjs_jht_employee_rate' => 'float',
            'bpjs_jht_employer_rate' => 'float',
            'bpjs_jp_employee_rate' => 'float',
            'bpjs_jp_employer_rate' => 'float',
            'bpjs_jkm_employer_rate' => 'float',
        ];
    }

    public function updatedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public static function defaultValuesForTenant(string $tenantId): self
    {
        return new self([
            'tenant_id' => $tenantId,
            'bpjs_kes_enabled' => true,
            'bpjs_tk_enabled' => true,
            'bpjs_kes_cap' => self::DEFAULT_BPJS_KES_CAP,
            'bpjs_jp_cap' => self::DEFAULT_BPJS_JP_CAP,
            'jkk_risk_class' => 'CLASS_1',
            'jkk_rate' => self::JKK_RISK_CLASSES['CLASS_1'],
            'bpjs_kes_employee_rate' => 0.01,
            'bpjs_kes_employer_rate' => 0.04,
            'bpjs_jht_employee_rate' => 0.02,
            'bpjs_jht_employer_rate' => 0.037,
            'bpjs_jp_employee_rate' => 0.01,
            'bpjs_jp_employer_rate' => 0.02,
            'bpjs_jkm_employer_rate' => 0.003,
            'default_pph21_method' => 'GROSS',
            'payslip_password_mode' => 'NONE',
        ]);
    }
}
