<?php

declare(strict_types=1);

namespace App\Services\Workspace;

use App\Models\Role;
use App\Services\Auth\BuiltInRoles;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Shared guard checks, role helpers, and session revocation for workspace member management.
 */
final class MemberGuardService
{
    /**
     * @param  list<string>  $roleIds
     * @param  list<string>  $roleCodes
     * @return Collection<int, Role>
     */
    public function resolveTenantRoles(string $tenantId, array $roleIds, array $roleCodes): Collection
    {
        if ($roleIds === [] && $roleCodes === []) {
            return collect();
        }

        return Role::where('tenant_id', $tenantId)
            ->with('permissions')
            ->where(static function ($q) use ($roleIds, $roleCodes): void {
                if ($roleIds !== []) {
                    $q->orWhereIn('id', $roleIds);
                }
                if ($roleCodes !== []) {
                    $q->orWhereIn('code', array_map('strtoupper', $roleCodes));
                }
            })
            ->get();
    }

    /**
     * @return list<array{code: string, message: string}>
     */
    public function detectMoveBlockers(string $tenantId, string $memberId): array
    {
        $blockers = [];

        $openShifts = DB::table('pos_shifts')
            ->where('tenant_id', $tenantId)
            ->where('cashier_user_id', $memberId)
            ->where('status', 'OPEN')
            ->get(['id', 'is_cover_shift']);

        foreach ($openShifts as $shift) {
            if ((bool) $shift->is_cover_shift) {
                $blockers[] = [
                    'code' => 'ACTIVE_COVER_SHIFT_IN_PROGRESS',
                    'message' => 'Cannot move or deactivate user: Active Cover Shift is currently in progress. Close the shift first.',
                ];
            } else {
                $blockers[] = [
                    'code' => 'POS_REGISTER_STILL_OPEN',
                    'message' => 'Cannot move or deactivate user: POS Register is currently open. Run Force Close Shift first.',
                ];
            }
        }

        return $blockers;
    }

    public function openShortageClaimBalance(string $tenantId, string $memberId): float
    {
        return (float) DB::table('employee_shortage_claims')
            ->where('tenant_id', $tenantId)
            ->where('employee_user_id', $memberId)
            ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED'])
            ->where('remaining_balance', '>', 0)
            ->sum('remaining_balance');
    }

    /**
     * @param  Collection<int, Role>  $roles
     */
    public function isDirectStaffIdEligible(Collection $roles): bool
    {
        if ($roles->isEmpty()) {
            return false;
        }

        return $roles->every(static function (Role $role): bool {
            $base = strtoupper((string) ($role->base_built_in_code ?: $role->code));

            return in_array($base, BuiltInRoles::NON_EMAIL_ELIGIBLE_ROLES, true);
        });
    }

    /**
     * @param  Collection<int, Role>  $roles
     */
    public function requiresPosPin(Collection $roles): bool
    {
        return $roles->contains(static function (Role $role): bool {
            $base = strtoupper((string) ($role->base_built_in_code ?: $role->code));

            return in_array($base, ['CASHIER', 'BRANCH_MANAGER'], true);
        });
    }

    /**
     * @param  Collection<int, Role>  $roles
     */
    public function syncMemberRoles(string $tenantId, string $memberId, Collection $roles, bool $replaceExisting = true): void
    {
        if ($replaceExisting) {
            DB::table('role_user')
                ->where('tenant_id', $tenantId)
                ->where('user_id', $memberId)
                ->delete();
        }

        DB::table('role_user')->insert(
            $roles->map(static fn (Role $role): array => [
                'tenant_id' => $tenantId,
                'user_id' => $memberId,
                'role_id' => $role->id,
            ])->all(),
        );
    }

    public function revokeMemberSessions(string $memberId): void
    {
        DB::table('sessions')->where('user_id', $memberId)->delete();
        DB::table('personal_access_tokens')->where('tokenable_id', $memberId)->delete();
    }
}

