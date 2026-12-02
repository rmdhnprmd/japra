<?php

declare(strict_types=1);

namespace App\Http\Requests\Crm;

use Illuminate\Foundation\Http\FormRequest;

final class RedeemVoucherRequest extends FormRequest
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
            'code' => ['required', 'string', 'max:50'],
            'order_amount' => ['required', 'numeric', 'min:0'],
            'customer_id' => ['nullable', 'uuid'],
            'branch_id' => ['nullable', 'uuid'],
            'source_type' => ['nullable', 'string', 'in:POS_ORDER,SALES_INVOICE,MANUAL'],
            'source_id' => ['nullable', 'uuid'],
        ];
    }
}
