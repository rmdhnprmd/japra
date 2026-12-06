<?php

declare(strict_types=1);

namespace App\Http\Requests\Approvals;

use App\Actions\Approvals\SubmitApprovalAction;
use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class SubmitApprovalRequest extends FormRequest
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
            'branch_id' => ['nullable', 'uuid'],
            'subject_type' => ['required', 'string', 'max:50'],
            'subject_id' => ['prohibited'],
            'action_payload' => ['prohibited'],
            'subject_reference' => ['nullable', 'string', 'max:120'],
            'subject_summary' => ['required', 'string', 'max:500'],
            'amount' => SharedRules::monetaryAmount(),
        ];
    }

    /**
     * Public HTTP submissions are strictly manual/generic and must never bind
     * arbitrary domain subject IDs or privileged internal workflow flags.
     *
     * @return array<string, mixed>
     */
    public function validated($key = null, $default = null): mixed
    {
        $data = parent::validated($key, $default);

        if ($key !== null || ! is_array($data)) {
            return $data;
        }

        unset(
            $data['subject_id'],
            $data['action_payload'],
            $data['has_anomaly_flag'],
            $data['is_payroll_final'],
            $data['payroll_sub_batch'],
            $data['is_period_reopen'],
        );

        $data['_submission_origin'] = SubmitApprovalAction::ORIGIN_MANUAL_PUBLIC_API;

        return $data;
    }
}
