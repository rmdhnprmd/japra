<?php

declare(strict_types=1);

namespace App\Actions\Assets;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\AssetDepreciationLine;
use App\Models\AssetDepreciationRun;
use App\Models\Branch;
use App\Models\FixedAsset;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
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
 * Computes Straight-Line Monthly Depreciation, enforces idempotency per YYYY-MM (preventing double-depreciation),
 * enforces Period Lock & 0-Accountant escalation (SOD_NO_INDEPENDENT_CHECKER), and posts balanced GL entries.
 */
final class RunAssetDepreciationAction
{
    public function __construct(
        private readonly AssetAccessService $access,
        private readonly AssetAccountingService $accounting,
        private readonly AssetSerializer $serializer,
        private readonly FiscalAssetScheduleService $fiscalSchedule,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * Pure read-only preview compatible with pgsql_read.
     *
     * @param  array<string, float>  $unitsByAssetId
     * @return array<string, mixed>
     */
    public function preview(Tenant $tenant, ?Branch $branch, string $periodYearMonth, array $unitsByAssetId = []): array
    {
        $ym = trim($periodYearMonth);
        $monthEnd = Carbon::createFromFormat('Y-m', $ym)->endOfMonth()->toDateString();

        $alreadyPostedAssetIds = AssetDepreciationLine::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->where('period_year_month', $ym)
            ->pluck('asset_id')
            ->all();

        $assets = FixedAsset::query()
            ->with('branch:id,code,name')
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->whereIn('status', ['IN_SERVICE', 'MAINTENANCE_SCHEDULED', 'DEPRECIATED'])
            ->whereRaw('COALESCE(in_service_date, acquisition_date) <= ?', [$monthEnd])
            ->whereColumn('net_book_value', '>', 'salvage_value')
            ->when($alreadyPostedAssetIds !== [], static fn ($q) => $q->whereNotIn('id', $alreadyPostedAssetIds))
            ->orderBy('asset_code')
            ->get();

        $assetIds = $assets->pluck('id')->all();
        $postedCountsByAsset = $assetIds === []
            ? collect()
            : AssetDepreciationLine::query()
                ->where('tenant_id', $tenant->id)
                ->whereIn('asset_id', $assetIds)
                ->groupBy('asset_id')
                ->selectRaw('asset_id, COUNT(*)::int AS cnt')
                ->pluck('cnt', 'asset_id');

        $lines = [];
        $totalAmount = 0.0;

        foreach ($assets as $asset) {
            $unitsProduced = isset($unitsByAssetId[$asset->id]) ? round(max(0.0, (float) $unitsByAssetId[$asset->id]), 4) : null;
            $depAmount = $this->computeMonthlyCharge(
                $asset,
                (int) ($postedCountsByAsset[$asset->id] ?? 0),
                $unitsProduced ?? 0.0,
            );
            if ($depAmount <= 0.0) {
                continue;
            }
            $openingAcc = round((float) $asset->accumulated_depreciation, 4);
            $closingAcc = round($openingAcc + $depAmount, 4);
            $closingNbv = round(max((float) $asset->salvage_value, (float) $asset->acquisition_cost - $closingAcc), 4);
            $totalAmount = round($totalAmount + $depAmount, 4);

            $lines[] = [
                'asset_id' => $asset->id,
                'branch_id' => $asset->branch_id,
                'branch_name' => $asset->branch?->name,
                'asset_code' => $asset->asset_code,
                'asset_tag' => $asset->asset_tag,
                'asset_name' => $asset->name,
                'depreciation_method' => $asset->depreciation_method,
                'acquisition_cost' => round((float) $asset->acquisition_cost, 4),
                'salvage_value' => round((float) $asset->salvage_value, 4),
                'useful_life_months' => (int) $asset->useful_life_months,
                'total_units' => $asset->total_units !== null ? round((float) $asset->total_units, 4) : null,
                'units_produced_total' => round((float) $asset->units_produced_total, 4),
                'units_produced' => $asset->depreciation_method === 'UNITS_OF_PRODUCTION' ? $unitsProduced : null,
                'opening_accumulated_depreciation' => $openingAcc,
                'depreciation_amount' => $depAmount,
                'closing_accumulated_depreciation' => $closingAcc,
                'closing_net_book_value' => $closingNbv,
            ];
        }

        $existingRun = $branch instanceof Branch
            ? AssetDepreciationRun::query()
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $branch->id)
                ->where('period_year_month', $ym)
                ->first()
            : null;

        return [
            'period_year_month' => $ym,
            'posting_date' => $monthEnd,
            'existing_run_status' => $existingRun?->status,
            'existing_run_id' => $existingRun?->id,
            'asset_count' => count($lines),
            'total_depreciation_amount' => round($totalAmount, 4),
            'branch_has_accountant' => $branch instanceof Branch
                ? $this->access->hasActiveAccountant($tenant->id, $branch->id)
                : true,
            'lines' => $lines,
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listRuns(Tenant $tenant, ?string $branchId = null): array
    {
        return AssetDepreciationRun::query()
            ->with(['branch:id,name', 'journalEntry:id,journal_number', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'creator:id,full_name', 'verifier:id,full_name', 'lines.asset:id,asset_code,asset_tag,name'])
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->orderByDesc('period_year_month')
            ->limit(60)
            ->get()
            ->map(fn (AssetDepreciationRun $r): array => $this->serializer->serializeDepreciationRun($r))
            ->values()
            ->all();
    }

    /**
     * Creates a DRAFT (or verifies immediately if requested and permitted) depreciation run for YYYY-MM.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, run: array<string, mixed>, escalated?: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function createRun(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        $ym = trim((string) $data['period_year_month']);
        $monthEnd = Carbon::createFromFormat('Y-m', $ym)->endOfMonth()->toDateString();
        $postingDateStr = (string) ($data['posting_date'] ?? $monthEnd);

        if (Carbon::parse($postingDateStr)->format('Y-m') !== $ym) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'POSTING_DATE_PERIOD_MISMATCH',
                'message' => "Posting date ({$postingDateStr}) must fall within period {$ym}.",
            ];
        }

        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $branch->id, [$postingDateStr])) {
            return $periodBlock;
        }

        $verifyImmediately = (bool) ($data['verify_immediately'] ?? false);
        $hasAccountant = $this->access->hasActiveAccountant($tenant->id, $branch->id);
        $isTrialTa = $actor->isTenantAdmin() && $tenant->status === 'TRIAL';

        if ($verifyImmediately) {
            if (! $hasAccountant && ! $isTrialTa) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->access->noIndependentAccountantBlock($branch->id, 'verify and post monthly depreciation'),
                ];
            }
            if (! $isTrialTa && ! $this->access->hasPermission($actor, 'assets.verify_depreciation')) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'error' => 'INSUFFICIENT_PERMISSION',
                    'message' => 'Only a Branch Accountant (assets.verify_depreciation) can verify and post monthly depreciation.',
                ];
            }
        }

        try {
            $txResult = DB::transaction(function () use ($tenant, $branch, $actor, $ym, $monthEnd, $postingDateStr, $data, $verifyImmediately, $idempotencyKey, $ipAddress): array {
                DB::statement(
                    "SELECT pg_advisory_xact_lock(('x' || substr(md5(?), 1, 15))::bit(60)::bigint)",
                    ["asset_dep:{$tenant->id}:{$branch->id}:{$ym}"],
                );

                $existing = AssetDepreciationRun::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->where('period_year_month', $ym)
                    ->lockForUpdate()
                    ->first();

                if ($existing instanceof AssetDepreciationRun) {
                    if ($existing->status === 'VERIFIED_POSTED') {
                        return [
                            'ok' => false,
                            'status' => Response::HTTP_CONFLICT,
                            'error' => 'DEPRECIATION_ALREADY_POSTED',
                            'message' => "Depreciation for period {$ym} has already been verified and posted for this branch.",
                        ];
                    }

                    return [
                        'ok' => false,
                        'status' => Response::HTTP_CONFLICT,
                        'error' => 'DEPRECIATION_RUN_EXISTS',
                        'message' => "A depreciation run ({$existing->run_number}) already exists for period {$ym} in status {$existing->status}.",
                    ];
                }

                $alreadyLineAssetIds = AssetDepreciationLine::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->where('period_year_month', $ym)
                    ->pluck('asset_id')
                    ->all();

                $assets = FixedAsset::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->whereIn('status', ['IN_SERVICE', 'MAINTENANCE_SCHEDULED', 'DEPRECIATED'])
                    ->whereRaw('COALESCE(in_service_date, acquisition_date) <= ?', [$monthEnd])
                    ->whereColumn('net_book_value', '>', 'salvage_value')
                    ->when($alreadyLineAssetIds !== [], static fn ($q) => $q->whereNotIn('id', $alreadyLineAssetIds))
                    ->orderBy('asset_code')
                    ->lockForUpdate()
                    ->get();

                $assetIds = $assets->pluck('id')->all();
                $postedCountsByAsset = $assetIds === []
                    ? collect()
                    : AssetDepreciationLine::query()
                        ->where('tenant_id', $tenant->id)
                        ->whereIn('asset_id', $assetIds)
                        ->groupBy('asset_id')
                        ->selectRaw('asset_id, COUNT(*)::int AS cnt')
                        ->pluck('cnt', 'asset_id');

                $unitsByAssetId = $this->normalizeUnitsMap($data['units_by_asset'] ?? []);
                $computedLines = [];
                $totalAmount = 0.0;

                foreach ($assets as $asset) {
                    $unitsProduced = isset($unitsByAssetId[$asset->id]) ? round(max(0.0, (float) $unitsByAssetId[$asset->id]), 4) : null;
                    $depAmount = $this->computeMonthlyCharge(
                        $asset,
                        (int) ($postedCountsByAsset[$asset->id] ?? 0),
                        $unitsProduced ?? 0.0,
                    );
                    if ($depAmount <= 0.0) {
                        continue;
                    }
                    $openingAcc = round((float) $asset->accumulated_depreciation, 4);
                    $closingAcc = round($openingAcc + $depAmount, 4);
                    $closingNbv = round(max((float) $asset->salvage_value, (float) $asset->acquisition_cost - $closingAcc), 4);
                    $totalAmount = round($totalAmount + $depAmount, 4);

                    $computedLines[] = [
                        'asset' => $asset,
                        'opening_acc' => $openingAcc,
                        'dep_amount' => $depAmount,
                        'closing_acc' => $closingAcc,
                        'closing_nbv' => $closingNbv,
                        'units_produced' => $asset->depreciation_method === 'UNITS_OF_PRODUCTION' ? $unitsProduced : null,
                    ];
                }

                if ($computedLines === [] || $totalAmount <= 0.0) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'NO_DEPRECIABLE_ASSETS',
                        'message' => "No eligible active assets found for depreciation in period {$ym}.",
                    ];
                }

                $run = AssetDepreciationRun::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'run_number' => $this->numberGenerator->next($tenant->id, 'asset_depreciation_runs', 'run_number', 'DEP'),
                    'period_year_month' => $ym,
                    'posting_date' => $postingDateStr,
                    'asset_count' => count($computedLines),
                    'total_depreciation_amount' => number_format($totalAmount, 4, '.', ''),
                    'status' => 'DRAFT',
                    'created_by' => $actor->id,
                    'notes' => isset($data['notes']) ? trim((string) $data['notes']) ?: null : null,
                    'is_sample_data' => false,
                ]);

                foreach ($computedLines as $entry) {
                    /** @var FixedAsset $asset */
                    $asset = $entry['asset'];
                    AssetDepreciationLine::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'branch_id' => $branch->id,
                        'run_id' => $run->id,
                        'asset_id' => $asset->id,
                        'period_year_month' => $ym,
                        'opening_accumulated_depreciation' => number_format($entry['opening_acc'], 4, '.', ''),
                        'depreciation_amount' => number_format($entry['dep_amount'], 4, '.', ''),
                        'closing_accumulated_depreciation' => number_format($entry['closing_acc'], 4, '.', ''),
                        'closing_net_book_value' => number_format($entry['closing_nbv'], 4, '.', ''),
                        'units_produced' => $entry['units_produced'] !== null ? number_format((float) $entry['units_produced'], 4, '.', '') : null,
                        'is_sample_data' => false,
                    ]);
                }

                if ($verifyImmediately) {
                    $this->executeRunPosting($run, $actor, $idempotencyKey, $ipAddress);
                }

                $run->load(['branch:id,name', 'journalEntry:id,journal_number', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'creator:id,full_name', 'verifier:id,full_name', 'lines.asset:id,asset_code,asset_tag,name']);

                return ['ok' => true, 'run' => $this->serializer->serializeDepreciationRun($run)];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return $txResult;
    }

    /**
     * Verifies and posts an existing DRAFT depreciation run (Accountant direct or Trial TA).
     *
     * @return array{ok: true, run: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function verifyRun(
        Tenant $tenant,
        User $actor,
        AssetDepreciationRun $run,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        $hasAccountant = $this->access->hasActiveAccountant($tenant->id, $run->branch_id);
        $isTrialTa = $actor->isTenantAdmin() && $tenant->status === 'TRIAL';

        if (! $hasAccountant && ! $isTrialTa) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->access->noIndependentAccountantBlock($run->branch_id, 'verify monthly depreciation'),
            ];
        }

        if (! $isTrialTa && ! $this->access->hasPermission($actor, 'assets.verify_depreciation')) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'INSUFFICIENT_PERMISSION',
                'message' => 'Only a Branch Accountant (assets.verify_depreciation) can verify and post monthly depreciation.',
            ];
        }

        $postingDateStr = $run->posting_date?->toDateString() ?? now()->toDateString();
        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $run->branch_id, [$postingDateStr])) {
            return $periodBlock;
        }

        try {
            return DB::transaction(function () use ($tenant, $actor, $run, $idempotencyKey, $ipAddress): array {
                DB::statement(
                    "SELECT pg_advisory_xact_lock(('x' || substr(md5(?), 1, 15))::bit(60)::bigint)",
                    ["asset_dep:{$tenant->id}:{$run->branch_id}:{$run->period_year_month}"],
                );

                /** @var AssetDepreciationRun $lockedRun */
                $lockedRun = AssetDepreciationRun::query()->where('tenant_id', $tenant->id)->lockForUpdate()->findOrFail($run->id);

                if ($lockedRun->status === 'VERIFIED_POSTED') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_CONFLICT,
                        'error' => 'DEPRECIATION_ALREADY_POSTED',
                        'message' => "Depreciation run {$lockedRun->run_number} ({$lockedRun->period_year_month}) is already posted.",
                    ];
                }

                $this->executeRunPosting($lockedRun, $actor, $idempotencyKey, $ipAddress);

                $lockedRun->load(['branch:id,name', 'journalEntry:id,journal_number', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'creator:id,full_name', 'verifier:id,full_name', 'lines.asset:id,asset_code,asset_tag,name']);

                return ['ok' => true, 'run' => $this->serializer->serializeDepreciationRun($lockedRun)];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }
    }

    /**
     * Escalates a DRAFT depreciation run to Tenant Admin on a 0-Accountant branch (SOD_NO_INDEPENDENT_CHECKER).
     *
     * @return array{ok: true, run: array<string, mixed>, approval_item_id: string, rule_code: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function escalateRun(Tenant $tenant, Branch $branch, User $actor, AssetDepreciationRun $run, ?string $ipAddress = null): array
    {
        if ($run->status !== 'DRAFT') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_RUN_STATUS', 'message' => 'Only DRAFT depreciation runs can be escalated.'];
        }

        if ($this->access->hasActiveAccountant($tenant->id, $branch->id)) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'ACCOUNTANT_AVAILABLE', 'message' => 'This branch has an active Accountant; verify monthly depreciation directly with the Accountant role.'];
        }

        $postingDateStr = $run->posting_date?->toDateString() ?? now()->toDateString();
        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $branch->id, [$postingDateStr])) {
            return $periodBlock;
        }

        $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
            'subject_type' => 'ASSET_DEPRECIATION',
            'subject_id' => $run->id,
            'subject_reference' => $run->run_number,
            'subject_summary' => "0-Accountant Escalation: Monthly Depreciation {$run->period_year_month} ({$run->asset_count} assets)",
            'amount' => (float) $run->total_depreciation_amount,
            'action_payload' => [
                'run_id' => $run->id,
                'run_number' => $run->run_number,
                'period_year_month' => $run->period_year_month,
                'asset_count' => (int) $run->asset_count,
                'total_depreciation_amount' => (float) $run->total_depreciation_amount,
            ],
        ], $ipAddress);

        if (! $res['ok']) {
            return $res;
        }

        /** @var ApprovalItem $item */
        $item = $res['item'];
        $item->forceFill([
            'tier_level' => 2,
            'status' => 'ESCALATED',
            'rule_code' => RuleCode::SOD_NO_INDEPENDENT_CHECKER->value,
        ])->save();

        $run->forceFill([
            'status' => 'PENDING_APPROVAL',
            'approval_item_id' => $item->id,
        ])->save();

        $run->load(['branch:id,name', 'journalEntry:id,journal_number', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'creator:id,full_name', 'verifier:id,full_name', 'lines.asset:id,asset_code,asset_tag,name']);

        return [
            'ok' => true,
            'run' => $this->serializer->serializeDepreciationRun($run),
            'approval_item_id' => $item->id,
            'rule_code' => RuleCode::SOD_NO_INDEPENDENT_CHECKER->value,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, run: array<string, mixed>, approval_status: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function decideRun(
        Tenant $tenant,
        User $actor,
        AssetDepreciationRun $run,
        string $decision,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($run->status !== 'PENDING_APPROVAL' || $run->approval_item_id === null) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RUN_NOT_PENDING_APPROVAL', 'message' => 'Depreciation run is not awaiting Tenant Admin approval.'];
        }

        $item = ApprovalItem::query()->where('tenant_id', $tenant->id)->find($run->approval_item_id);
        if (! $item instanceof ApprovalItem) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'APPROVAL_NOT_FOUND', 'message' => 'Linked approval item not found.'];
        }

        $mappedDecision = strtoupper($decision) === 'REQUEST_REVISION' ? 'REQUEST_CHANGES' : strtoupper($decision);
        $res = $this->approvalWorkflow->decide($tenant, $actor, $item, $mappedDecision, $data, $ipAddress);
        if (! $res['ok']) {
            return $res;
        }

        $run->refresh()->load(['branch:id,name', 'journalEntry:id,journal_number', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'creator:id,full_name', 'verifier:id,full_name', 'lines.asset:id,asset_code,asset_tag,name']);

        return [
            'ok' => true,
            'run' => $this->serializer->serializeDepreciationRun($run),
            'approval_status' => (string) $res['item']->status,
        ];
    }

    public function applyApprovedDepreciation(ApprovalItem $item, string $outcome, User $actor): void
    {
        $run = AssetDepreciationRun::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $run instanceof AssetDepreciationRun || $run->status !== 'PENDING_APPROVAL') {
            return;
        }

        if ($outcome === 'APPROVED') {
            $this->executeRunPosting($run, $actor, null, null);
        } elseif (in_array($outcome, ['REJECTED', 'REQUEST_CHANGES'], true)) {
            $run->forceFill(['status' => 'DRAFT'])->save();
        }
    }

    private function executeRunPosting(
        AssetDepreciationRun $run,
        User $verifier,
        ?string $idempotencyKey,
        ?string $ipAddress,
    ): void {
        $lines = AssetDepreciationLine::query()
            ->where('tenant_id', $run->tenant_id)
            ->where('run_id', $run->id)
            ->get();

        $totalAmount = 0.0;

        foreach ($lines as $line) {
            /** @var FixedAsset $asset */
            $asset = FixedAsset::query()
                ->where('tenant_id', $run->tenant_id)
                ->lockForUpdate()
                ->findOrFail($line->asset_id);

            $depAmount = round((float) $line->depreciation_amount, 4);
            $newAcc = round((float) $asset->accumulated_depreciation + $depAmount, 4);
            $newNbv = round(max((float) $asset->salvage_value, (float) $asset->acquisition_cost - $newAcc), 4);

            $line->forceFill([
                'opening_accumulated_depreciation' => number_format((float) $asset->accumulated_depreciation, 4, '.', ''),
                'closing_accumulated_depreciation' => number_format($newAcc, 4, '.', ''),
                'closing_net_book_value' => number_format($newNbv, 4, '.', ''),
            ])->save();

            $assetUpdates = [
                'accumulated_depreciation' => number_format($newAcc, 4, '.', ''),
                'net_book_value' => number_format($newNbv, 4, '.', ''),
                'last_depreciated_period' => $run->period_year_month,
                'status' => $asset->status === 'MAINTENANCE_SCHEDULED' ? 'MAINTENANCE_SCHEDULED' : 'DEPRECIATED',
                'verified_by' => $verifier->id,
                'verified_at' => now(),
            ];
            if ($line->units_produced !== null && (float) $line->units_produced > 0.0) {
                $assetUpdates['units_produced_total'] = number_format(
                    round((float) $asset->units_produced_total + (float) $line->units_produced, 4),
                    4,
                    '.',
                    '',
                );
            }
            $asset->forceFill($assetUpdates)->save();

            if ($asset->fiscal_group !== null) {
                $this->fiscalSchedule->rebuildScheduleForAsset($asset);
            }

            $totalAmount = round($totalAmount + $depAmount, 4);
        }

        $postingDate = Carbon::parse($run->posting_date?->toDateString() ?? now()->toDateString());
        $validIdempotency = $idempotencyKey !== null && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null;

        $journal = $this->accounting->postMonthlyDepreciation(
            run: $run,
            actorId: $verifier->id,
            totalAmount: $totalAmount,
            postingDate: $postingDate,
            idempotencyKey: $validIdempotency,
        );

        $run->forceFill([
            'total_depreciation_amount' => number_format($totalAmount, 4, '.', ''),
            'status' => 'VERIFIED_POSTED',
            'journal_entry_id' => $journal?->id,
            'verified_by' => $verifier->id,
            'verified_at' => now(),
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $run->tenant_id,
            branchId: $run->branch_id,
            actorId: $verifier->id,
            eventType: 'ASSET_DEPRECIATION_POSTED',
            targetType: 'asset_depreciation_run',
            targetId: $run->id,
            auditMetadata: [
                'run_number' => $run->run_number,
                'period_year_month' => $run->period_year_month,
                'asset_count' => $lines->count(),
                'total_depreciation_amount' => $totalAmount,
                'journal_entry_id' => $journal?->id,
            ],
            ipAddress: $ipAddress,
        );
    }

    private function computeMonthlyCharge(FixedAsset $asset, int $postedPeriodsCount, float $unitsProduced = 0.0): float
    {
        $cost = (float) $asset->acquisition_cost;
        $salvage = (float) $asset->salvage_value;
        $nbv = (float) $asset->net_book_value;
        $lifeMonths = max(1, (int) $asset->useful_life_months);

        $remaining = round($nbv - $salvage, 4);
        if ($remaining <= 0.0001) {
            return 0.0;
        }

        $method = strtoupper((string) $asset->depreciation_method);

        if ($method === 'DECLINING_BALANCE') {
            if (($postedPeriodsCount + 1) >= $lifeMonths) {
                return $remaining;
            }
            $monthlyRate = 2.0 / $lifeMonths;
            $charge = round($nbv * $monthlyRate, 4);

            return round(min($charge, $remaining), 4);
        }

        if ($method === 'UNITS_OF_PRODUCTION') {
            $totalUnits = (float) ($asset->total_units ?? 0.0);
            if ($totalUnits <= 0.0 || $unitsProduced <= 0.0) {
                return 0.0;
            }
            $depreciableBase = max(0.0, $cost - $salvage);
            $charge = round(($depreciableBase / $totalUnits) * $unitsProduced, 4);

            return round(min($charge, $remaining), 4);
        }

        $monthly = round(max(0.0, $cost - $salvage) / $lifeMonths, 4);

        return round(min($monthly, $remaining), 4);
    }

    /**
     * @return array<string, float>
     */
    private function normalizeUnitsMap(mixed $raw): array
    {
        if (! is_array($raw)) {
            return [];
        }

        $map = [];
        foreach ($raw as $key => $val) {
            if (is_array($val) && isset($val['asset_id'])) {
                $map[(string) $val['asset_id']] = max(0.0, (float) ($val['units_produced'] ?? 0));
            } elseif (is_string($key) && is_numeric($val)) {
                $map[$key] = max(0.0, (float) $val);
            }
        }

        return $map;
    }
}
