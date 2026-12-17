<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\Supplier;
use App\Models\TaxMapping;
use App\Models\Tenant;
use App\Models\WithholdingTaxCertificate;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Shared\DocumentNumberGenerator;
use Symfony\Component\Uid\Uuid;

/**
 * Resolves Indonesian Withholding Tax (PPh 23, PPh 4(2), PPh 22) rates using NPWP vs non-NPWP rules,
 * computes withheld amounts, maps payable GL accounts, and records e-Bupot Unifikasi certificates.
 */
final class WithholdingTaxResolverService
{
    /** @var list<string> */
    public const CATEGORIES = ['PPH_23', 'PPH_4_2', 'PPH_22'];

    /**
     * @var array<string, array{rate_npwp: float, rate_non_npwp: float, object_code: string, coa_code: string}>
     */
    private const STATUTORY_DEFAULTS = [
        'PPH_23' => [
            'rate_npwp' => 2.0,
            'rate_non_npwp' => 4.0,
            'object_code' => '24-104-01',
            'coa_code' => SystemCoaCatalog::PPH23_PAYABLE,
        ],
        'PPH_4_2' => [
            'rate_npwp' => 10.0,
            'rate_non_npwp' => 10.0,
            'object_code' => '28-403-01',
            'coa_code' => SystemCoaCatalog::PPH4_2_PAYABLE,
        ],
        'PPH_22' => [
            'rate_npwp' => 1.5,
            'rate_non_npwp' => 3.0,
            'object_code' => '22-101-01',
            'coa_code' => SystemCoaCatalog::PPH22_PAYABLE,
        ],
    ];

    /**
     * @var list<array{code: string, name: string, tax_category: string, tax_object_code: string, rate_npwp: float, rate_non_npwp: float}>
     */
    private const DEFAULT_PRESETS = [
        [
            'code' => 'PPH23_JASA',
            'name' => 'PPh 23 — Jasa Teknik / Manajemen / Konsultan / Ekspedisi (2% / 4%)',
            'tax_category' => 'PPH_23',
            'tax_object_code' => '24-104-01',
            'rate_npwp' => 2.0,
            'rate_non_npwp' => 4.0,
        ],
        [
            'code' => 'PPH23_SEWA_ALAT',
            'name' => 'PPh 23 — Sewa Harta / Peralatan Selain Tanah & Bangunan (2% / 4%)',
            'tax_category' => 'PPH_23',
            'tax_object_code' => '24-100-02',
            'rate_npwp' => 2.0,
            'rate_non_npwp' => 4.0,
        ],
        [
            'code' => 'PPH4_2_SEWA_BANGUNAN',
            'name' => 'PPh Final 4(2) — Sewa Tanah &/atau Bangunan (10%)',
            'tax_category' => 'PPH_4_2',
            'tax_object_code' => '28-403-01',
            'rate_npwp' => 10.0,
            'rate_non_npwp' => 10.0,
        ],
        [
            'code' => 'PPH4_2_KONSTRUKSI',
            'name' => 'PPh Final 4(2) — Jasa Pelaksanaan Konstruksi (2.65%)',
            'tax_category' => 'PPH_4_2',
            'tax_object_code' => '28-409-10',
            'rate_npwp' => 2.65,
            'rate_non_npwp' => 2.65,
        ],
        [
            'code' => 'PPH22_IMPOR_API',
            'name' => 'PPh 22 — Impor Menggunakan API (2.5% / 7.5%)',
            'tax_category' => 'PPH_22',
            'tax_object_code' => '22-101-01',
            'rate_npwp' => 2.5,
            'rate_non_npwp' => 7.5,
        ],
        [
            'code' => 'PPH22_PEMBELIAN_BARANG',
            'name' => 'PPh 22 — Pembelian Barang Badan Tertentu (1.5% / 3%)',
            'tax_category' => 'PPH_22',
            'tax_object_code' => '22-100-01',
            'rate_npwp' => 1.5,
            'rate_non_npwp' => 3.0,
        ],
    ];

    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     * @return array{
     *   ok: true,
     *   active: bool,
     *   has_npwp: bool,
     *   tax_mapping_id: ?string,
     *   tax_category: ?string,
     *   tax_object_code: ?string,
     *   tax_rate: ?float,
     *   dpp_amount: float,
     *   withheld_amount: float,
     *   coa_payable_id: ?string,
     *   coa_payable_code: ?string
     * }|array{ok: false, status: int, error: string, message: string}
     */
    public function resolve(string $tenantId, Supplier $supplier, array $input, float $defaultDpp): array
    {
        $hasNpwp = trim((string) ($supplier->tax_id_npwp ?? '')) !== '';
        $mappingId = isset($input['pph_tax_mapping_id']) && trim((string) $input['pph_tax_mapping_id']) !== ''
            ? trim((string) $input['pph_tax_mapping_id'])
            : null;
        $rawCategory = isset($input['pph_tax_category']) && trim((string) $input['pph_tax_category']) !== ''
            ? strtoupper(trim((string) $input['pph_tax_category']))
            : null;
        $explicitAmount = array_key_exists('pph_withheld_amount', $input) && $input['pph_withheld_amount'] !== null
            ? round((float) $input['pph_withheld_amount'], 4)
            : null;

        if ($mappingId === null && $rawCategory === null && ($explicitAmount === null || $explicitAmount < 0.0001)) {
            return [
                'ok' => true,
                'active' => false,
                'has_npwp' => $hasNpwp,
                'tax_mapping_id' => null,
                'tax_category' => null,
                'tax_object_code' => null,
                'tax_rate' => null,
                'dpp_amount' => 0.0,
                'withheld_amount' => 0.0,
                'coa_payable_id' => null,
                'coa_payable_code' => null,
            ];
        }

        $mapping = null;
        if ($mappingId !== null) {
            $mapping = TaxMapping::query()
                ->where('tenant_id', $tenantId)
                ->whereKey($mappingId)
                ->first();

            if (! $mapping instanceof TaxMapping || ! in_array($mapping->tax_category, self::CATEGORIES, true)) {
                return [
                    'ok' => false,
                    'status' => 422,
                    'error' => 'INVALID_PPH_TAX_MAPPING',
                    'message' => 'Selected withholding tax mapping was not found or is not PPh 23 / 4(2) / 22.',
                ];
            }
            $category = $mapping->tax_category;
        } else {
            $category = $rawCategory ?? 'PPH_23';
            if (! in_array($category, self::CATEGORIES, true)) {
                return [
                    'ok' => false,
                    'status' => 422,
                    'error' => 'INVALID_PPH_CATEGORY',
                    'message' => 'Withholding tax category must be PPH_23, PPH_4_2, or PPH_22.',
                ];
            }
        }

        $defaults = self::STATUTORY_DEFAULTS[$category];
        $objectCode = isset($input['pph_tax_object_code']) && trim((string) $input['pph_tax_object_code']) !== ''
            ? trim((string) $input['pph_tax_object_code'])
            : ($mapping?->tax_object_code ?? $defaults['object_code']);

        $dpp = array_key_exists('pph_dpp_amount', $input) && $input['pph_dpp_amount'] !== null && (float) $input['pph_dpp_amount'] > 0.0
            ? round((float) $input['pph_dpp_amount'], 4)
            : round(max(0.0, $defaultDpp), 4);

        if (array_key_exists('pph_tax_rate', $input) && $input['pph_tax_rate'] !== null) {
            $rate = round((float) $input['pph_tax_rate'], 4);
        } elseif ($mapping instanceof TaxMapping) {
            $rate = round((float) ($hasNpwp ? $mapping->rate_npwp : $mapping->rate_non_npwp), 4);
        } else {
            $rate = $hasNpwp ? $defaults['rate_npwp'] : $defaults['rate_non_npwp'];
        }

        $withheld = $explicitAmount !== null
            ? $explicitAmount
            : round($dpp * ($rate / 100.0), 4);

        return [
            'ok' => true,
            'active' => $withheld >= 0.0001 || $mappingId !== null || $rawCategory !== null,
            'has_npwp' => $hasNpwp,
            'tax_mapping_id' => $mapping?->id,
            'tax_category' => $category,
            'tax_object_code' => $objectCode,
            'tax_rate' => $rate,
            'dpp_amount' => $dpp,
            'withheld_amount' => $withheld,
            'coa_payable_id' => $mapping?->coa_payable_id,
            'coa_payable_code' => $defaults['coa_code'],
        ];
    }

    public function payableCoaCodeForCategory(string $category): string
    {
        return self::STATUTORY_DEFAULTS[$category]['coa_code'] ?? SystemCoaCatalog::PPH23_PAYABLE;
    }

    public function payableCoaIdForMapping(?string $mappingId, string $tenantId): ?string
    {
        if ($mappingId === null || $mappingId === '') {
            return null;
        }

        return TaxMapping::query()
            ->where('tenant_id', $tenantId)
            ->whereKey($mappingId)
            ->value('coa_payable_id');
    }

    public function issuePayableCertificate(
        string $tenantId,
        string $branchId,
        string $actorId,
        Supplier $supplier,
        string $taxCategory,
        ?string $taxMappingId,
        string $taxObjectCode,
        string $sourceType,
        string $sourceId,
        float $dppBaseIdr,
        float $taxRate,
        float $taxAmountBaseIdr,
        ?string $certificateNumber,
        string $certificateDate,
        ?string $notes = null,
    ): WithholdingTaxCertificate {
        $certNo = $certificateNumber !== null && trim($certificateNumber) !== ''
            ? trim($certificateNumber)
            : $this->numberGenerator->next($tenantId, 'withholding_tax_certificates', 'certificate_number', 'BUPOT');

        return WithholdingTaxCertificate::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'period_ym' => substr($certificateDate, 0, 7),
            'direction' => 'PAYABLE',
            'tax_category' => $taxCategory,
            'tax_mapping_id' => $taxMappingId,
            'tax_object_code' => $taxObjectCode,
            'certificate_number' => $certNo,
            'certificate_date' => $certificateDate,
            'counterparty_type' => 'SUPPLIER',
            'counterparty_id' => $supplier->id,
            'counterparty_name' => $supplier->name,
            'counterparty_npwp' => $supplier->tax_id_npwp,
            'source_type' => strtoupper($sourceType),
            'source_id' => $sourceId,
            'dpp_amount' => number_format(round($dppBaseIdr, 4), 4, '.', ''),
            'tax_rate' => number_format(round($taxRate, 4), 4, '.', ''),
            'tax_amount' => number_format(round($taxAmountBaseIdr, 4), 4, '.', ''),
            'status' => 'ISSUED',
            'notes' => $notes,
            'created_by' => $actorId,
        ]);
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function seedDefaultMappings(Tenant $tenant): array
    {
        $created = [];
        foreach (self::DEFAULT_PRESETS as $preset) {
            $exists = TaxMapping::query()
                ->where('tenant_id', $tenant->id)
                ->where('code', $preset['code'])
                ->exists();
            if ($exists) {
                continue;
            }
            $row = TaxMapping::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'code' => $preset['code'],
                'name' => $preset['name'],
                'tax_category' => $preset['tax_category'],
                'tax_object_code' => $preset['tax_object_code'],
                'rate_npwp' => number_format($preset['rate_npwp'], 4, '.', ''),
                'rate_non_npwp' => number_format($preset['rate_non_npwp'], 4, '.', ''),
                'is_active' => true,
            ]);
            $created[] = $row->toArray();
        }

        return $created;
    }

    /**
     * @return list<array{code: string, name: string, tax_category: string, tax_object_code: string, rate_npwp: float, rate_non_npwp: float}>
     */
    public function statutoryPresets(): array
    {
        return self::DEFAULT_PRESETS;
    }
}
