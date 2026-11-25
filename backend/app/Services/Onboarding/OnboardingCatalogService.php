<?php

declare(strict_types=1);

namespace App\Services\Onboarding;

/**
 * Canonical onboarding catalog for module/role recommendations, manager limit presets,
 * and SoD role-combination warnings (PRD 03 §6.2 & PRD 13 §3).
 */
final class OnboardingCatalogService
{
    /** @var list<string> */
    public const APPROVAL_TRANSACTION_TYPES = [
        'PURCHASE_ORDER',
        'SUPPLIER_BILL',
        'B2B_SALES',
        'POS_VOID',
        'STOCK_ADJUSTMENT',
    ];

    /** @var array<string, array{manager_limit: string, hard_cap: string, label: string}> */
    public const MANAGER_LIMIT_PRESETS = [
        'CONSERVATIVE' => [
            'manager_limit' => '5000000.0000',
            'hard_cap' => '25000000.0000',
            'label' => 'Konservatif (Rp 5 jt / Hard Cap Rp 25 jt)',
        ],
        'MODERATE' => [
            'manager_limit' => '10000000.0000',
            'hard_cap' => '50000000.0000',
            'label' => 'Sedang — Rekomendasi (Rp 10 jt / Hard Cap Rp 50 jt)',
        ],
        'FLEXIBLE' => [
            'manager_limit' => '25000000.0000',
            'hard_cap' => '125000000.0000',
            'label' => 'Longgar (Rp 25 jt / Hard Cap Rp 125 jt)',
        ],
        'CONFIGURE_LATER' => [
            'manager_limit' => '10000000.0000',
            'hard_cap' => '50000000.0000',
            'label' => 'Atur Nanti (Default Sedang: Rp 10 jt / Rp 50 jt)',
        ],
    ];

    /** @var list<array{0: string, 1: string, 2: bool}> [roleA, roleB, strictBlocked] */
    private const RISKY_ROLE_PAIRS = [
        ['HR_PAYROLL', 'ACCOUNTANT', false],
        ['ACCOUNTANT', 'PURCHASING', false],
        ['PURCHASING', 'WAREHOUSE_STAFF', false],
        ['SALES_STAFF', 'WAREHOUSE_STAFF', false],
        ['BRANCH_MANAGER', 'CASHIER', true],
        ['HR_PAYROLL', 'BRANCH_MANAGER', false],
        ['SALES_STAFF', 'ACCOUNTANT', false],
        ['BRANCH_MANAGER', 'ACCOUNTANT', false],
        ['BRANCH_MANAGER', 'PURCHASING', false],
        ['BRANCH_MANAGER', 'WAREHOUSE_STAFF', false],
        ['WAREHOUSE_STAFF', 'ACCOUNTANT', false],
    ];

    /**
     * Returns canonical core modules, default/optional addons, and default branch roles per unit_type (PRD 13 Step 4).
     *
     * @return array{core_modules: list<string>, default_addons: list<string>, optional_addons: list<string>, default_roles: list<string>}
     */
    public function catalogForUnitType(string $unitType): array
    {
        return match (strtoupper($unitType)) {
            'SERVICES' => [
                'core_modules' => ['APPROVALS', 'DASHBOARD', 'SALES_SERVICES', 'PURCHASING_NON_STOCK', 'FINANCE', 'HR_PAYROLL'],
                'default_addons' => ['PROJECTS', 'CRM'],
                'optional_addons' => ['POS', 'ASSET_MAINTENANCE'],
                'default_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT', 'PURCHASING', 'HR_PAYROLL', 'SALES_STAFF', 'PROJECT_STAFF'],
            ],
            'MANUFACTURING' => [
                'core_modules' => ['APPROVALS', 'DASHBOARD', 'SALES', 'PURCHASING', 'INVENTORY', 'FINANCE', 'HR_PAYROLL'],
                'default_addons' => ['MANUFACTURING_BOM_WO', 'ASSET_MAINTENANCE'],
                'optional_addons' => ['CRM'],
                'default_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT', 'PURCHASING', 'WAREHOUSE_STAFF', 'HR_PAYROLL', 'SALES_STAFF'],
            ],
            'AGENCY' => [
                'core_modules' => ['APPROVALS', 'DASHBOARD', 'SALES_MILESTONE', 'PURCHASING_SERVICES', 'FINANCE', 'HR_PAYROLL'],
                'default_addons' => ['PROJECTS', 'CRM'],
                'optional_addons' => ['ASSET_MAINTENANCE'],
                'default_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT', 'HR_PAYROLL', 'SALES_STAFF', 'PROJECT_STAFF'],
            ],
            default => [
                'core_modules' => ['APPROVALS', 'DASHBOARD', 'SALES', 'PURCHASING', 'INVENTORY', 'FINANCE', 'HR_PAYROLL'],
                'default_addons' => ['POS', 'CRM', 'SALES_CHANNELS'],
                'optional_addons' => ['ASSET_MAINTENANCE'],
                'default_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT', 'PURCHASING', 'WAREHOUSE_STAFF', 'HR_PAYROLL', 'CASHIER'],
            ],
        };
    }

    /**
     * Evaluates multi-role SoD conflicts for a staff invitation (PRD 03 §6.2 & PRD 13 Step 6).
     *
     * @param  list<string>  $roleCodes
     * @return list<array{pair: list<string>, severity: 'BLOCK'|'WARNING', message: string}>
     */
    public function detectRoleConflicts(array $roleCodes, string $sodProfile): array
    {
        $normalized = array_values(array_unique(array_map('strtoupper', $roleCodes)));
        $warnings = [];

        foreach (self::RISKY_ROLE_PAIRS as [$roleA, $roleB, $strictBlocked]) {
            if (in_array($roleA, $normalized, true) && in_array($roleB, $normalized, true)) {
                $isBlocked = $strictBlocked && strtoupper($sodProfile) === 'STRICT';
                $warnings[] = [
                    'pair' => [$roleA, $roleB],
                    'severity' => $isBlocked ? 'BLOCK' : 'WARNING',
                    'message' => $isBlocked
                        ? "Combining {$roleA} + {$roleB} is strictly prohibited under STRICT SoD profile (use Cover Shift instead)."
                        : "SoD Warning: Combining {$roleA} + {$roleB} spans maker/checker boundaries and will be tracked in SoD Audit Logs.",
                ];
            }
        }

        return $warnings;
    }

    /**
     * Exact decimal multiplication by 5 using bcmath-safe integer arithmetic (NUMERIC(19,4)).
     */
    public function computeHardCap(string $managerLimit): string
    {
        $clean = trim($managerLimit);
        if (! preg_match('/^\d+(\.\d{1,4})?$/', $clean)) {
            return '50000000.0000';
        }

        $parts = explode('.', $clean);
        $whole = (int) $parts[0];
        $frac = isset($parts[1]) ? str_pad($parts[1], 4, '0') : '0000';
        $scaled = ($whole * 10000) + (int) $frac;
        $hardCapScaled = $scaled * 5;

        $hardWhole = intdiv($hardCapScaled, 10000);
        $hardFrac = str_pad((string) ($hardCapScaled % 10000), 4, '0', STR_PAD_LEFT);

        return "{$hardWhole}.{$hardFrac}";
    }
}

