<?php

declare(strict_types=1);

namespace App\Services\Workspace;

use App\Models\Branch;
use App\Models\BusinessUnit;
use App\Models\Tenant;

/**
 * Resolves effective brand name, legal subtitle visibility, logo, and branch contact
 * details across Tenant -> BusinessUnit -> Branch for documents and receipts.
 */
final class BrandIdentityResolver
{
    /**
     * @return array{
     *   brand_name: string,
     *   legal_name: string,
     *   show_legal_subtitle: bool,
     *   logo_data_url: ?string,
     *   branch_name: ?string,
     *   branch_code: ?string,
     *   branch_address: ?string,
     *   branch_phone: ?string
     * }
     */
    public function resolve(Tenant $tenant, ?BusinessUnit $unit = null, ?Branch $branch = null): array
    {
        $unitBrand = trim((string) ($unit?->brand_name ?? ''));
        $tenantDisplay = trim((string) ($tenant->display_name ?? ''));
        $tenantLegal = trim((string) ($tenant->legal_name ?? ''));

        $brandName = $unitBrand !== ''
            ? $unitBrand
            : ($tenantDisplay !== '' ? $tenantDisplay : ($tenantLegal !== '' ? $tenantLegal : 'JapraERP'));

        $legalName = $tenantLegal !== '' ? $tenantLegal : $brandName;
        $showLegalSubtitle = $legalName !== '' && mb_strtolower($legalName) !== mb_strtolower($brandName);

        $unitLogo = is_string($unit?->logo_data_url) && trim($unit->logo_data_url) !== ''
            ? trim($unit->logo_data_url)
            : null;
        $tenantLogo = is_string($tenant->logo_data_url) && trim($tenant->logo_data_url) !== ''
            ? trim($tenant->logo_data_url)
            : null;
        $logoDataUrl = $unitLogo ?? $tenantLogo;

        $branchName = is_string($branch?->name) && trim($branch->name) !== '' ? trim($branch->name) : null;
        $branchCode = is_string($branch?->code) && trim($branch->code) !== '' ? trim($branch->code) : null;
        $branchAddress = is_string($branch?->address) && trim($branch->address) !== '' ? trim($branch->address) : null;
        $branchPhone = is_string($branch?->phone_number) && trim($branch->phone_number) !== '' ? trim($branch->phone_number) : null;

        return [
            'brand_name' => $brandName,
            'legal_name' => $legalName,
            'show_legal_subtitle' => $showLegalSubtitle,
            'logo_data_url' => $logoDataUrl,
            'branch_name' => $branchName,
            'branch_code' => $branchCode,
            'branch_address' => $branchAddress,
            'branch_phone' => $branchPhone,
        ];
    }

    /**
     * Serializes brand identity + raw branch metadata fields for ERP document JSON responses.
     *
     * @return array<string, mixed>
     */
    public function resolveApiPayload(Tenant $tenant, ?Branch $branch = null): array
    {
        $brand = $this->resolve($tenant, $branch?->businessUnit, $branch);

        return [
            'branch_code' => $branch?->code,
            'branch_name' => $branch?->name,
            'branch_address' => $branch?->address,
            'branch_phone' => $branch?->phone_number,
            'brand_name' => $brand['brand_name'],
            'legal_name' => $brand['legal_name'],
            'show_legal_subtitle' => $brand['show_legal_subtitle'],
            'logo_data_url' => $brand['logo_data_url'],
        ];
    }
}
