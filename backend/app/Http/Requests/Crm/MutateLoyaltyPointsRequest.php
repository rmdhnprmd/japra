<?php

declare(strict_types=1);

namespace App\Http\Requests\Crm;

use Illuminate\Foundation\Http\FormRequest;

final class MutateLoyaltyPointsRequest extends FormRequest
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
            'customer_id' => ['required', 'uuid'],
            'branch_id' => ['nullable', 'uuid'],
            'entry_type' => ['required', 'string', 'in:EARN,REDEEM,ADJUST_ADD,ADJUST_DEDUCT,EXPIRE'],
            'points' => ['nullable', 'integer', 'min:1'],
            'order_amount' => ['nullable', 'numeric', 'min:0'],
            'source_type' => ['nullable', 'string', 'in:POS_ORDER,SALES_INVOICE,AR_RECEIPT,MANUAL,PROMO,EXPIRY_JOB'],
            'source_id' => ['nullable', 'uuid'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
