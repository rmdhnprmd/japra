<?php

declare(strict_types=1);

namespace App\Services\Sod;

use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Evaluates multi-role combinations & cross-marker SoD conflicts (PRD 03 §6.2 & PRD 14 §3 Step 3).
 */
final class RoleCombinationEvaluator
{
    /**
     * Canonical risky pairs: [roleA, roleB, strictBlocked, impactMessage].
     *
     * @var list<array{0: string, 1: string, 2: bool, 3: string}>
     */
    private const RISKY_PAIRS = [
        [
            'BRANCH_MANAGER',
            'CASHIER',
            true,
            'Pada Profil Ketat, Manajer Cabang dilarang merangkap Kasir permanen. Gunakan mekanisme darurat Cover Shift (maks. 12 jam).',
        ],
        [
            'PURCHASING',
            'WAREHOUSE_STAFF',
            false,
            'Pengguna dilarang menerima barang fisik (GRN) atas Purchase Order yang dibuatnya sendiri (rule_code: SOD_SELF_APPROVAL).',
        ],
        [
            'ACCOUNTANT',
            'PURCHASING',
            false,
            'Pengguna dilarang memeriksa 3-way match atau membayar tagihan atas draf yang dibuatnya sendiri. Transaksi dialihkan ke pemeriksa independen.',
        ],
        [
            'HR_PAYROLL',
            'ACCOUNTANT',
            false,
            'Langkah 2 Verifikasi Penggajian dilewati otomatis dan langsung dieskalasikan ke Tenant Admin jika pengguna ini yang menyusun draf gaji.',
        ],
        [
            'SALES_STAFF',
            'ACCOUNTANT',
            false,
            'Pengguna dilarang memverifikasi pelunasan piutang (Verify AR) atas SO atau faktur buatannya sendiri.',
        ],
        [
            'SALES_STAFF',
            'WAREHOUSE_STAFF',
            false,
            'Pengguna dilarang memproses surat jalan (Delivery Order) atau menerima retur fisik atas pesanan penjualannya sendiri.',
        ],
        [
            'BRANCH_MANAGER',
            'ACCOUNTANT',
            false,
            'Draf transaksi atau jurnal buatan Manajer Cabang tidak dapat disetujui sendiri dan otomatis dieskalasikan ke Tenant Admin.',
        ],
        [
            'BRANCH_MANAGER',
            'PURCHASING',
            false,
            'PO atau draf pembelian buatan Manajer Cabang tidak dapat disetujui sendiri dan otomatis naik ke Tenant Admin.',
        ],
        [
            'BRANCH_MANAGER',
            'WAREHOUSE_STAFF',
            false,
            'Opname, transfer, atau GRN buatan Manajer Cabang tidak dapat disetujui sendiri dan otomatis naik ke Tenant Admin.',
        ],
        [
            'BRANCH_MANAGER',
            'HR_PAYROLL',
            false,
            'Baris gaji Manajer Cabang tetap dipisahkan otomatis ke sub-batch Executive Payroll dan tidak dapat disetujui sendiri.',
        ],
        [
            'WAREHOUSE_STAFF',
            'ACCOUNTANT',
            false,
            'Penerimaan/opname fisik, pengelolaan aset tetap, dan rekonsiliasi akuntansi berada pada satu pengguna; penyesuaian stok maupun verifikasi disposal aset wajib melalui pemeriksa independen.',
        ],
        [
            'PROJECT_STAFF',
            'ACCOUNTANT',
            false,
            'Pengguna dilarang mengajukan tagihan milestone atau timesheet proyek sekaligus memverifikasi/menerbitkan faktur atas dokumen buatannya sendiri (SOD_SELF_APPROVAL).',
        ],
        [
            'PROJECT_STAFF',
            'BRANCH_MANAGER',
            false,
            'Milestone billing atau timesheet proyek buatan Manajer Cabang tidak dapat disetujui sendiri dan otomatis dieskalasikan ke Tenant Admin.',
        ],
    ];

    /**
     * Evaluate a set of Role models (including custom roles resolved to base_built_in_code + task markers).
     *
     * @param  Collection<int, Role>  $roles
     * @return array{
     *     status: 'CLEAN'|'WARNING'|'BLOCKED',
     *     has_blocking_conflict: bool,
     *     conflicts: list<array{pair: list<string>, severity: 'BLOCK'|'WARNING', source: 'ROLE_PAIR'|'TASK_MARKER', message: string}>
     * }
     */
    public function evaluateRoles(Collection $roles, string $sodProfile): array
    {
        $resolvedBaseCodes = $roles
            ->map(static fn (Role $role): string => strtoupper((string) ($role->base_built_in_code ?: $role->code)))
            ->unique()
            ->values()
            ->all();

        $conflicts = $this->evaluateRoleCodes($resolvedBaseCodes, $sodProfile)['conflicts'];

        // Also detect cross-marker conflicts (Create vs Receive/Verify/Approve/Pay/Reconcile) inside the same module
        // when custom roles combine permissions across maker/checker boundaries.
        $markersByModule = [];
        foreach ($roles as $role) {
            foreach ($role->permissions as $permission) {
                $module = (string) $permission->module;
                $marker = (string) $permission->task_marker;
                $markersByModule[$module][$marker] = true;
            }
        }

        $checkerMarkers = ['Receive', 'Verify', 'Approve', 'Pay', 'Reconcile'];
        foreach ($markersByModule as $module => $markersMap) {
            if (! isset($markersMap['Create'])) {
                continue;
            }

            $overlappingCheckers = array_values(array_intersect($checkerMarkers, array_keys($markersMap)));
            if ($overlappingCheckers !== [] && count($roles) > 1) {
                $markerLabel = implode('/', $overlappingCheckers);
                $conflicts[] = [
                    'pair' => ["{$module}:Create", "{$module}:{$markerLabel}"],
                    'severity' => 'WARNING',
                    'source' => 'TASK_MARKER',
                    'message' => "Kombinasi izin modul {$module} menggabungkan penanda tugas Create dengan {$markerLabel}. Aksi self-approval akan diblokir di server (SOD_SELF_APPROVAL).",
                ];
            }
        }

        return $this->summarize($conflicts);
    }

    /**
     * Evaluate raw built-in role codes against the tenant's SoD profile.
     *
     * @param  list<string>  $roleCodes
     * @return array{
     *     status: 'CLEAN'|'WARNING'|'BLOCKED',
     *     has_blocking_conflict: bool,
     *     conflicts: list<array{pair: list<string>, severity: 'BLOCK'|'WARNING', source: 'ROLE_PAIR'|'TASK_MARKER', message: string}>
     * }
     */
    public function evaluateRoleCodes(array $roleCodes, string $sodProfile): array
    {
        $normalized = array_values(array_unique(array_map('strtoupper', $roleCodes)));
        $isStrict = strtoupper($sodProfile) === 'STRICT';
        $conflicts = [];

        foreach (self::RISKY_PAIRS as [$roleA, $roleB, $strictBlocked, $impactMessage]) {
            if (in_array($roleA, $normalized, true) && in_array($roleB, $normalized, true)) {
                $blocked = $strictBlocked && $isStrict;
                $conflicts[] = [
                    'pair' => [$roleA, $roleB],
                    'severity' => $blocked ? 'BLOCK' : 'WARNING',
                    'source' => 'ROLE_PAIR',
                    'message' => $impactMessage,
                ];
            }
        }

        return $this->summarize($conflicts);
    }

    /**
     * Scans all active multi-role members in a workspace and returns those with SoD conflicts.
     *
     * @return list<array{
     *     user_id: string,
     *     full_name: string,
     *     branch_name: ?string,
     *     roles: list<string>,
     *     conflicts: list<array{pair: list<string>, severity: 'BLOCK'|'WARNING', source: 'ROLE_PAIR'|'TASK_MARKER', message: string}>,
     *     warnings: list<array{pair: list<string>, severity: 'BLOCK'|'WARNING', source: 'ROLE_PAIR'|'TASK_MARKER', message: string}>,
     *     hard_blocks: list<array{pair: list<string>, severity: 'BLOCK'|'WARNING', source: 'ROLE_PAIR'|'TASK_MARKER', message: string}>
     * }>
     */
    public function scanWorkspaceConflicts(Tenant $tenant): array
    {
        $members = User::query()
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->with(['roles.permissions', 'branch:id,name,code'])
            ->get();

        $results = [];
        foreach ($members as $member) {
            if ($member->roles->count() < 2) {
                continue;
            }

            $eval = $this->evaluateRoles($member->roles, $tenant->sod_profile);
            if ($eval['conflicts'] === []) {
                continue;
            }

            $results[] = [
                'user_id' => $member->id,
                'full_name' => $member->full_name,
                'branch_name' => $member->branch?->name,
                'roles' => $member->roles->pluck('code')->values()->all(),
                'conflicts' => $eval['conflicts'],
                'warnings' => array_values(array_filter(
                    $eval['conflicts'],
                    static fn (array $c): bool => ($c['severity'] ?? '') === 'WARNING',
                )),
                'hard_blocks' => array_values(array_filter(
                    $eval['conflicts'],
                    static fn (array $c): bool => ($c['severity'] ?? '') === 'BLOCK',
                )),
            ];
        }

        return $results;
    }

    /**
     * @param  list<array{pair: list<string>, severity: 'BLOCK'|'WARNING', source: 'ROLE_PAIR'|'TASK_MARKER', message: string}>  $conflicts
     * @return array{
     *     status: 'CLEAN'|'WARNING'|'BLOCKED',
     *     has_blocking_conflict: bool,
     *     conflicts: list<array{pair: list<string>, severity: 'BLOCK'|'WARNING', source: 'ROLE_PAIR'|'TASK_MARKER', message: string}>
     * }
     */
    private function summarize(array $conflicts): array
    {
        $hasBlock = false;
        foreach ($conflicts as $conflict) {
            if ($conflict['severity'] === 'BLOCK') {
                $hasBlock = true;
                break;
            }
        }

        return [
            'status' => $hasBlock ? 'BLOCKED' : ($conflicts !== [] ? 'WARNING' : 'CLEAN'),
            'has_blocking_conflict' => $hasBlock,
            'conflicts' => $conflicts,
        ];
    }
}
