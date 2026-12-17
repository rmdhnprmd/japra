<?php

declare(strict_types=1);

namespace App\Services\Workspace;

use App\Models\Branch;
use App\Models\BusinessUnit;
use App\Models\Tenant;

/**
 * Canonical subscription tier quotas & feature entitlements (PRD 02 §5.4 & PRD 14 §2.3).
 */
final class WorkspaceQuotaService
{
    /** @var list<string> */
    public const ALL_UNIT_TYPES = ['RETAIL', 'SERVICES', 'MANUFACTURING', 'AGENCY'];

    /** @var list<string> */
    public const ALL_STANDARD_ADDONS = [
        'POS',
        'MANUFACTURING_BOM_WO',
        'PROJECTS',
        'CRM',
        'ASSET_MAINTENANCE',
        'SALES_CHANNELS',
    ];

    /**
     * Static entitlements per subscription tier.
     *
     * @return array{
     *     tier: string,
     *     max_business_units: int|null,
     *     max_branches: int|null,
     *     max_pos_devices_per_branch: int|null,
     *     allowed_unit_types: list<string>,
     *     allowed_addons: list<string>,
     *     can_create_custom_roles: bool,
     *     can_inter_unit_requisition: bool,
     *     can_export_audit: bool
     * }
     */
    public function entitlementsForTier(string $tier): array
    {
        $normalized = strtoupper($tier);

        return match ($normalized) {
            'TRIAL' => [
                'tier' => 'TRIAL',
                'max_business_units' => 1,
                'max_branches' => 1,
                'max_pos_devices_per_branch' => 2,
                'allowed_unit_types' => self::ALL_UNIT_TYPES,
                'allowed_addons' => self::ALL_STANDARD_ADDONS,
                'can_create_custom_roles' => true,
                'can_inter_unit_requisition' => false,
                'can_export_audit' => true,
            ],
            'BASIC' => [
                'tier' => 'BASIC',
                'max_business_units' => 2,
                'max_branches' => 4,
                'max_pos_devices_per_branch' => 2,
                'allowed_unit_types' => ['RETAIL', 'SERVICES'],
                'allowed_addons' => ['POS'],
                'can_create_custom_roles' => false,
                'can_inter_unit_requisition' => false,
                'can_export_audit' => false,
            ],
            'BUSINESS' => [
                'tier' => 'BUSINESS',
                'max_business_units' => 3,
                'max_branches' => 9,
                'max_pos_devices_per_branch' => 5,
                'allowed_unit_types' => self::ALL_UNIT_TYPES,
                'allowed_addons' => self::ALL_STANDARD_ADDONS,
                'can_create_custom_roles' => true,
                'can_inter_unit_requisition' => true,
                'can_export_audit' => true,
            ],
            'ENTERPRISE', 'CUSTOM' => [
                'tier' => $normalized,
                'max_business_units' => null,
                'max_branches' => null,
                'max_pos_devices_per_branch' => null,
                'allowed_unit_types' => self::ALL_UNIT_TYPES,
                'allowed_addons' => self::ALL_STANDARD_ADDONS,
                'can_create_custom_roles' => true,
                'can_inter_unit_requisition' => true,
                'can_export_audit' => true,
            ],
            default => $this->entitlementsForTier('TRIAL'),
        };
    }

    /**
     * Live tenant usage + remaining quota summary.
     *
     * @return array<string, mixed>
     */
    public function summaryForTenant(Tenant $tenant): array
    {
        $entitlements = $this->entitlementsForTier($tenant->subscription_tier);
        $overrides = is_array($tenant->contract_quota_overrides) ? $tenant->contract_quota_overrides : [];

        $activeUnits = BusinessUnit::where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->count();

        $activeBranches = Branch::where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->count();

        $maxUnits = array_key_exists('max_business_units', $overrides) && is_numeric($overrides['max_business_units'])
            ? (int) $overrides['max_business_units']
            : $entitlements['max_business_units'];
        $maxBranches = array_key_exists('max_branches', $overrides) && is_numeric($overrides['max_branches'])
            ? (int) $overrides['max_branches']
            : $entitlements['max_branches'];
        $maxPosDevicesPerBranch = array_key_exists('max_pos_devices_per_branch', $overrides) && is_numeric($overrides['max_pos_devices_per_branch'])
            ? (int) $overrides['max_pos_devices_per_branch']
            : $entitlements['max_pos_devices_per_branch'];

        return [
            'tier' => $entitlements['tier'],
            'active_business_units' => $activeUnits,
            'max_business_units' => $maxUnits,
            'remaining_business_units' => $maxUnits === null ? null : max(0, $maxUnits - $activeUnits),
            'active_branches' => $activeBranches,
            'max_branches' => $maxBranches,
            'remaining_branches' => $maxBranches === null ? null : max(0, $maxBranches - $activeBranches),
            'max_pos_devices_per_branch' => $maxPosDevicesPerBranch,
            'allowed_unit_types' => $entitlements['allowed_unit_types'],
            'allowed_addons' => $entitlements['allowed_addons'],
            'can_create_custom_roles' => $entitlements['can_create_custom_roles'],
            'can_inter_unit_requisition' => $entitlements['can_inter_unit_requisition'],
            'can_export_audit' => $entitlements['can_export_audit'],
        ];
    }

    public function canAddBusinessUnit(Tenant $tenant): bool
    {
        $summary = $this->summaryForTenant($tenant);

        return $summary['max_business_units'] === null
            || $summary['active_business_units'] < $summary['max_business_units'];
    }

    public function canAddBranch(Tenant $tenant): bool
    {
        $summary = $this->summaryForTenant($tenant);

        return $summary['max_branches'] === null
            || $summary['active_branches'] < $summary['max_branches'];
    }

    public function isUnitTypeAllowed(Tenant $tenant, string $unitType): bool
    {
        $entitlements = $this->entitlementsForTier($tenant->subscription_tier);

        return in_array(strtoupper($unitType), $entitlements['allowed_unit_types'], true);
    }

    public function isAddonAllowed(Tenant $tenant, string $addonCode): bool
    {
        $entitlements = $this->entitlementsForTier($tenant->subscription_tier);

        return in_array(strtoupper($addonCode), $entitlements['allowed_addons'], true);
    }
}
