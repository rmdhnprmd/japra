<?php

declare(strict_types=1);

namespace App\Http\Requests\Hr;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class StoreEmployeeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['nullable', 'uuid'],
            'user_id' => ['nullable', 'uuid'],
            'employee_code' => ['nullable', 'string', 'max:60'],
            'full_name' => ['required', 'string', 'min:2', 'max:150'],
            'contact_email' => ['nullable', 'email', 'max:255'],
            'phone_number' => ['nullable', 'string', 'max:40'],
            'employment_type' => ['sometimes', 'in:PERMANENT,CONTRACT,PROBATION,PART_TIME'],
            'position_title' => ['nullable', 'string', 'max:100'],
            'department' => ['nullable', 'string', 'max:80'],
            'ptkp_status' => ['sometimes', 'in:TK/0,TK/1,TK/2,TK/3,K/0,K/1,K/2,K/3,K/I/0,K/I/1,K/I/2,K/I/3'],
            'bank_code' => ['nullable', 'string', 'max:30'],
            'bank_account_number' => ['nullable', 'string', 'max:50'],
            'bank_account_holder' => ['nullable', 'string', 'max:150'],
            'monthly_base_salary' => SharedRules::monetaryAmount(false),
            'fixed_allowance_amount' => SharedRules::monetaryAmount(false),
            'bpjs_kes_number' => ['nullable', 'string', 'max:40'],
            'bpjs_tk_number' => ['nullable', 'string', 'max:40'],
            'is_executive' => ['sometimes', 'boolean'],
            'nik' => ['nullable', 'string', 'min:8', 'max:32'],
            'npwp' => ['nullable', 'string', 'min:10', 'max:32'],
            'joined_at' => ['nullable', 'date'],
            'resigned_at' => ['nullable', 'date'],
            'birth_date' => ['nullable', 'date'],
            'annual_leave_quota' => ['sometimes', 'integer', 'min:0', 'max:60'],
        ];
    }
}
