<?php

declare(strict_types=1);

namespace App\Services\Assets;

use App\Models\FixedAsset;
use App\Models\JournalEntry;
use App\Models\SupplierBill;
use App\Models\SupplierBillLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Idempotently converts ASSET_CAPEX lines on verified/approved Supplier Bills into
 * draft FixedAsset records (ASSET_REGISTERED) linked to supplier_bill_id + supplier_bill_line_id
 * WITHOUT posting duplicate acquisition GL journals (GL recognition already occurred via AP_BILL_VERIFY).
 */
final class CapitalizeSupplierBillAssetsService
{
    private const ELIGIBLE_BILL_STATUSES = [
        'APPROVED',
        'PARTIALLY_PAID',
        'PAID',
    ];

    public function __construct(
        private readonly AssetEntitlementGuard $entitlementGuard,
        private readonly AssetSerializer $serializer,
        private readonly FiscalAssetScheduleService $fiscalSchedule,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function isEntitled(Tenant $tenant): bool
    {
        return $this->entitlementGuard->check($tenant) === null;
    }

    /**
     * Auto-capitalizes CapEx lines on bill approval/posting only when tenant is entitled to ASSET_MAINTENANCE.
     *
     * @return list<FixedAsset>
     */
    public function autoCapitalizeOnBillApproval(SupplierBill $bill, User $actor, ?string $ipAddress = null): array
    {
        $tenant = Tenant::query()->find($bill->tenant_id);
        if (! $tenant instanceof Tenant || ! $this->isEntitled($tenant)) {
            return [];
        }

        $bill->loadMissing('lines');
        $hasCapex = $bill->lines->contains(
            static fn (SupplierBillLine $l): bool => (bool) $l->is_asset_capex || $l->line_category === 'ASSET_CAPEX',
        );
        if (! $hasCapex) {
            return [];
        }

        $res = $this->capitalizeFromBill($tenant, $bill, $actor, [], $ipAddress);

        return $res['ok'] ? $res['created_models'] : [];
    }

    /**
     * Idempotent 1-click / automatic capitalization of ASSET_CAPEX lines from a SupplierBill.
     *
     * @param  array<string, mixed>  $overrides
     * @return array{
     *   ok: true,
     *   created_count: int,
     *   existing_count: int,
     *   assets: list<array<string, mixed>>,
     *   created_models: list<FixedAsset>
     * }|array{ok: false, status: int, error: string, message: string}
     */
    public function capitalizeFromBill(
        Tenant $tenant,
        SupplierBill $bill,
        User $actor,
        array $overrides = [],
        ?string $ipAddress = null,
    ): array {
        if (! in_array($bill->status, self::ELIGIBLE_BILL_STATUSES, true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'BILL_NOT_ELIGIBLE_FOR_CAPITALIZATION',
                'message' => "Supplier Bill {$bill->bill_number} must be VERIFIED or APPROVED before capitalizing CapEx lines (current: {$bill->status}).",
            ];
        }

        $bill->loadMissing(['lines.product:id,name', 'purchaseOrder:id,po_number']);
        $capexLines = $bill->lines->filter(
            static fn (SupplierBillLine $l): bool => (bool) $l->is_asset_capex || $l->line_category === 'ASSET_CAPEX',
        )->values();

        if ($capexLines->isEmpty()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'NO_CAPEX_LINES_ON_BILL',
                'message' => "Supplier Bill {$bill->bill_number} has no ASSET_CAPEX lines to capitalize.",
            ];
        }

        $depreciationMethod = isset($overrides['depreciation_method']) && trim((string) $overrides['depreciation_method']) !== ''
            ? strtoupper(trim((string) $overrides['depreciation_method']))
            : 'STRAIGHT_LINE';
        if (! in_array($depreciationMethod, ['STRAIGHT_LINE', 'DECLINING_BALANCE', 'UNITS_OF_PRODUCTION'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_DEPRECIATION_METHOD',
                'message' => 'Depreciation method must be STRAIGHT_LINE, DECLINING_BALANCE, or UNITS_OF_PRODUCTION.',
            ];
        }

        $fiscalResolved = $this->fiscalSchedule->validateAndResolveConfig(
            isset($overrides['fiscal_group']) ? (string) $overrides['fiscal_group'] : null,
            isset($overrides['fiscal_depreciation_method']) ? (string) $overrides['fiscal_depreciation_method'] : null,
        );
        if (! $fiscalResolved['ok']) {
            return $fiscalResolved;
        }

        $usefulLifeMonths = isset($overrides['useful_life_months']) && (int) $overrides['useful_life_months'] > 0
            ? (int) $overrides['useful_life_months']
            : (($fiscalResolved['years'] ?? 4) * 12);
        $category = isset($overrides['category']) && trim((string) $overrides['category']) !== ''
            ? strtoupper(trim((string) $overrides['category']))
            : 'EQUIPMENT';
        $totalUnits = isset($overrides['total_units']) && $overrides['total_units'] !== ''
            ? round((float) $overrides['total_units'], 4)
            : null;
        if ($depreciationMethod === 'UNITS_OF_PRODUCTION' && ($totalUnits === null || $totalUnits <= 0.0)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'TOTAL_UNITS_REQUIRED',
                'message' => 'Units-of-Production assets require a positive total_units capacity.',
            ];
        }

        return DB::transaction(function () use (
            $tenant,
            $bill,
            $actor,
            $capexLines,
            $depreciationMethod,
            $fiscalResolved,
            $usefulLifeMonths,
            $category,
            $totalUnits,
            $overrides,
            $ipAddress,
        ): array {
            DB::statement(
                "SELECT pg_advisory_xact_lock(('x' || substr(md5(?), 1, 15))::bit(60)::bigint)",
                ["capex_bill:{$tenant->id}:{$bill->id}"],
            );

            $accrualJournalId = JournalEntry::query()
                ->where('tenant_id', $tenant->id)
                ->where('source_type', 'AP_BILL_VERIFY')
                ->where('source_id', $bill->id)
                ->orderByDesc('created_at')
                ->value('id');

            $currencyCode = strtoupper((string) ($bill->currency_code ?: 'IDR'));
            $rate = $currencyCode === 'IDR' ? 1.0 : max(0.000001, (float) ($bill->exchange_rate ?: 1.0));
            $acqDate = ($bill->verified_at ?? $bill->approved_at ?? $bill->created_at ?? now())->toDateString();

            $createdModels = [];
            $allAssets = [];
            $existingCount = 0;

            foreach ($capexLines as $line) {
                $existing = FixedAsset::query()
                    ->with(['branch:id,code,name', 'supplier:id,code,name', 'creator:id,full_name'])
                    ->where('tenant_id', $tenant->id)
                    ->where('supplier_bill_line_id', $line->id)
                    ->first();

                if ($existing instanceof FixedAsset) {
                    $existingCount++;
                    $allAssets[] = $this->serializer->serializeAsset($existing);

                    continue;
                }

                $lineSubBase = round((float) $line->qty * (float) $line->unit_price * $rate, 4);
                $nonCreditableTaxBase = ($bill->is_vat_creditable ?? true)
                    ? 0.0
                    : round($lineSubBase * (float) $line->tax_rate, 4);
                $acquisitionCost = round($lineSubBase + $nonCreditableTaxBase, 4);
                if ($acquisitionCost <= 0.0) {
                    continue;
                }

                $assetCode = $this->numberGenerator->next($tenant->id, 'fixed_assets', 'asset_code', 'AST');
                $assetTag = 'TAG-'.strtoupper(substr(str_replace('-', '', Uuid::v7()->toRfc4122()), -8));
                $assetName = trim((string) $line->description) !== ''
                    ? trim((string) $line->description)
                    : ($line->product?->name ?? "CapEx Asset from {$bill->bill_number}");

                $asset = FixedAsset::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $bill->branch_id,
                    'asset_code' => $assetCode,
                    'asset_tag' => $assetTag,
                    'name' => mb_substr($assetName, 0, 180),
                    'category' => $category,
                    'location_label' => isset($overrides['location_label']) ? trim((string) $overrides['location_label']) ?: null : null,
                    'acquisition_date' => $acqDate,
                    'in_service_date' => null,
                    'acquisition_cost' => number_format($acquisitionCost, 4, '.', ''),
                    'salvage_value' => '0.0000',
                    'useful_life_months' => $usefulLifeMonths,
                    'depreciation_method' => $depreciationMethod,
                    'total_units' => $totalUnits !== null ? number_format($totalUnits, 4, '.', '') : null,
                    'units_produced_total' => '0.0000',
                    'fiscal_group' => $fiscalResolved['fiscal_group'],
                    'fiscal_depreciation_method' => $fiscalResolved['fiscal_method'],
                    'fiscal_useful_life_years' => $fiscalResolved['years'],
                    'fiscal_rate' => $fiscalResolved['rate'] !== null ? number_format((float) $fiscalResolved['rate'], 4, '.', '') : null,
                    'fiscal_accumulated_depreciation' => '0.0000',
                    'fiscal_net_book_value' => $fiscalResolved['fiscal_group'] !== null ? number_format($acquisitionCost, 4, '.', '') : null,
                    'accumulated_depreciation' => '0.0000',
                    'net_book_value' => number_format($acquisitionCost, 4, '.', ''),
                    'status' => 'ASSET_REGISTERED',
                    'supplier_id' => $bill->supplier_id,
                    'supplier_bill_id' => $bill->id,
                    'supplier_bill_line_id' => $line->id,
                    'purchase_order_id' => $bill->purchase_order_id,
                    'purchase_order_line_id' => $line->purchase_order_line_id,
                    'acquisition_journal_entry_id' => is_string($accrualJournalId) ? $accrualJournalId : null,
                    'notes' => "Auto-capitalized from Supplier Bill {$bill->bill_number}"
                        .($bill->purchaseOrder ? " (PO {$bill->purchaseOrder->po_number})" : ''),
                    'created_by' => $actor->id,
                    'is_sample_data' => (bool) $bill->is_sample_data,
                ]);

                if ($fiscalResolved['fiscal_group'] !== null) {
                    $this->fiscalSchedule->rebuildScheduleForAsset($asset);
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $bill->branch_id,
                    actorId: $actor->id,
                    eventType: 'ASSET_CAPITALIZED_FROM_SUPPLIER_BILL',
                    targetType: 'fixed_asset',
                    targetId: $asset->id,
                    auditMetadata: [
                        'asset_code' => $asset->asset_code,
                        'asset_tag' => $asset->asset_tag,
                        'supplier_bill_id' => $bill->id,
                        'supplier_bill_line_id' => $line->id,
                        'bill_number' => $bill->bill_number,
                        'acquisition_cost' => $acquisitionCost,
                        'acquisition_journal_entry_id' => $accrualJournalId,
                    ],
                    ipAddress: $ipAddress,
                );

                $asset->load(['branch:id,code,name', 'supplier:id,code,name', 'creator:id,full_name']);
                $createdModels[] = $asset;
                $allAssets[] = $this->serializer->serializeAsset($asset);
            }

            return [
                'ok' => true,
                'created_count' => count($createdModels),
                'existing_count' => $existingCount,
                'assets' => $allAssets,
                'created_models' => $createdModels,
            ];
        });
    }
}
