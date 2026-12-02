<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Tenant;
use App\Models\User;

/**
 * Builds branch manager and cashier PBKDF2 PIN verifier packs for offline POS verification.
 */
final class PosPinVerifierPackBuilder
{
    /**
     * @return array{
     *   verifiers_version: int,
     *   revoked_manager_ids: list<string>,
     *   manager_pin_verifiers: list<array<string, mixed>>,
     *   cashier_pin_verifiers: list<array<string, mixed>>
     * }
     */
    public function buildBranchPinVerifiers(Tenant $tenant, string $branchId): array
    {
        $users = User::query()
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->where(static function ($q) use ($branchId): void {
                $q->where('branch_id', $branchId)
                    ->orWhere('acting_as_bm_branch_id', $branchId);
            })
            ->with('roles')
            ->get();

        $managers = [];
        $cashiers = [];
        $revokedIds = [];
        $maxVersion = 1;

        foreach ($users as $u) {
            $version = (int) $u->pin_verifiers_version;
            if ($version > $maxVersion) {
                $maxVersion = $version;
            }
            if ($u->pos_pin_rotated_at !== null && $version > 1) {
                $revokedIds[] = $u->id;
            }
            if (empty($u->pos_pin_pbkdf2_hash) || empty($u->pos_pin_pbkdf2_salt)) {
                continue;
            }

            $entry = [
                'user_id' => $u->id,
                'full_name' => $u->full_name,
                'staff_id' => $u->staff_id,
                'pin_verifiers_version' => $version,
                'salt' => $u->pos_pin_pbkdf2_salt,
                'iterations' => (int) ($u->pos_pin_pbkdf2_iterations ?: 600000),
                'verifier_hash' => $u->pos_pin_pbkdf2_hash,
                'rotated_at' => $u->pos_pin_rotated_at?->toIso8601String(),
            ];

            if ($u->hasRole('BRANCH_MANAGER') || $u->acting_as_bm_branch_id === $branchId) {
                $managers[] = $entry;
            }
            if ($u->hasRole('CASHIER') || $u->hasRole('BRANCH_MANAGER')) {
                $cashiers[] = $entry;
            }
        }

        return [
            'verifiers_version' => $maxVersion,
            'revoked_manager_ids' => array_values(array_unique($revokedIds)),
            'manager_pin_verifiers' => $managers,
            'cashier_pin_verifiers' => $cashiers,
        ];
    }
}
