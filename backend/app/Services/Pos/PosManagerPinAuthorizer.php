<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\User;
use App\Services\Security\PinSecurityService;

/**
 * Resolves an authorizing Branch Manager or Tenant Admin by their 6-digit POS Step-Up PIN.
 */
final class PosManagerPinAuthorizer
{
    public function __construct(
        private readonly PinSecurityService $pinSecurity,
    ) {}

    public function resolve(string $tenantId, string $branchId, string $pin, mixed $explicitId = null): ?User
    {
        if ($pin === '') {
            return null;
        }

        $candidates = User::query()
            ->where('tenant_id', $tenantId)
            ->where('status', 'ACTIVE')
            ->when($explicitId !== null && $explicitId !== '', static fn ($q) => $q->where('id', (string) $explicitId))
            ->where(static function ($q) use ($branchId): void {
                $q->where('branch_id', $branchId)->orWhere('acting_as_bm_branch_id', $branchId);
            })
            ->with('roles')
            ->get();

        foreach ($candidates as $u) {
            if (! $u->hasRole('BRANCH_MANAGER') && $u->acting_as_bm_branch_id !== $branchId && ! $u->isTenantAdmin()) {
                continue;
            }
            if ($this->pinSecurity->verifyPosPin($u, $pin)) {
                return $u;
            }
        }

        return null;
    }
}
