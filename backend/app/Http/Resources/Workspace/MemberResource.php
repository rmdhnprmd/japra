<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Models\DeputyAssignment;
use App\Models\Role;
use App\Models\User;
use App\Services\Rbac\DigitalSignaturePolicy;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read User $resource
 */
class MemberResource extends JsonResource
{
    /**
     * @param  array<string, mixed>  $sodEvaluation
     */
    public function __construct(
        User $resource,
        private readonly array $sodEvaluation,
        private readonly ?object $openShiftRow,
        private readonly string $openShortageClaimBalance,
        private readonly ?DeputyAssignment $activeDeputy,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $member = $this->resource;
        $signaturePolicy = app(DigitalSignaturePolicy::class);

        return [
            'id' => $member->id,
            'full_name' => $member->full_name,
            'email' => $member->email,
            'staff_id' => $member->staff_id,
            'username' => $member->username,
            'phone_number' => $member->phone_number,
            'status' => $member->status,
            'is_mfa_enabled' => $member->is_mfa_enabled,
            'has_export_permission' => $member->has_export_permission,
            'has_pos_pin' => ! empty($member->pos_pin_hash),
            'avatar_data_url' => $member->avatar_data_url,
            'requires_signature' => $signaturePolicy->userRequiresSignature($member, $this->activeDeputy !== null),
            'has_signature' => ! empty($member->signature_data_url),
            'force_change_credentials' => $member->force_change_credentials,
            'context_version' => $member->context_version,
            'branch' => $member->branch ? [
                'id' => $member->branch->id,
                'code' => $member->branch->code,
                'name' => $member->branch->name,
                'timezone' => $member->branch->timezone,
                'business_unit_id' => $member->branch->business_unit_id,
                'business_unit_name' => $member->branch->businessUnit?->name,
            ] : null,
            'roles' => $member->roles->map(static fn (Role $role): array => [
                'id' => $role->id,
                'code' => $role->code,
                'name' => $role->name,
                'is_built_in' => $role->is_built_in,
                'base_built_in_code' => $role->base_built_in_code,
            ])->values()->all(),
            'sod_evaluation' => $this->sodEvaluation,
            'has_open_pos_shift' => $this->openShiftRow !== null && (int) $this->openShiftRow->cnt > 0,
            'has_open_cover_shift' => $this->openShiftRow !== null && (bool) $this->openShiftRow->has_cover,
            'open_shortage_claim_balance' => $this->openShortageClaimBalance,
            'active_deputy' => $this->activeDeputy ? [
                'id' => $this->activeDeputy->id,
                'starts_at' => $this->activeDeputy->starts_at?->toIso8601String(),
                'ends_at' => $this->activeDeputy->ends_at?->toIso8601String(),
                'grant_payroll_final' => $this->activeDeputy->grant_payroll_final,
                'grant_bank_settlement' => $this->activeDeputy->grant_bank_settlement,
            ] : null,
        ];
    }
}

