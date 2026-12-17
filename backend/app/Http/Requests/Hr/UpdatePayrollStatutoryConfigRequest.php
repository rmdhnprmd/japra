<?php

declare(strict_types=1);

namespace App\Http\Requests\Hr;

use Illuminate\Foundation\Http\FormRequest;

class UpdatePayrollStatutoryConfigRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'bpjs_kes_enabled' => ['sometimes', 'boolean'],
            'bpjs_tk_enabled' => ['sometimes', 'boolean'],
            'bpjs_kes_cap' => ['sometimes', 'numeric', 'min:0', 'max:999999999999'],
            'bpjs_jp_cap' => ['sometimes', 'numeric', 'min:0', 'max:999999999999'],
            'jkk_risk_class' => ['sometimes', 'string', 'in:CLASS_1,CLASS_2,CLASS_3,CLASS_4,CLASS_5'],
            'bpjs_kes_employee_rate' => ['sometimes', 'numeric', 'min:0', 'max:0.5'],
            'bpjs_kes_employer_rate' => ['sometimes', 'numeric', 'min:0', 'max:0.5'],
            'bpjs_jht_employee_rate' => ['sometimes', 'numeric', 'min:0', 'max:0.5'],
            'bpjs_jht_employer_rate' => ['sometimes', 'numeric', 'min:0', 'max:0.5'],
            'bpjs_jp_employee_rate' => ['sometimes', 'numeric', 'min:0', 'max:0.5'],
            'bpjs_jp_employer_rate' => ['sometimes', 'numeric', 'min:0', 'max:0.5'],
            'bpjs_jkm_employer_rate' => ['sometimes', 'numeric', 'min:0', 'max:0.5'],
            'default_pph21_method' => ['sometimes', 'string', 'in:GROSS,NETT,GROSS_UP'],
            'payslip_password_mode' => ['sometimes', 'string', 'in:NONE,BIRTH_DATE,NIK'],
            'company_npwp' => ['nullable', 'string', 'max:40'],
            'tax_signer_name' => ['nullable', 'string', 'max:150'],
            'tax_signer_npwp' => ['nullable', 'string', 'max:40'],
        ];
    }
}
