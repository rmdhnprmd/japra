<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Models\Permission;
use App\Models\Role;
use App\Services\Rbac\DigitalSignaturePolicy;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read Role $resource
 */
class RoleResource extends JsonResource
{
    /**
     * @param  array<string, array{label: string, is_tenant_exclusive: bool}>|null  $catalogIndexed
     */
    public function __construct(
        Role $resource,
        private readonly ?array $catalogIndexed = null,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $role = $this->resource;
        $catalogIndexed = $this->catalogIndexed;
        $signaturePolicy = app(DigitalSignaturePolicy::class);

        return [
            'id' => $role->id,
            'code' => $role->code,
            'name' => $role->name,
            'is_built_in' => (bool) $role->is_built_in,
            'base_built_in_code' => $role->base_built_in_code,
            'requires_signature' => $signaturePolicy->roleRequiresSignature($role),
            'member_count' => (int) ($role->users_count ?? 0),
            'permissions' => $role->permissions->map(static function (Permission $perm) use ($catalogIndexed): array {
                $base = [
                    'id' => $perm->id,
                    'code' => $perm->code,
                    'module' => $perm->module,
                    'task_marker' => $perm->task_marker,
                ];

                if ($catalogIndexed !== null) {
                    $base['label'] = $catalogIndexed[$perm->code]['label'] ?? $perm->code;
                    $base['is_tenant_exclusive'] = (bool) ($catalogIndexed[$perm->code]['is_tenant_exclusive'] ?? false);
                }

                return $base;
            })->values()->all(),
        ];
    }
}

