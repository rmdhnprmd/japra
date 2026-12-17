<?php

declare(strict_types=1);

namespace App\Actions\Assets;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\AssetDisposal;
use App\Models\Branch;
use App\Models\FixedAsset;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Assets\AssetAccessService;
use App\Services\Assets\AssetAccountingService;
use App\Services\Assets\AssetSerializer;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Orchestrates multi-stage Asset Disposal workflow:
 * Warehouse/BM Request -> Accountant Book-Value Verification (or 0-Accountant TA Escalation)
 * -> BM (<= Limit) / TA (> Limit or BM Maker) Final Approval -> Immutable Balanced Disposal Journal.
 */
final class ManageAssetDisposalAction
{
    public function __construct(
        private readonly AssetAccessService $access,
        private readonly AssetAccountingService $accounting,
        private readonly AssetSerializer $serializer,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function listDisposals(Tenant $tenant, ?string $branchId = null): array
    {
        return AssetDisposal::query()
            ->with(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'journalEntry:id,journal_number', 'requester:id,full_name', 'verifier:id,full_name', 'approver:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get()
            ->map(fn (AssetDisposal $d): array => $this->serializer->serializeDisposal($d))
            ->values()
            ->all();
    }

    /**
     * Step 1: Warehouse Staff or Branch Manager requests disposal (creates DRAFT).
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, disposal: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function requestDisposal(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        FixedAsset $asset,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($asset->status === 'DISPOSED') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'ASSET_ALREADY_DISPOSED', 'message' => "Asset {$asset->asset_code} is already disposed."];
        }

        $disposalDate = (string) ($data['disposal_date'] ?? now()->toDateString());
        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $branch->id, [$disposalDate])) {
            return $periodBlock;
        }

        $activeExists = AssetDisposal::query()
            ->where('tenant_id', $tenant->id)
            ->where('asset_id', $asset->id)
            ->whereIn('status', ['DRAFT', 'BOOK_VALUE_VERIFIED', 'PENDING_APPROVAL'])
            ->exists();

        if ($activeExists) {
            return ['ok' => false, 'status' => Response::HTTP_CONFLICT, 'error' => 'DISPOSAL_ALREADY_IN_PROGRESS', 'message' => "Asset {$asset->asset_code} already has an active disposal request."];
        }

        $reason = strtoupper(trim((string) $data['disposal_reason']));
        $proceeds = $reason === 'SOLD' ? round((float) ($data['disposal_proceeds'] ?? 0), 4) : 0.0;
        $settlementCoa = $proceeds > 0.0
            ? strtoupper(trim((string) ($data['settlement_coa_code'] ?? '1102')))
            : null;
        if ($settlementCoa !== null && ! in_array($settlementCoa, ['1101', '1102', '1120'], true)) {
            $settlementCoa = '1102';
        }

        $costSnapshot = round((float) $asset->acquisition_cost, 4);
        $accDepSnapshot = round((float) $asset->accumulated_depreciation, 4);
        $bookValue = round(max(0.0, $costSnapshot - $accDepSnapshot), 4);
        $gainLoss = round($proceeds - $bookValue, 4);

        $disposal = AssetDisposal::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'asset_id' => $asset->id,
            'disposal_number' => $this->numberGenerator->next($tenant->id, 'asset_disposals', 'disposal_number', 'DSP'),
            'disposal_reason' => $reason,
            'disposal_date' => $disposalDate,
            'disposal_proceeds' => number_format($proceeds, 4, '.', ''),
            'settlement_coa_code' => $settlementCoa,
            'acquisition_cost_snapshot' => number_format($costSnapshot, 4, '.', ''),
            'accumulated_depreciation_snapshot' => number_format($accDepSnapshot, 4, '.', ''),
            'book_value_at_disposal' => number_format($bookValue, 4, '.', ''),
            'gain_loss_amount' => number_format($gainLoss, 4, '.', ''),
            'status' => 'DRAFT',
            'notes' => isset($data['notes']) ? trim((string) $data['notes']) ?: null : null,
            'requested_by' => $actor->id,
            'is_sample_data' => false,
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branch->id,
            actorId: $actor->id,
            eventType: 'ASSET_DISPOSAL_REQUESTED',
            targetType: 'asset_disposal',
            targetId: $disposal->id,
            auditMetadata: [
                'disposal_number' => $disposal->disposal_number,
                'asset_code' => $asset->asset_code,
                'disposal_reason' => $reason,
                'book_value_at_disposal' => $bookValue,
                'disposal_proceeds' => $proceeds,
            ],
            ipAddress: $ipAddress,
        );

        $disposal->load(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'requester:id,full_name']);

        return ['ok' => true, 'disposal' => $this->serializer->serializeDisposal($disposal)];
    }

    /**
     * Step 2: Accountant verifies book value (enforces Anti-Self-Action & 0-Accountant Escalation) and routes to Approval.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, disposal: array<string, mixed>, approval_item_id?: string, tier_level?: int, approval_status?: string, rule_code?: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function verifyBookValue(
        Tenant $tenant,
        User $actor,
        AssetDisposal $disposal,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($disposal->status !== 'DRAFT') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_DISPOSAL_STATUS', 'message' => "Disposal {$disposal->disposal_number} is in status {$disposal->status}."];
        }

        $hasAccountant = $this->access->hasActiveAccountant($tenant->id, $disposal->branch_id);
        $isTrialTa = $actor->isTenantAdmin() && $tenant->status === 'TRIAL';

        if (! $hasAccountant && ! $isTrialTa) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->access->noIndependentAccountantBlock($disposal->branch_id, 'verify asset book value for disposal'),
            ];
        }

        if (! $isTrialTa && ! $this->access->hasPermission($actor, 'assets.verify_depreciation')) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'INSUFFICIENT_PERMISSION',
                'message' => 'Only a Branch Accountant (assets.verify_depreciation) can verify disposal book value.',
            ];
        }

        if ($disposal->requested_by === $actor->id && ! $isTrialTa) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard((string) $disposal->requested_by, $actor->id),
            ];
        }

        $disposalDateStr = $disposal->disposal_date?->toDateString() ?? now()->toDateString();
        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $disposal->branch_id, [$disposalDateStr])) {
            return $periodBlock;
        }

        $asset = FixedAsset::query()->where('tenant_id', $tenant->id)->findOrFail($disposal->asset_id);
        $cost = round((float) $asset->acquisition_cost, 4);
        $accDep = round((float) $asset->accumulated_depreciation, 4);
        $bookValue = round(max(0.0, $cost - $accDep), 4);
        $proceeds = round((float) $disposal->disposal_proceeds, 4);
        $gainLoss = round($proceeds - $bookValue, 4);

        $disposal->forceFill([
            'acquisition_cost_snapshot' => number_format($cost, 4, '.', ''),
            'accumulated_depreciation_snapshot' => number_format($accDep, 4, '.', ''),
            'book_value_at_disposal' => number_format($bookValue, 4, '.', ''),
            'gain_loss_amount' => number_format($gainLoss, 4, '.', ''),
            'status' => 'BOOK_VALUE_VERIFIED',
            'verification_notes' => isset($data['verification_notes']) ? trim((string) $data['verification_notes']) ?: null : null,
            'verified_by' => $actor->id,
            'verified_at' => now(),
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $disposal->branch_id,
            actorId: $actor->id,
            eventType: 'ASSET_DISPOSAL_BOOK_VALUE_VERIFIED',
            targetType: 'asset_disposal',
            targetId: $disposal->id,
            auditMetadata: [
                'disposal_number' => $disposal->disposal_number,
                'book_value_at_disposal' => $bookValue,
                'gain_loss_amount' => $gainLoss,
            ],
            ipAddress: $ipAddress,
        );

        $autoSubmit = ! array_key_exists('auto_submit', $data) || (bool) $data['auto_submit'];
        if ($autoSubmit) {
            return $this->submitForApproval($tenant, $actor, $disposal, $data, $ipAddress);
        }

        $disposal->load(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'requester:id,full_name', 'verifier:id,full_name']);

        return ['ok' => true, 'disposal' => $this->serializer->serializeDisposal($disposal)];
    }

    /**
     * Submits a BOOK_VALUE_VERIFIED disposal (or escalates a DRAFT disposal on a 0-Accountant branch) to Approvals.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, disposal: array<string, mixed>, approval_item_id: string, tier_level: int, approval_status: string, rule_code: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submitForApproval(
        Tenant $tenant,
        User $actor,
        AssetDisposal $disposal,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        $hasAccountant = $this->access->hasActiveAccountant($tenant->id, $disposal->branch_id);

        if ($disposal->status === 'DRAFT') {
            if ($hasAccountant) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'BOOK_VALUE_VERIFICATION_REQUIRED',
                    'message' => 'An independent Branch Accountant must verify the asset book value before submitting for approval.',
                ];
            }
        } elseif ($disposal->status !== 'BOOK_VALUE_VERIFIED') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_DISPOSAL_STATUS',
                'message' => "Disposal {$disposal->disposal_number} in status {$disposal->status} cannot be submitted.",
            ];
        }

        $disposalDateStr = $disposal->disposal_date?->toDateString() ?? now()->toDateString();
        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $disposal->branch_id, [$disposalDateStr])) {
            return $periodBlock;
        }

        $branch = Branch::query()->where('tenant_id', $tenant->id)->findOrFail($disposal->branch_id);
        $disposal->loadMissing('asset:id,asset_code,name');
        $requester = $disposal->requested_by
            ? (User::query()->where('tenant_id', $tenant->id)->find($disposal->requested_by) ?? $actor)
            : $actor;

        $existingApproval = $disposal->approval_item_id
            ? ApprovalItem::query()->where('tenant_id', $tenant->id)->find($disposal->approval_item_id)
            : null;

        if ($existingApproval instanceof ApprovalItem && $existingApproval->status === 'REQUEST_CHANGES') {
            $res = $this->approvalWorkflow->resubmit($tenant, $requester, $existingApproval, [
                'amount' => (float) $disposal->book_value_at_disposal,
                'subject_summary' => "Asset Disposal: {$disposal->asset?->asset_code} ({$disposal->disposal_reason})",
                'resubmit_notes' => $data['notes'] ?? 'Resubmitted asset disposal request',
            ], $ipAddress);
        } else {
            $res = $this->approvalWorkflow->submit($tenant, $requester, $branch, [
                'subject_type' => 'ASSET_DISPOSAL',
                'subject_id' => $disposal->id,
                'subject_reference' => $disposal->disposal_number,
                'subject_summary' => "Asset Disposal: {$disposal->asset?->asset_code} — {$disposal->asset?->name} ({$disposal->disposal_reason})",
                'amount' => (float) $disposal->book_value_at_disposal,
                'action_payload' => [
                    'disposal_id' => $disposal->id,
                    'disposal_number' => $disposal->disposal_number,
                    'asset_code' => $disposal->asset?->asset_code,
                    'asset_name' => $disposal->asset?->name,
                    'disposal_reason' => $disposal->disposal_reason,
                    'disposal_date' => $disposalDateStr,
                    'book_value_at_disposal' => (float) $disposal->book_value_at_disposal,
                    'disposal_proceeds' => (float) $disposal->disposal_proceeds,
                    'gain_loss_amount' => (float) $disposal->gain_loss_amount,
                    'book_value_verified' => $disposal->verified_by !== null,
                ],
            ], $ipAddress);
        }

        if (! $res['ok']) {
            return $res;
        }

        /** @var ApprovalItem $item */
        $item = $res['item'];

        // 0-Accountant escalation must ALWAYS route to Tenant Admin Tier 2 (SOD_NO_INDEPENDENT_CHECKER)
        if (! $hasAccountant && $disposal->verified_by === null) {
            $item->forceFill([
                'tier_level' => 2,
                'status' => 'ESCALATED',
                'rule_code' => RuleCode::SOD_NO_INDEPENDENT_CHECKER->value,
            ])->save();
        }

        $disposal->forceFill([
            'status' => 'PENDING_APPROVAL',
            'approval_item_id' => $item->id,
        ])->save();

        $disposal->load(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'journalEntry:id,journal_number', 'requester:id,full_name', 'verifier:id,full_name']);

        return [
            'ok' => true,
            'disposal' => $this->serializer->serializeDisposal($disposal),
            'approval_item_id' => $item->id,
            'tier_level' => (int) $item->tier_level,
            'approval_status' => (string) $item->status,
            'rule_code' => $item->rule_code,
        ];
    }

    /**
     * Step 3: Branch Manager (<= Limit) or Tenant Admin (> Limit / BM Maker / 0-Accountant) decides disposal.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, disposal: array<string, mixed>, approval_status: string, escalated: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function decide(
        Tenant $tenant,
        User $actor,
        AssetDisposal $disposal,
        string $decision,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($disposal->status !== 'PENDING_APPROVAL' || $disposal->approval_item_id === null) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'DISPOSAL_NOT_PENDING_APPROVAL', 'message' => 'Disposal is not pending final approval.'];
        }

        $actor->loadMissing('roles');
        $deputy = ! $actor->isTenantAdmin() ? $this->approvalWorkflow->activeDeputyFor($actor) : null;
        if (! $actor->isTenantAdmin() && $deputy === null && $actor->branch_id !== $disposal->branch_id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch((string) $actor->branch_id, $disposal->branch_id)];
        }

        $item = ApprovalItem::query()->where('tenant_id', $tenant->id)->find($disposal->approval_item_id);
        if (! $item instanceof ApprovalItem) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'APPROVAL_NOT_FOUND', 'message' => 'Linked approval item not found.'];
        }

        $mappedDecision = strtoupper($decision) === 'REQUEST_REVISION' ? 'REQUEST_CHANGES' : strtoupper($decision);
        if ($mappedDecision === 'APPROVE') {
            $disposalDateStr = $disposal->disposal_date?->toDateString() ?? now()->toDateString();
            if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $disposal->branch_id, [$disposalDateStr])) {
                return $periodBlock;
            }
        }

        $res = $this->approvalWorkflow->decide($tenant, $actor, $item, $mappedDecision, $data, $ipAddress);
        if (! $res['ok']) {
            return $res;
        }

        $disposal->refresh()->load(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'journalEntry:id,journal_number', 'requester:id,full_name', 'verifier:id,full_name', 'approver:id,full_name']);

        return [
            'ok' => true,
            'disposal' => $this->serializer->serializeDisposal($disposal),
            'approval_status' => (string) $res['item']->status,
            'escalated' => (bool) ($res['escalated'] ?? false),
        ];
    }

    /**
     * ApprovalOutcomeDispatcher callback executed inside DB transaction when ASSET_DISPOSAL is decided.
     */
    public function applyApprovedDisposal(ApprovalItem $item, string $outcome, User $actor): void
    {
        $disposal = AssetDisposal::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $disposal instanceof AssetDisposal || $disposal->status !== 'PENDING_APPROVAL') {
            return;
        }

        if ($outcome === 'APPROVED') {
            /** @var FixedAsset $asset */
            $asset = FixedAsset::query()
                ->where('tenant_id', $item->tenant_id)
                ->lockForUpdate()
                ->findOrFail($disposal->asset_id);

            if ($asset->status === 'DISPOSED') {
                throw new \InvalidArgumentException("Asset {$asset->asset_code} has already been disposed.");
            }

            $cost = round((float) $asset->acquisition_cost, 4);
            $accDep = round((float) $asset->accumulated_depreciation, 4);
            $bookValue = round(max(0.0, $cost - $accDep), 4);
            $proceeds = round((float) $disposal->disposal_proceeds, 4);
            $gainLoss = round($proceeds - $bookValue, 4);

            $disposal->forceFill([
                'acquisition_cost_snapshot' => number_format($cost, 4, '.', ''),
                'accumulated_depreciation_snapshot' => number_format($accDep, 4, '.', ''),
                'book_value_at_disposal' => number_format($bookValue, 4, '.', ''),
                'gain_loss_amount' => number_format($gainLoss, 4, '.', ''),
                'verified_by' => $disposal->verified_by ?? $actor->id,
                'verified_at' => $disposal->verified_at ?? now(),
            ])->save();

            $postingDate = Carbon::parse($disposal->disposal_date?->toDateString() ?? now()->toDateString());
            $journal = $this->accounting->postDisposal(
                disposal: $disposal,
                asset: $asset,
                actorId: $actor->id,
                postingDate: $postingDate,
            );

            $now = now();
            $disposal->forceFill([
                'status' => 'APPROVED',
                'approved_by' => $actor->id,
                'approved_at' => $now,
                'decision_notes' => $item->decision_notes,
                'journal_entry_id' => $journal->id,
            ])->save();

            $asset->forceFill([
                'status' => 'DISPOSED',
                'net_book_value' => '0.0000',
                'disposed_at' => $now,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $disposal->tenant_id,
                branchId: $disposal->branch_id,
                actorId: $actor->id,
                eventType: 'ASSET_DISPOSED',
                targetType: 'asset_disposal',
                targetId: $disposal->id,
                auditMetadata: [
                    'disposal_number' => $disposal->disposal_number,
                    'asset_code' => $asset->asset_code,
                    'book_value_at_disposal' => $bookValue,
                    'disposal_proceeds' => $proceeds,
                    'gain_loss_amount' => $gainLoss,
                    'journal_entry_id' => $journal->id,
                ],
            );
        } elseif ($outcome === 'REJECTED') {
            $disposal->forceFill([
                'status' => 'REJECTED',
                'decision_notes' => $item->decision_notes,
            ])->save();
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $disposal->forceFill([
                'status' => $disposal->verified_by !== null ? 'BOOK_VALUE_VERIFIED' : 'DRAFT',
                'decision_notes' => $item->decision_notes,
            ])->save();
        }
    }
}
