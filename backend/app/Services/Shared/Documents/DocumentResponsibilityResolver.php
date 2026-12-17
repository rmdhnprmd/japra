<?php

declare(strict_types=1);

namespace App\Services\Shared\Documents;

use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\Rbac\PermissionCatalog;
use Illuminate\Support\Collection;

/**
 * Reusable RBAC, branch-scope, SoD, and Active Deputy resolver for Document Trace
 * next-step responsibility and manual reminders across ERP modules.
 */
final class DocumentResponsibilityResolver
{
    private const MAX_DISPLAY_USERS = 5;

    /** @var array<string, string> */
    private const BUILT_IN_ROLE_LABELS = [
        'TENANT_ADMIN' => 'Tenant Admin',
        'CO_ADMIN' => 'Co-Admin',
        'BRANCH_MANAGER' => 'Branch Manager',
        'ACCOUNTANT' => 'Accountant',
        'PURCHASING' => 'Purchasing',
        'WAREHOUSE' => 'Warehouse',
        'WAREHOUSE_STAFF' => 'Warehouse Staff',
        'SALES' => 'Sales',
        'CASHIER' => 'Cashier',
        'HR_STAFF' => 'HR Staff',
        'VIEWER' => 'Viewer',
    ];

    public function __construct(
        private readonly NotificationDispatcher $notifications,
    ) {}

    /**
     * @param  list<string>  $requiredPermissions
     * @param  list<string>  $requiredRoleCodes
     * @param  list<string>  $excludedUserIds
     * @param  list<string>  $fallbackRoleLabels
     */
    public function resolve(
        Tenant $tenant,
        ?string $branchId,
        string $actionLabel,
        array $requiredPermissions = [],
        ?int $approvalTier = null,
        array $excludedUserIds = [],
        ?User $viewer = null,
        bool $isMutation = true,
        array $requiredRoleCodes = [],
        array $fallbackRoleLabels = [],
    ): DocumentResponsibilityResult {
        $normalizedExcluded = array_values(array_unique(array_filter(
            $excludedUserIds,
            static fn (?string $id): bool => $id !== null && $id !== '',
        )));

        if ($approvalTier !== null) {
            [$candidates, $defaultRoleLabels] = $this->resolveTierCandidates($tenant, $branchId, $approvalTier);
        } else {
            [$candidates, $defaultRoleLabels] = $this->resolveOperationalCandidates(
                tenant: $tenant,
                branchId: $branchId,
                requiredPermissions: $requiredPermissions,
                requiredRoleCodes: $requiredRoleCodes,
                isMutation: $isMutation,
            );
        }

        $sodExcludedAny = false;
        $eligible = [];
        foreach ($candidates as $candidate) {
            if (in_array($candidate['id'], $normalizedExcluded, true)) {
                $sodExcludedAny = true;

                continue;
            }
            $eligible[] = $candidate;
        }

        usort($eligible, static function (array $a, array $b): int {
            $nameCmp = strcasecmp($a['full_name'], $b['full_name']);

            return $nameCmp !== 0 ? $nameCmp : strcmp($a['id'], $b['id']);
        });

        $eligibleUserIds = array_values(array_map(
            static fn (array $item): string => $item['id'],
            $eligible,
        ));

        $derivedRoleLabels = array_values(array_unique(array_map(
            static fn (array $item): string => $item['role_label'],
            $eligible,
        )));

        $roleLabels = $derivedRoleLabels !== []
            ? $derivedRoleLabels
            : ($fallbackRoleLabels !== [] ? $fallbackRoleLabels : $defaultRoleLabels);

        $isViewerEligible = $viewer instanceof User && in_array($viewer->id, $eligibleUserIds, true);
        $viewerExcludedBySod = $viewer instanceof User && in_array($viewer->id, $normalizedExcluded, true);

        return new DocumentResponsibilityResult(
            actionLabel: $actionLabel,
            roleLabels: $roleLabels,
            eligibleUsers: array_slice($eligible, 0, self::MAX_DISPLAY_USERS),
            eligibleUserIds: $eligibleUserIds,
            totalEligibleCount: count($eligibleUserIds),
            isViewerEligible: $isViewerEligible,
            sodRestricted: $sodExcludedAny || $viewerExcludedBySod,
        );
    }

    /**
     * @return array{0: list<array{id: string, full_name: string, role_label: string, avatar_data_url: ?string}>, 1: list<string>}
     */
    private function resolveTierCandidates(Tenant $tenant, ?string $branchId, int $approvalTier): array
    {
        if ($approvalTier <= 1 && $branchId !== null && $branchId !== '') {
            $bmIds = $this->notifications->branchManagerUserIds($tenant->id, $branchId);
            $users = User::query()
                ->with('roles')
                ->where('tenant_id', $tenant->id)
                ->where('status', 'ACTIVE')
                ->where(static function ($q) use ($bmIds, $branchId): void {
                    if ($bmIds !== []) {
                        $q->whereIn('id', $bmIds)
                            ->orWhere('acting_as_bm_branch_id', $branchId);
                    } else {
                        $q->where('acting_as_bm_branch_id', $branchId);
                    }
                })
                ->get();

            $candidates = [];
            foreach ($users as $user) {
                $isDirectBm = in_array($user->id, $bmIds, true);
                $isActingBmTa = $user->isTenantAdmin()
                    && $user->acting_as_bm_branch_id === $branchId
                    && ($tenant->sod_profile !== 'STRICT' || $tenant->status === 'TRIAL');

                if (! $isDirectBm && ! $isActingBmTa) {
                    continue;
                }

                $candidates[$user->id] = [
                    'id' => $user->id,
                    'full_name' => $user->full_name,
                    'role_label' => 'Branch Manager',
                    'avatar_data_url' => $user->avatar_data_url,
                ];
            }

            return [array_values($candidates), ['Branch Manager']];
        }

        // Tier 2+: Tenant Admins, Co-Admins, and Active Deputies (excluding home-branch conflict per SodRuleEngine::deputyConflictGuard)
        $taIds = $this->notifications->tenantAdminUserIds($tenant->id);
        $deputyIds = $this->notifications->activeDeputyUserIds($tenant->id);
        $allIds = array_values(array_unique(array_merge($taIds, $deputyIds)));

        if ($allIds === []) {
            return [[], ['Tenant Admin']];
        }

        $users = User::query()
            ->with('roles')
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->whereIn('id', $allIds)
            ->get();

        $taIdSet = array_flip($taIds);
        $deputyIdSet = array_flip($deputyIds);
        $candidates = [];

        foreach ($users as $user) {
            $isTa = isset($taIdSet[$user->id]);
            $isDeputy = isset($deputyIdSet[$user->id]);

            if (! $isTa && $isDeputy) {
                // Mirrors SodRuleEngine::deputyConflictGuard: Deputy cannot approve own home branch transactions
                if ($branchId !== null && $branchId !== '' && $user->branch_id === $branchId) {
                    continue;
                }
            }

            $roleLabel = $isTa
                ? $this->primaryRoleLabel($user, ['TENANT_ADMIN', 'CO_ADMIN'])
                : 'Active Deputy';

            $candidates[$user->id] = [
                'id' => $user->id,
                'full_name' => $user->full_name,
                'role_label' => $roleLabel,
                'avatar_data_url' => $user->avatar_data_url,
            ];
        }

        return [array_values($candidates), ['Tenant Admin']];
    }

    /**
     * @param  list<string>  $requiredPermissions
     * @param  list<string>  $requiredRoleCodes
     * @return array{0: list<array{id: string, full_name: string, role_label: string, avatar_data_url: ?string}>, 1: list<string>}
     */
    private function resolveOperationalCandidates(
        Tenant $tenant,
        ?string $branchId,
        array $requiredPermissions,
        array $requiredRoleCodes,
        bool $isMutation,
    ): array {
        $normalizedRoleCodes = array_values(array_unique(array_map(
            static fn (string $code): string => strtoupper(trim($code)),
            $requiredRoleCodes,
        )));

        $query = User::query()
            ->with(['roles.permissions'])
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE');

        if ($branchId !== null && $branchId !== '') {
            $query->where(static function ($q) use ($branchId): void {
                $q->where('branch_id', $branchId)
                    ->orWhere('acting_as_bm_branch_id', $branchId);
            });
        }

        /** @var Collection<int, User> $users */
        $users = $query->get();

        $explicitlyTargetsTa = in_array('TENANT_ADMIN', $normalizedRoleCodes, true)
            || in_array('CO_ADMIN', $normalizedRoleCodes, true);
        $targetsBmRole = in_array('BRANCH_MANAGER', $normalizedRoleCodes, true);

        $candidates = [];
        foreach ($users as $user) {
            $isTa = $user->isTenantAdmin();
            $taCanMutateBranch = $tenant->status === 'TRIAL'
                || ($tenant->sod_profile !== 'STRICT' && $branchId !== null && $user->acting_as_bm_branch_id === $branchId);

            if ($normalizedRoleCodes !== []) {
                $userRoleCodes = $user->roleCodes();
                $matchedRole = array_intersect($normalizedRoleCodes, $userRoleCodes) !== [];
                $matchedActingBm = $targetsBmRole && $isTa && $taCanMutateBranch && $user->acting_as_bm_branch_id === $branchId;

                if (! $matchedRole && ! $matchedActingBm) {
                    continue;
                }

                if ($isMutation && $isTa && ! $explicitlyTargetsTa && ! $taCanMutateBranch) {
                    continue;
                }

                $roleLabel = $matchedActingBm && ! $matchedRole
                    ? 'Branch Manager'
                    : $this->primaryRoleLabel($user, $normalizedRoleCodes);
            } else {
                if ($isMutation && $isTa && ! $taCanMutateBranch) {
                    continue;
                }

                if (! $this->userHasAnyPermission($user, $requiredPermissions)) {
                    continue;
                }

                $roleLabel = $this->matchingPermissionRoleLabel($user, $requiredPermissions);
            }

            $candidates[$user->id] = [
                'id' => $user->id,
                'full_name' => $user->full_name,
                'role_label' => $roleLabel,
                'avatar_data_url' => $user->avatar_data_url,
            ];
        }

        $fallbackLabels = $normalizedRoleCodes !== []
            ? array_values(array_map(fn (string $c): string => $this->formatRoleCode($c), $normalizedRoleCodes))
            : ['Assigned Staff'];

        return [array_values($candidates), $fallbackLabels];
    }

    /**
     * Mirrors OperationalAccessGuard::hasAnyPermission using already-loaded relations.
     *
     * @param  list<string>  $requiredPermissions
     */
    private function userHasAnyPermission(User $user, array $requiredPermissions): bool
    {
        if ($requiredPermissions === []) {
            return false;
        }

        $allowTestFallback = app()->environment('testing')
            && (bool) config('japra.allow_test_permission_fallback', true);

        foreach ($user->roles as $role) {
            $dbCodes = $role->permissions->pluck('code')->all();
            if (array_intersect($requiredPermissions, $dbCodes) !== []) {
                return true;
            }

            if ($allowTestFallback) {
                $defaults = PermissionCatalog::defaultPermissionsForRole((string) $role->code);
                if (array_intersect($requiredPermissions, $defaults) !== []) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * @param  list<string>  $requiredPermissions
     */
    private function matchingPermissionRoleLabel(User $user, array $requiredPermissions): string
    {
        $allowTestFallback = app()->environment('testing')
            && (bool) config('japra.allow_test_permission_fallback', true);

        foreach ($user->roles as $role) {
            $dbCodes = $role->permissions->pluck('code')->all();
            if (array_intersect($requiredPermissions, $dbCodes) !== []) {
                return $this->formatRole($role);
            }

            if ($allowTestFallback) {
                $defaults = PermissionCatalog::defaultPermissionsForRole((string) $role->code);
                if (array_intersect($requiredPermissions, $defaults) !== []) {
                    return $this->formatRole($role);
                }
            }
        }

        return $this->primaryRoleLabel($user);
    }

    /**
     * @param  list<string>  $preferredCodes
     */
    private function primaryRoleLabel(User $user, array $preferredCodes = []): string
    {
        if ($preferredCodes !== []) {
            foreach ($user->roles as $role) {
                if (in_array(strtoupper((string) $role->code), $preferredCodes, true)) {
                    return $this->formatRole($role);
                }
            }
        }

        $firstRole = $user->roles->first();

        return $firstRole instanceof Role ? $this->formatRole($firstRole) : 'Team Member';
    }

    private function formatRole(Role $role): string
    {
        $code = strtoupper((string) $role->code);
        if (isset(self::BUILT_IN_ROLE_LABELS[$code])) {
            return self::BUILT_IN_ROLE_LABELS[$code];
        }

        $name = trim((string) $role->name);
        if ($name !== '') {
            return $name;
        }

        return $this->formatRoleCode($code);
    }

    private function formatRoleCode(string $code): string
    {
        $upper = strtoupper(trim($code));
        if (isset(self::BUILT_IN_ROLE_LABELS[$upper])) {
            return self::BUILT_IN_ROLE_LABELS[$upper];
        }

        return ucwords(strtolower(str_replace('_', ' ', $upper)));
    }
}
