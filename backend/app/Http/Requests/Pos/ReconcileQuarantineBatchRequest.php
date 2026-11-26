<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;

final class ReconcileQuarantineBatchRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'decision' => [
                'required',
                'string',
                'in:FORCE_COMMIT_TO_ACTIVE_LEDGER,REJECT_AND_WRITE_OFF,RECONCILE_WITH_ADJUSTMENT',
            ],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
