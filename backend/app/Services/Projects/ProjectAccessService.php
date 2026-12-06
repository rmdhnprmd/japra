<?php

declare(strict_types=1);

namespace App\Services\Projects;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingPeriodGuard;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\Response;

/**
 * Shared entitlement, RBAC, branch-scope, and accounting period guard helper for Projects & Timesheets.
 */
final class ProjectAccessService
{
    public function __construct(
        private readonly ProjectEntitlementGuard $entitlement,
        private readonly OperationalAccessGuard $accessGuard,
        private readonly AccountingPeriodGuard $periodGuard,
    ) {}

    /**
     * @return ?array{http_status: int, body: array<string, mixed>}
     */
    public function checkEntitlement(Tenant $tenant): ?array
    {
        return $this->entitlement->check($tenant);
    }

    /**
     * @param  list<string>  $anyPermissions
     * @return array{ok: true, branch: ?Branch}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function authorizeAny(
        Tenant $tenant,
        User $actor,
        array $anyPermissions,
        ?string $requestedBranchId,
        bool $isMutation,
        bool $requireBranch = true,
    ): array {
        return $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $anyPermissions,
            requestedBranchId: $requestedBranchId,
            isMutation: $isMutation,
            requireBranch: $requireBranch,
        );
    }

    /**
     * Requires ALL listed permissions (unless Tenant Admin in allowed Trial/Light acting-BM context).
     *
     * @param  list<string>  $allPermissions
     * @return array{ok: true, branch: ?Branch}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function authorizeAll(
        Tenant $tenant,
        User $actor,
        array $allPermissions,
        ?string $requestedBranchId,
        bool $isMutation,
        bool $requireBranch = true,
    ): array {
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $allPermissions,
            requestedBranchId: $requestedBranchId,
            isMutation: $isMutation,
            requireBranch: $requireBranch,
        );

        if (! $auth['ok']) {
            return $auth;
        }

        $actor->loadMissing('roles');
        if (! $actor->isTenantAdmin()) {
            foreach ($allPermissions as $permission) {
                if (! $this->accessGuard->hasAnyPermission($actor, [$permission])) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'error' => 'INSUFFICIENT_PERMISSION',
                        'message' => "Missing required permission [{$permission}] for this action.",
                    ];
                }
            }
        }

        return $auth;
    }

    public function hasPermission(User $user, string $permission): bool
    {
        return $this->accessGuard->hasAnyPermission($user, [$permission]);
    }

    /**
     * Validates that every posting/work date belongs to an unlocked accounting period.
     *
     * @param  list<string>  $dates
     * @return ?array{ok: false, status: int, block: StructuredBlockPayload}
     */
    public function assertDatesUnlocked(string $tenantId, string $branchId, array $dates): ?array
    {
        $uniqueDates = array_values(array_unique(array_filter(array_map('trim', $dates))));

        foreach ($uniqueDates as $dateStr) {
            $check = $this->periodGuard->assertPostingAllowed($tenantId, $branchId, Carbon::parse($dateStr));
            if (! $check['ok']) {
                return [
                    'ok' => false,
                    'status' => $check['status'],
                    'block' => $check['block'],
                ];
            }
        }

        return null;
    }
}
