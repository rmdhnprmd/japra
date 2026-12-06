<?php

declare(strict_types=1);

namespace App\Services\Assets;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingPeriodGuard;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/**
 * Shared entitlement, RBAC, branch-scope, 0-Accountant escalation, and period lock helper for Asset & Maintenance.
 */
final class AssetAccessService
{
    public function __construct(
        private readonly AssetEntitlementGuard $entitlement,
        private readonly OperationalAccessGuard $accessGuard,
        private readonly AccountingPeriodGuard $periodGuard,
        private readonly BranchRoleDirectoryService $roleDirectory,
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

    public function hasPermission(User $user, string $permission): bool
    {
        return $this->accessGuard->hasAnyPermission($user, [$permission]);
    }

    public function hasActiveAccountant(string $tenantId, string $branchId): bool
    {
        return $this->roleDirectory->hasActiveAccountant($tenantId, $branchId);
    }

    /**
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

    public function noIndependentAccountantBlock(string $branchId, string $actionLabel): StructuredBlockPayload
    {
        return new StructuredBlockPayload(
            ruleCode: RuleCode::SOD_NO_INDEPENDENT_CHECKER,
            responseCategory: RuleCode::SOD_NO_INDEPENDENT_CHECKER->category(),
            i18nKey: 'sod.error.no_independent_checker',
            userMessage: "Branch has no active Accountant to {$actionLabel}. Escalate this request to the Tenant Admin.",
            nextStepActor: 'TENANT_ADMIN',
            auditMetadata: [
                'branch_id' => $branchId,
                'action' => $actionLabel,
            ],
        );
    }

    public function resolveRequestedBranchId(Request $request): ?string
    {
        $raw = $request->query('branch_id')
            ? (string) $request->query('branch_id')
            : ($request->header('X-Branch-Id') ? (string) $request->header('X-Branch-Id') : null);

        if ($raw === null) {
            return null;
        }

        $trimmed = trim($raw);
        if ($trimmed === '' || strtoupper($trimmed) === 'ALL') {
            return null;
        }

        return $trimmed;
    }
}
