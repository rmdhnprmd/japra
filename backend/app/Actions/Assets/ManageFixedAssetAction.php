<?php

declare(strict_types=1);

namespace App\Actions\Assets;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\AssetDepreciationRun;
use App\Models\AssetDisposal;
use App\Models\AssetMaintenanceSchedule;
use App\Models\AssetMaintenanceTicket;
use App\Models\Branch;
use App\Models\FixedAsset;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Assets\AssetAccessService;
use App\Services\Assets\AssetAccountingService;
use App\Services\Assets\AssetSerializer;
use App\Services\Assets\FiscalAssetScheduleService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Fixed Asset Register (Read-only overview/detail/tag/scan, Create, Update, Activate IN_SERVICE).
 */
final class ManageFixedAssetAction
{
    public function __construct(
        private readonly AssetAccessService $access,
        private readonly AssetAccountingService $accounting,
        private readonly AssetSerializer $serializer,
        private readonly FiscalAssetScheduleService $fiscalSchedule,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * Pure read-only overview query compatible with pgsql_read replica.
     *
     * @return array<string, mixed>
     */
    public function overview(
        Tenant $tenant,
        ?string $branchId = null,
        ?string $status = null,
        ?string $category = null,
        ?string $search = null,
    ): array {
        $assetQuery = FixedAsset::query()
            ->with(['branch:id,code,name', 'supplier:id,code,name', 'creator:id,full_name', 'verifier:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->orderByDesc('created_at');

        if ($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL') {
            $assetQuery->where('branch_id', $branchId);
        }
        if ($status !== null && $status !== '' && strtoupper($status) !== 'ALL') {
            $assetQuery->where('status', strtoupper($status));
        }
        if ($category !== null && $category !== '' && strtoupper($category) !== 'ALL') {
            $assetQuery->where('category', strtoupper($category));
        }
        if ($search !== null && trim($search) !== '') {
            $like = '%'.trim($search).'%';
            $assetQuery->where(static function ($sub) use ($like): void {
                $sub->where('asset_code', 'ilike', $like)
                    ->orWhere('asset_tag', 'ilike', $like)
                    ->orWhere('name', 'ilike', $like)
                    ->orWhere('location_label', 'ilike', $like)
                    ->orWhere('serial_number', 'ilike', $like);
            });
        }

        $assets = $assetQuery->limit(150)->get();

        $totals = DB::table('fixed_assets')
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->selectRaw("
                COUNT(*)::int AS total_assets,
                COUNT(*) FILTER (WHERE status IN ('IN_SERVICE', 'MAINTENANCE_SCHEDULED', 'DEPRECIATED'))::int AS active_assets,
                COUNT(*) FILTER (WHERE status = 'MAINTENANCE_SCHEDULED')::int AS maintenance_assets,
                COUNT(*) FILTER (WHERE status = 'DISPOSED')::int AS disposed_assets,
                COALESCE(SUM(CASE WHEN status <> 'DISPOSED' THEN acquisition_cost ELSE 0 END), 0) AS total_acquisition_cost,
                COALESCE(SUM(CASE WHEN status <> 'DISPOSED' THEN accumulated_depreciation ELSE 0 END), 0) AS total_accumulated_depreciation,
                COALESCE(SUM(CASE WHEN status <> 'DISPOSED' THEN net_book_value ELSE 0 END), 0) AS total_net_book_value
            ")
            ->first();

        $openMaintenanceTickets = (int) DB::table('asset_maintenance_tickets')
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['OPEN', 'SCHEDULED', 'PENDING_APPROVAL', 'APPROVED'])
            ->count();

        $pendingDisposals = (int) DB::table('asset_disposals')
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['DRAFT', 'BOOK_VALUE_VERIFIED', 'PENDING_APPROVAL'])
            ->count();

        $schedules = AssetMaintenanceSchedule::query()
            ->with(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'creator:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->orderBy('next_due_date')
            ->limit(100)
            ->get();

        $tickets = AssetMaintenanceTicket::query()
            ->with(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'journalEntry:id,journal_number', 'creator:id,full_name', 'approver:id,full_name', 'completer:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        $runs = AssetDepreciationRun::query()
            ->with(['branch:id,name', 'journalEntry:id,journal_number', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'creator:id,full_name', 'verifier:id,full_name', 'lines.asset:id,asset_code,asset_tag,name'])
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->orderByDesc('period_year_month')
            ->limit(36)
            ->get();

        $disposals = AssetDisposal::query()
            ->with(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'journalEntry:id,journal_number', 'requester:id,full_name', 'verifier:id,full_name', 'approver:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        $suppliers = Supplier::query()
            ->where('tenant_id', $tenant->id)
            ->orderBy('name')
            ->limit(150)
            ->get(['id', 'code', 'name'])
            ->map(static fn (Supplier $s): array => ['id' => $s->id, 'code' => $s->code, 'name' => $s->name])
            ->values()
            ->all();

        $effectiveBranchForGuard = ($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL') ? $branchId : null;
        $branchHasAccountant = $effectiveBranchForGuard !== null
            ? $this->access->hasActiveAccountant($tenant->id, $effectiveBranchForGuard)
            : true;

        return [
            'summary' => [
                'total_assets' => (int) ($totals->total_assets ?? 0),
                'active_assets' => (int) ($totals->active_assets ?? 0),
                'maintenance_assets' => (int) ($totals->maintenance_assets ?? 0),
                'disposed_assets' => (int) ($totals->disposed_assets ?? 0),
                'total_acquisition_cost' => round((float) ($totals->total_acquisition_cost ?? 0), 2),
                'total_accumulated_depreciation' => round((float) ($totals->total_accumulated_depreciation ?? 0), 2),
                'total_net_book_value' => round((float) ($totals->total_net_book_value ?? 0), 2),
                'open_maintenance_tickets' => $openMaintenanceTickets,
                'pending_disposals' => $pendingDisposals,
                'branch_has_accountant' => $branchHasAccountant,
            ],
            'assets' => $assets->map(fn (FixedAsset $a): array => $this->serializer->serializeAsset($a))->values()->all(),
            'maintenance_schedules' => $schedules->map(fn (AssetMaintenanceSchedule $s): array => $this->serializer->serializeSchedule($s))->values()->all(),
            'maintenance_tickets' => $tickets->map(fn (AssetMaintenanceTicket $t): array => $this->serializer->serializeTicket($t))->values()->all(),
            'depreciation_runs' => $runs->map(fn (AssetDepreciationRun $r): array => $this->serializer->serializeDepreciationRun($r))->values()->all(),
            'disposals' => $disposals->map(fn (AssetDisposal $d): array => $this->serializer->serializeDisposal($d))->values()->all(),
            'lookups' => [
                'suppliers' => $suppliers,
                'categories' => ['EQUIPMENT', 'MACHINERY', 'VEHICLE', 'IT_HARDWARE', 'FURNITURE', 'FACILITY'],
                'depreciation_methods' => ['STRAIGHT_LINE', 'DECLINING_BALANCE', 'UNITS_OF_PRODUCTION'],
                'fiscal_groups' => collect(FiscalAssetScheduleService::FISCAL_GROUPS)->map(static fn (array $g, string $code): array => [
                    'code' => $code,
                    'label' => $g['label'],
                    'years' => $g['years'],
                    'sl_rate' => $g['sl_rate'],
                    'db_rate' => $g['db_rate'],
                    'allows_db' => $g['allows_db'],
                ])->values()->all(),
            ],
        ];
    }

    /**
     * Pure read-only detail query.
     *
     * @return ?array<string, mixed>
     */
    public function show(Tenant $tenant, string $assetId): ?array
    {
        $asset = FixedAsset::query()
            ->with([
                'branch:id,code,name',
                'supplier:id,code,name',
                'supplierBill:id,bill_number,status,total_amount',
                'acquisitionJournal:id,journal_number,posting_date',
                'creator:id,full_name',
                'verifier:id,full_name',
                'schedules.creator:id,full_name',
                'tickets.approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at',
                'tickets.approvalItem.branch:id,timezone',
                'tickets.journalEntry:id,journal_number',
                'tickets.creator:id,full_name',
                'depreciationLines',
                'fiscalSchedules',
                'disposals.approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at',
                'disposals.approvalItem.branch:id,timezone',
                'disposals.journalEntry:id,journal_number',
                'disposals.requester:id,full_name',
                'disposals.verifier:id,full_name',
                'disposals.approver:id,full_name',
            ])
            ->where('tenant_id', $tenant->id)
            ->find($assetId);

        if (! $asset instanceof FixedAsset) {
            return null;
        }

        return [
            'asset' => $this->serializer->serializeAsset($asset),
            'tag_payload' => $this->buildTagPayload($asset),
            'dual_book' => $this->fiscalSchedule->dualBookForAsset($asset),
            'schedules' => $asset->schedules->map(fn (AssetMaintenanceSchedule $s): array => $this->serializer->serializeSchedule($s))->values()->all(),
            'tickets' => $asset->tickets->map(fn (AssetMaintenanceTicket $t): array => $this->serializer->serializeTicket($t))->values()->all(),
            'depreciation_lines' => $asset->depreciationLines->map(fn ($l): array => $this->serializer->serializeDepreciationLine($l))->values()->all(),
            'disposals' => $asset->disposals->map(fn (AssetDisposal $d): array => $this->serializer->serializeDisposal($d))->values()->all(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function buildTagPayload(FixedAsset $asset): array
    {
        $asset->loadMissing('branch:id,code,name');

        return [
            'asset_id' => $asset->id,
            'asset_code' => $asset->asset_code,
            'asset_tag' => $asset->asset_tag,
            'name' => $asset->name,
            'category' => $asset->category,
            'location_label' => $asset->location_label,
            'serial_number' => $asset->serial_number,
            'branch_code' => $asset->branch?->code,
            'branch_name' => $asset->branch?->name,
            'acquisition_date' => $asset->acquisition_date?->toDateString(),
            'status' => $asset->status,
            'barcode_value' => $asset->asset_tag,
            'qr_payload' => sprintf('JAPRA-ASSET|%s|%s|%s', $asset->asset_tag, $asset->asset_code, $asset->id),
        ];
    }

    /**
     * @return ?array<string, mixed>
     */
    public function findByTag(Tenant $tenant, string $tagCode, ?string $branchId = null): ?array
    {
        $normalized = trim($tagCode);
        if ($normalized === '') {
            return null;
        }

        $asset = FixedAsset::query()
            ->with(['branch:id,code,name'])
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->where(static function ($q) use ($normalized): void {
                $q->where('asset_tag', $normalized)
                    ->orWhere('asset_code', strtoupper($normalized));
            })
            ->first();

        return $asset instanceof FixedAsset ? $this->show($tenant, $asset->id) : null;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, detail: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $cost = round((float) $data['acquisition_cost'], 4);
        $salvage = round((float) ($data['salvage_value'] ?? 0), 4);

        if ($salvage > $cost) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_SALVAGE_VALUE',
                'message' => 'Salvage value cannot exceed acquisition cost.',
            ];
        }

        $depreciationMethod = isset($data['depreciation_method']) && trim((string) $data['depreciation_method']) !== ''
            ? strtoupper(trim((string) $data['depreciation_method']))
            : 'STRAIGHT_LINE';

        if (! in_array($depreciationMethod, ['STRAIGHT_LINE', 'DECLINING_BALANCE', 'UNITS_OF_PRODUCTION'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_DEPRECIATION_METHOD',
                'message' => 'Depreciation method must be STRAIGHT_LINE, DECLINING_BALANCE, or UNITS_OF_PRODUCTION.',
            ];
        }

        $totalUnits = isset($data['total_units']) && $data['total_units'] !== '' ? round((float) $data['total_units'], 4) : null;
        if ($depreciationMethod === 'UNITS_OF_PRODUCTION' && ($totalUnits === null || $totalUnits <= 0.0)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'TOTAL_UNITS_REQUIRED',
                'message' => 'Units-of-Production assets require a positive total_units capacity.',
            ];
        }

        $fiscalResolved = $this->fiscalSchedule->validateAndResolveConfig(
            isset($data['fiscal_group']) ? (string) $data['fiscal_group'] : null,
            isset($data['fiscal_depreciation_method']) ? (string) $data['fiscal_depreciation_method'] : null,
        );
        if (! $fiscalResolved['ok']) {
            return $fiscalResolved;
        }

        $acquisitionDate = (string) $data['acquisition_date'];
        $activateNow = (bool) ($data['activate_immediately'] ?? false);
        $inServiceDate = $activateNow ? (string) ($data['in_service_date'] ?? $acquisitionDate) : ($data['in_service_date'] ?? null);

        $datesToCheck = [$acquisitionDate];
        if (is_string($inServiceDate) && $inServiceDate !== '') {
            $datesToCheck[] = $inServiceDate;
        }
        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $branch->id, $datesToCheck)) {
            return $periodBlock;
        }

        $assetCode = isset($data['asset_code']) && trim((string) $data['asset_code']) !== ''
            ? strtoupper(trim((string) $data['asset_code']))
            : $this->numberGenerator->next($tenant->id, 'fixed_assets', 'asset_code', 'AST');

        if (FixedAsset::query()->where('tenant_id', $tenant->id)->where('asset_code', $assetCode)->exists()) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'DUPLICATE_ASSET_CODE', 'message' => "Asset code {$assetCode} already exists."];
        }

        $assetTag = isset($data['asset_tag']) && trim((string) $data['asset_tag']) !== ''
            ? strtoupper(trim((string) $data['asset_tag']))
            : 'TAG-'.strtoupper(substr(str_replace('-', '', Uuid::v7()->toRfc4122()), -8));

        if (FixedAsset::query()->where('tenant_id', $tenant->id)->where('asset_tag', $assetTag)->exists()) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'DUPLICATE_ASSET_TAG', 'message' => "Asset tag {$assetTag} already exists."];
        }

        if (! empty($data['supplier_id']) && ! Supplier::withTrashed()->where('tenant_id', $tenant->id)->where('id', $data['supplier_id'])->exists()) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'SUPPLIER_NOT_FOUND', 'message' => 'Supplier not found.'];
        }

        if (! empty($data['supplier_bill_id']) && ! SupplierBill::query()->where('tenant_id', $tenant->id)->where('id', $data['supplier_bill_id'])->exists()) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'SUPPLIER_BILL_NOT_FOUND', 'message' => 'Supplier bill not found.'];
        }

        // Critical accounting invariant (L2-AST-02): Assets linked to a SupplierBill MUST NOT post a duplicate acquisition GL journal.
        $skipJournal = ! empty($data['supplier_bill_id']) || (bool) ($data['skip_acquisition_journal'] ?? false);
        $fundingCoaCode = strtoupper(trim((string) ($data['funding_coa_code'] ?? '1102')));

        try {
            $asset = DB::transaction(function () use (
                $tenant,
                $branch,
                $actor,
                $data,
                $assetCode,
                $assetTag,
                $cost,
                $salvage,
                $depreciationMethod,
                $totalUnits,
                $fiscalResolved,
                $acquisitionDate,
                $activateNow,
                $inServiceDate,
                $skipJournal,
                $fundingCoaCode,
                $ipAddress,
            ): FixedAsset {
                $asset = FixedAsset::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'asset_code' => $assetCode,
                    'asset_tag' => $assetTag,
                    'name' => trim((string) $data['name']),
                    'category' => strtoupper(trim((string) ($data['category'] ?? 'EQUIPMENT'))),
                    'location_label' => isset($data['location_label']) ? trim((string) $data['location_label']) ?: null : null,
                    'serial_number' => isset($data['serial_number']) ? trim((string) $data['serial_number']) ?: null : null,
                    'acquisition_date' => $acquisitionDate,
                    'in_service_date' => $inServiceDate,
                    'acquisition_cost' => number_format($cost, 4, '.', ''),
                    'salvage_value' => number_format($salvage, 4, '.', ''),
                    'useful_life_months' => (int) ($data['useful_life_months'] ?? (($fiscalResolved['years'] ?? 4) * 12)),
                    'depreciation_method' => $depreciationMethod,
                    'total_units' => $totalUnits !== null ? number_format($totalUnits, 4, '.', '') : null,
                    'units_produced_total' => '0.0000',
                    'fiscal_group' => $fiscalResolved['fiscal_group'],
                    'fiscal_depreciation_method' => $fiscalResolved['fiscal_method'],
                    'fiscal_useful_life_years' => $fiscalResolved['years'],
                    'fiscal_rate' => $fiscalResolved['rate'] !== null ? number_format((float) $fiscalResolved['rate'], 4, '.', '') : null,
                    'fiscal_accumulated_depreciation' => '0.0000',
                    'fiscal_net_book_value' => $fiscalResolved['fiscal_group'] !== null ? number_format($cost, 4, '.', '') : null,
                    'accumulated_depreciation' => '0.0000',
                    'net_book_value' => number_format($cost, 4, '.', ''),
                    'status' => $activateNow ? 'IN_SERVICE' : 'ASSET_REGISTERED',
                    'supplier_id' => $data['supplier_id'] ?? null,
                    'supplier_bill_id' => $data['supplier_bill_id'] ?? null,
                    'supplier_bill_line_id' => $data['supplier_bill_line_id'] ?? null,
                    'purchase_order_id' => $data['purchase_order_id'] ?? null,
                    'purchase_order_line_id' => $data['purchase_order_line_id'] ?? null,
                    'notes' => isset($data['notes']) ? trim((string) $data['notes']) ?: null : null,
                    'created_by' => $actor->id,
                    'is_sample_data' => false,
                ]);

                if ($fiscalResolved['fiscal_group'] !== null) {
                    $this->fiscalSchedule->rebuildScheduleForAsset($asset);
                }

                if (! $skipJournal) {
                    $journal = $this->accounting->postAcquisition(
                        asset: $asset,
                        actorId: $actor->id,
                        fundingCoaCode: $fundingCoaCode,
                        postingDate: Carbon::parse($acquisitionDate),
                    );
                    if ($journal !== null) {
                        $asset->forceFill(['acquisition_journal_entry_id' => $journal->id])->save();
                    }
                } elseif (! empty($data['supplier_bill_id'])) {
                    $billJournalId = DB::table('journal_entries')
                        ->where('tenant_id', $tenant->id)
                        ->where('source_type', 'AP_BILL_VERIFY')
                        ->where('source_id', (string) $data['supplier_bill_id'])
                        ->orderByDesc('created_at')
                        ->value('id');
                    if (is_string($billJournalId) && $billJournalId !== '') {
                        $asset->forceFill(['acquisition_journal_entry_id' => $billJournalId])->save();
                    }
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: $activateNow ? 'ASSET_REGISTERED_AND_ACTIVATED' : 'ASSET_REGISTERED',
                    targetType: 'fixed_asset',
                    targetId: $asset->id,
                    auditMetadata: [
                        'asset_code' => $asset->asset_code,
                        'asset_tag' => $asset->asset_tag,
                        'acquisition_cost' => $cost,
                        'status' => $asset->status,
                    ],
                    ipAddress: $ipAddress,
                );

                return $asset;
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return ['ok' => true, 'detail' => $this->show($tenant, $asset->id) ?? []];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, detail: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function update(Tenant $tenant, User $actor, FixedAsset $asset, array $data, ?string $ipAddress = null): array
    {
        if ($asset->status === 'DISPOSED') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'ASSET_DISPOSED', 'message' => 'Disposed assets cannot be modified.'];
        }

        $updates = [];
        foreach (['name', 'location_label', 'serial_number', 'notes'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = is_string($data[$field]) ? (trim($data[$field]) !== '' ? trim($data[$field]) : null) : $data[$field];
            }
        }
        if (array_key_exists('category', $data) && $data['category'] !== null) {
            $updates['category'] = strtoupper(trim((string) $data['category']));
        }
        if (array_key_exists('total_units', $data)) {
            $updates['total_units'] = $data['total_units'] !== null && $data['total_units'] !== ''
                ? number_format((float) $data['total_units'], 4, '.', '')
                : null;
        }

        $fiscalUpdated = false;
        if (array_key_exists('fiscal_group', $data) || array_key_exists('fiscal_depreciation_method', $data)) {
            $nextGroup = array_key_exists('fiscal_group', $data)
                ? ($data['fiscal_group'] !== null ? (string) $data['fiscal_group'] : null)
                : $asset->fiscal_group;
            $nextMethod = array_key_exists('fiscal_depreciation_method', $data)
                ? ($data['fiscal_depreciation_method'] !== null ? (string) $data['fiscal_depreciation_method'] : null)
                : $asset->fiscal_depreciation_method;

            $fiscalResolved = $this->fiscalSchedule->validateAndResolveConfig($nextGroup, $nextMethod);
            if (! $fiscalResolved['ok']) {
                return $fiscalResolved;
            }
            $updates['fiscal_group'] = $fiscalResolved['fiscal_group'];
            $updates['fiscal_depreciation_method'] = $fiscalResolved['fiscal_method'];
            $updates['fiscal_useful_life_years'] = $fiscalResolved['years'];
            $updates['fiscal_rate'] = $fiscalResolved['rate'] !== null ? number_format((float) $fiscalResolved['rate'], 4, '.', '') : null;
            $fiscalUpdated = true;
        }

        if ($updates !== []) {
            DB::transaction(function () use ($tenant, $actor, $asset, $updates, $fiscalUpdated, $ipAddress): void {
                $asset->forceFill($updates)->save();
                if ($fiscalUpdated) {
                    $this->fiscalSchedule->rebuildScheduleForAsset($asset);
                }
                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $asset->branch_id,
                    actorId: $actor->id,
                    eventType: 'ASSET_UPDATED',
                    targetType: 'fixed_asset',
                    targetId: $asset->id,
                    auditMetadata: ['asset_code' => $asset->asset_code],
                    ipAddress: $ipAddress,
                );
            });
        }

        return ['ok' => true, 'detail' => $this->show($tenant, $asset->id) ?? []];
    }

    /**
     * Rebuilds and returns Dual-Book schedule for one asset.
     *
     * @return array<string, mixed>
     */
    public function dualBook(FixedAsset $asset): array
    {
        return $this->fiscalSchedule->dualBookForAsset($asset);
    }

    /**
     * @return array<string, mixed>
     */
    public function fiscalReconciliation(Tenant $tenant, ?string $branchId, int $fiscalYear): array
    {
        return $this->fiscalSchedule->reconciliationReport($tenant->id, $branchId, $fiscalYear);
    }

    public function exportFiscalReconciliationCsv(Tenant $tenant, ?string $branchId, int $fiscalYear): string
    {
        return $this->fiscalSchedule->exportReconciliationCsv($tenant->id, $branchId, $fiscalYear);
    }

    /**
     * Transitions ASSET_REGISTERED -> IN_SERVICE (guarded by AccountingPeriodGuard).
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, detail: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function activate(Tenant $tenant, User $actor, FixedAsset $asset, array $data = [], ?string $ipAddress = null): array
    {
        if ($asset->status !== 'ASSET_REGISTERED') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_ASSET_STATUS',
                'message' => "Asset {$asset->asset_code} is in status {$asset->status} and cannot be activated from ASSET_REGISTERED.",
            ];
        }

        $inServiceDate = (string) ($data['in_service_date'] ?? $asset->in_service_date?->toDateString() ?? now()->toDateString());
        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $asset->branch_id, [$inServiceDate])) {
            return $periodBlock;
        }

        $asset->forceFill([
            'status' => 'IN_SERVICE',
            'in_service_date' => $inServiceDate,
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $asset->branch_id,
            actorId: $actor->id,
            eventType: 'ASSET_PLACED_IN_SERVICE',
            targetType: 'fixed_asset',
            targetId: $asset->id,
            auditMetadata: ['asset_code' => $asset->asset_code, 'in_service_date' => $inServiceDate],
            ipAddress: $ipAddress,
        );

        return ['ok' => true, 'detail' => $this->show($tenant, $asset->id) ?? []];
    }
}
