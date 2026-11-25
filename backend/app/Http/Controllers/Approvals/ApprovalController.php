<?php

declare(strict_types=1);

namespace App\Http\Controllers\Approvals;

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\Response;

/**
 * Sprint 2B Multi-Tier Approval Inbox API (PRD 03 §6.3, PRD 16 §4.1, PRD 17 §5).
 * Annotated with #[RequiresPrimaryRead] so every read/write executes on PostgreSQL Primary (pgsql_write) with zero lag.
 */
#[RequiresPrimaryRead]
class ApprovalController extends Controller
{
    public function __construct(
        private readonly ApprovalWorkflowService $workflow,
        private readonly SodRuleEngine $sodEngine,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $actor->loadMissing('roles');
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        $isTa = $actor->isTenantAdmin();
        $deputy = ! $isTa ? $this->workflow->activeDeputyFor($actor) : null;
        $isBm = ! $isTa && $actor->hasRole('BRANCH_MANAGER');

        $defaultTab = ($isTa || $deputy !== null)
            ? 'needs_my_decision'
            : ($isBm ? 'pending' : 'my_submissions');

        $tab = strtolower(trim((string) $request->query('tab', $defaultTab)));
        $requestedBranchId = trim((string) $request->query('branch_id', ''));

        // Enforce single-branch scope for non-TA, non-Deputy branch users on branch tabs
        if (! $isTa && $deputy === null && $requestedBranchId !== '' && $actor->branch_id !== null && $requestedBranchId !== $actor->branch_id) {
            return $this->sodEngine->blockResponse(
                payload: $this->sodEngine->branchContextMismatch($actor->branch_id, $requestedBranchId),
                httpStatus: Response::HTTP_FORBIDDEN,
                actor: $actor,
                targetType: 'approval_inbox',
                targetId: null,
                ipAddress: $request->ip(),
            );
        }

        // Compute badge counts across all tabs visible to this actor
        $counts = $this->computeTabCounts($tenant, $actor, $isTa, $deputy, $isBm);

        $query = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->with(['branch:id,name,code,timezone', 'maker:id,full_name,email', 'decider:id,full_name,email']);

        switch ($tab) {
            case 'needs_my_decision':
                // PRD 16 §4.1: ignores sidebar branch filter so no escalated item is ever missed!
                if (! $isTa && $deputy === null) {
                    $query->whereRaw('1 = 0');
                } else {
                    $query->where('tier_level', 2)
                        ->whereIn('status', ['PENDING', 'ESCALATED'])
                        ->where('is_payroll_final', false);

                    if ($deputy !== null) {
                        // Exclude items created by the deputy or originating from the deputy's own home branch
                        $query->where('maker_user_id', '!=', $actor->id);
                        if ($actor->branch_id !== null) {
                            $query->where('branch_id', '!=', $actor->branch_id);
                        }
                    }
                }
                break;

            case 'payroll_final':
                if ($isTa) {
                    $query->where('is_payroll_final', true)
                        ->whereIn('status', ['PENDING', 'ESCALATED']);
                } elseif ($deputy !== null && $deputy->grant_payroll_final) {
                    // Deputy can ONLY see REGULAR staff payroll (strictly excluding EXECUTIVE & OWNER & self)
                    $query->where('is_payroll_final', true)
                        ->whereIn('status', ['PENDING', 'ESCALATED'])
                        ->where('payroll_sub_batch', 'REGULAR')
                        ->where('maker_user_id', '!=', $actor->id);
                } else {
                    $query->whereRaw('1 = 0');
                }
                break;

            case 'pending':
                $query->where('tier_level', 1)->where('status', 'PENDING');
                if ($isTa && $requestedBranchId !== '') {
                    $query->where('branch_id', $requestedBranchId);
                } elseif (! $isTa && $actor->branch_id !== null) {
                    $query->where('branch_id', $actor->branch_id);
                }
                break;

            case 'escalated':
                $query->where('tier_level', 2)->whereIn('status', ['PENDING', 'ESCALATED']);
                if ($isTa && $requestedBranchId !== '') {
                    $query->where('branch_id', $requestedBranchId);
                } elseif (! $isTa && $actor->branch_id !== null) {
                    $query->where('branch_id', $actor->branch_id);
                }
                break;

            case 'history':
                $query->whereIn('status', ['APPROVED', 'REJECTED', 'REQUEST_CHANGES', 'CANCELLED']);
                if ($isTa && $requestedBranchId !== '') {
                    $query->where('branch_id', $requestedBranchId);
                } elseif (! $isTa && $deputy === null && $actor->branch_id !== null) {
                    $query->where('branch_id', $actor->branch_id);
                }
                break;

            case 'my_submissions':
            default:
                $tab = 'my_submissions';
                $query->where('maker_user_id', $actor->id);
                break;
        }

        $items = $query
            ->orderBy('sla_due_at', 'asc')
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        $ruleCache = [];
        $formatted = $items->map(function (ApprovalItem $item) use ($tenant, $actor, $isTa, $deputy, &$ruleCache): array {
            if (! array_key_exists($item->subject_type, $ruleCache)) {
                $rule = $this->workflow->resolveRule($tenant->id, $item->subject_type);
                $ruleCache[$item->subject_type] = $rule !== null
                    ? (float) $rule->manager_limit
                    : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
            }

            return $this->serializeItem($item, $tenant, $actor, $isTa, $deputy !== null, $ruleCache[$item->subject_type]);
        })->values()->all();

        return response()->json([
            'tab' => $tab,
            'counts' => $counts,
            'subscription_read_only' => $tenant->status === 'SUSPENDED_READ_ONLY',
            'can_access_payroll_final' => $isTa || ($deputy !== null && $deputy->grant_payroll_final),
            'is_deputy' => $deputy !== null,
            'items' => $formatted,
        ]);
    }

    public function submit(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'subject_type' => ['required', 'string', 'max:50'],
            'subject_id' => ['nullable', 'uuid'],
            'subject_reference' => ['nullable', 'string', 'max:120'],
            'subject_summary' => ['required', 'string', 'max:500'],
            'amount' => ['required', 'numeric', 'min:0', 'max:999999999999'],
            'has_anomaly_flag' => ['sometimes', 'boolean'],
            'is_payroll_final' => ['sometimes', 'boolean'],
            'payroll_sub_batch' => ['nullable', 'in:REGULAR,EXECUTIVE,OWNER'],
            'is_period_reopen' => ['sometimes', 'boolean'],
        ]);

        $branchId = ! empty($validated['branch_id'])
            ? (string) $validated['branch_id']
            : (string) ($actor->branch_id ?? '');

        if ($branchId === '') {
            $firstBranch = Branch::query()
                ->where('tenant_id', $tenant->id)
                ->where('status', 'ACTIVE')
                ->orderBy('created_at')
                ->first();
            if (! $firstBranch instanceof Branch) {
                return response()->json([
                    'error' => 'BRANCH_REQUIRED',
                    'message' => 'An active branch is required to submit an approval item.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
            $branch = $firstBranch;
        } else {
            /** @var Branch $branch */
            $branch = Branch::query()->where('tenant_id', $tenant->id)->findOrFail($branchId);
        }

        $result = $this->workflow->submit($tenant, $actor, $branch, $validated, $request->ip());
        if (! $result['ok']) {
            return $this->sodEngine->blockResponse(
                payload: $result['block'],
                httpStatus: $result['status'],
                actor: $actor,
                targetType: 'approval_item',
                targetId: null,
                ipAddress: $request->ip(),
            );
        }

        $item = $result['item'];
        $rule = $this->workflow->resolveRule($tenant->id, $item->subject_type);
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;

        return response()->json([
            'item' => $this->serializeItem($item, $tenant, $actor, $actor->isTenantAdmin(), false, $managerLimit),
        ], Response::HTTP_CREATED);
    }

    public function approve(Request $request, string $approvalId): JsonResponse
    {
        return $this->handleDecision($request, $approvalId, 'APPROVE');
    }

    public function reject(Request $request, string $approvalId): JsonResponse
    {
        return $this->handleDecision($request, $approvalId, 'REJECT');
    }

    public function requestChanges(Request $request, string $approvalId): JsonResponse
    {
        return $this->handleDecision($request, $approvalId, 'REQUEST_CHANGES');
    }

    public function resubmit(Request $request, string $approvalId): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        /** @var ApprovalItem $item */
        $item = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->findOrFail($approvalId);

        $validated = $request->validate([
            'amount' => ['sometimes', 'numeric', 'min:0', 'max:999999999999'],
            'subject_summary' => ['sometimes', 'string', 'max:500'],
            'resubmit_notes' => ['nullable', 'string', 'max:500'],
        ]);

        $result = $this->workflow->resubmit($tenant, $actor, $item, $validated, $request->ip());
        if (! $result['ok']) {
            return response()->json([
                'error' => $result['error'],
                'message' => $result['message'],
            ], $result['status']);
        }

        $updated = $result['item'];
        $rule = $this->workflow->resolveRule($tenant->id, $updated->subject_type);
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;

        return response()->json([
            'item' => $this->serializeItem($updated, $tenant, $actor, $actor->isTenantAdmin(), false, $managerLimit),
        ]);
    }

    public function bulkApprove(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $actor->loadMissing('roles');
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        if ($tenant->status === 'SUSPENDED_READ_ONLY') {
            return $this->sodEngine->blockResponse(
                payload: $this->sodEngine->subscriptionReadOnly($actor, $tenant),
                httpStatus: Response::HTTP_FORBIDDEN,
                actor: $actor,
                targetType: 'approval_bulk',
                targetId: null,
                ipAddress: $request->ip(),
            );
        }

        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.id' => ['required', 'uuid'],
            'items.*.version' => ['required', 'integer', 'min:1'],
            'decision_notes' => ['nullable', 'string', 'max:500'],
        ]);

        $approvedIds = [];
        $skipped = [];

        foreach ($validated['items'] as $entry) {
            $item = ApprovalItem::query()
                ->where('tenant_id', $tenant->id)
                ->find($entry['id']);

            if (! $item instanceof ApprovalItem) {
                $skipped[] = [
                    'id' => (string) $entry['id'],
                    'reason' => 'Approval item not found.',
                    'rule_code' => null,
                ];

                continue;
            }

            $rule = $this->workflow->resolveRule($tenant->id, $item->subject_type);
            $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;

            // Enforce the 5 deterministic bulk criteria (PRD 03 §6.3 item 4)
            $bulkCheck = $this->workflow->evaluateBulkEligibility($item, $managerLimit);
            if (! $bulkCheck['eligible']) {
                $skipped[] = [
                    'id' => $item->id,
                    'subject_reference' => $item->subject_reference,
                    'reason' => (string) ($bulkCheck['reason'] ?? 'Not eligible for bulk approval.'),
                    'rule_code' => 'BULK_APPROVE_INELIGIBLE',
                ];

                continue;
            }

            $decision = $this->workflow->decide($tenant, $actor, $item, 'APPROVE', [
                'version' => (int) $entry['version'],
                'decision_notes' => $validated['decision_notes'] ?? 'Bulk approved',
            ], $request->ip());

            if (! $decision['ok']) {
                $skipped[] = [
                    'id' => $item->id,
                    'subject_reference' => $item->subject_reference,
                    'reason' => isset($decision['block'])
                        ? $decision['block']->userMessage
                        : (string) ($decision['message'] ?? 'Skipped due to rule check.'),
                    'rule_code' => isset($decision['block'])
                        ? $decision['block']->ruleCode->value
                        : (string) ($decision['error'] ?? null),
                ];

                continue;
            }

            if (! empty($decision['escalated'])) {
                $skipped[] = [
                    'id' => $item->id,
                    'subject_reference' => $item->subject_reference,
                    'reason' => 'Auto-escalated to Tenant Admin after in-flight Manager Limit check.',
                    'rule_code' => 'MANAGER_LIMIT_EXCEEDED',
                ];

                continue;
            }

            $approvedIds[] = $item->id;
        }

        $approvedCount = count($approvedIds);
        $skippedCount = count($skipped);

        return response()->json([
            'approved_count' => $approvedCount,
            'skipped_count' => $skippedCount,
            'summary' => "{$approvedCount} approved, {$skippedCount} skipped",
            'approved_ids' => $approvedIds,
            'skipped' => $skipped,
        ]);
    }

    private function handleDecision(Request $request, string $approvalId, string $decision): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        /** @var ApprovalItem $item */
        $item = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->findOrFail($approvalId);

        $validated = $request->validate([
            'version' => ['required', 'integer', 'min:1'],
            'decision_notes' => ['nullable', 'string', 'max:1000'],
            'online_pin' => ['nullable', 'string'],
            'override_reason' => ['nullable', 'string', 'max:500'],
            'settlement' => ['nullable', 'array'],
            'settlement.cash_bank_account_name' => ['required_with:settlement', 'string', 'max:150'],
            'settlement.payment_date' => ['required_with:settlement', 'date'],
            'settlement.transfer_reference' => ['required_with:settlement', 'string', 'max:120'],
            'settlement.proof_note' => ['nullable', 'string', 'max:255'],
        ]);

        $result = $this->workflow->decide($tenant, $actor, $item, $decision, $validated, $request->ip());

        if (! $result['ok']) {
            if (isset($result['block'])) {
                return $this->sodEngine->blockResponse(
                    payload: $result['block'],
                    httpStatus: $result['status'],
                    actor: $actor,
                    targetType: 'approval_item',
                    targetId: $item->id,
                    ipAddress: $request->ip(),
                );
            }

            return response()->json([
                'error' => $result['error'] ?? 'APPROVAL_DECISION_FAILED',
                'message' => $result['message'] ?? 'Unable to process approval decision.',
            ], $result['status']);
        }

        $updated = $result['item'];
        $rule = $this->workflow->resolveRule($tenant->id, $updated->subject_type);
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;

        return response()->json([
            'item' => $this->serializeItem(
                $updated,
                $tenant,
                $actor,
                $actor->isTenantAdmin(),
                $this->workflow->activeDeputyFor($actor) !== null,
                $managerLimit,
            ),
            'escalated' => (bool) ($result['escalated'] ?? false),
        ]);
    }

    /**
     * @return array<string, int>
     */
    private function computeTabCounts(
        Tenant $tenant,
        User $actor,
        bool $isTa,
        ?\App\Models\DeputyAssignment $deputy,
        bool $isBm,
    ): array {
        $needsDecision = 0;
        if ($isTa) {
            $needsDecision = ApprovalItem::query()
                ->where('tenant_id', $tenant->id)
                ->where('tier_level', 2)
                ->whereIn('status', ['PENDING', 'ESCALATED'])
                ->where('is_payroll_final', false)
                ->count();
        } elseif ($deputy !== null) {
            $q = ApprovalItem::query()
                ->where('tenant_id', $tenant->id)
                ->where('tier_level', 2)
                ->whereIn('status', ['PENDING', 'ESCALATED'])
                ->where('is_payroll_final', false)
                ->where('maker_user_id', '!=', $actor->id);
            if ($actor->branch_id !== null) {
                $q->where('branch_id', '!=', $actor->branch_id);
            }
            $needsDecision = $q->count();
        }

        $payrollFinal = 0;
        if ($isTa) {
            $payrollFinal = ApprovalItem::query()
                ->where('tenant_id', $tenant->id)
                ->where('is_payroll_final', true)
                ->whereIn('status', ['PENDING', 'ESCALATED'])
                ->count();
        } elseif ($deputy !== null && $deputy->grant_payroll_final) {
            $payrollFinal = ApprovalItem::query()
                ->where('tenant_id', $tenant->id)
                ->where('is_payroll_final', true)
                ->whereIn('status', ['PENDING', 'ESCALATED'])
                ->where('payroll_sub_batch', 'REGULAR')
                ->where('maker_user_id', '!=', $actor->id)
                ->count();
        }

        $pendingQ = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->where('tier_level', 1)
            ->where('status', 'PENDING');
        if (! $isTa && $actor->branch_id !== null) {
            $pendingQ->where('branch_id', $actor->branch_id);
        }
        $pending = ($isTa || $isBm) ? $pendingQ->count() : 0;

        $escalatedQ = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->where('tier_level', 2)
            ->whereIn('status', ['PENDING', 'ESCALATED']);
        if (! $isTa && $actor->branch_id !== null) {
            $escalatedQ->where('branch_id', $actor->branch_id);
        }
        $escalated = ($isTa || $isBm) ? $escalatedQ->count() : 0;

        $mySubmissions = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->where('maker_user_id', $actor->id)
            ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
            ->count();

        return [
            'needs_my_decision' => $needsDecision,
            'payroll_final' => $payrollFinal,
            'pending' => $pending,
            'escalated' => $escalated,
            'my_submissions' => $mySubmissions,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeItem(
        ApprovalItem $item,
        Tenant $tenant,
        User $actor,
        bool $isTa,
        bool $isDeputy,
        float $managerLimit,
    ): array {
        $now = Carbon::now();
        $isActive = in_array($item->status, ['PENDING', 'ESCALATED'], true);
        $isOverdue = $isActive && $item->sla_due_at !== null && $item->sla_due_at->isPast() && $item->sla_paused_at === null;
        $bulkCheck = $this->workflow->evaluateBulkEligibility($item, $managerLimit);

        $isMaker = $item->maker_user_id === $actor->id;
        $canSingleOwnerOverride = $isTa
            && $isMaker
            && $tenant->sod_profile === 'LIGHT'
            && ($tenant->single_owner_override_enabled || $item->requires_single_owner_override);

        $cumulativeAgeHours = $item->first_submitted_at !== null
            ? round($item->first_submitted_at->diffInMinutes($now) / 60, 1)
            : 0.0;

        return [
            'id' => $item->id,
            'branch_id' => $item->branch_id,
            'branch_name' => $item->branch?->name,
            'branch_code' => $item->branch?->code,
            'branch_timezone' => $item->branch?->timezone ?? $tenant->default_timezone,
            'subject_type' => $item->subject_type,
            'subject_id' => $item->subject_id,
            'subject_reference' => $item->subject_reference,
            'subject_summary' => $item->subject_summary,
            'maker_user_id' => $item->maker_user_id,
            'maker_name' => $item->maker?->full_name ?? 'Unknown',
            'amount' => (float) $item->amount,
            'tier_level' => (int) $item->tier_level,
            'status' => $item->status,
            'rule_code' => $item->rule_code,
            'resubmit_count' => (int) $item->resubmit_count,
            'version' => (int) $item->version,
            'first_submitted_at' => $item->first_submitted_at?->toIso8601String(),
            'cumulative_age_hours' => $cumulativeAgeHours,
            'sla_due_at' => $item->sla_due_at?->toIso8601String(),
            'sla_paused_at' => $item->sla_paused_at?->toIso8601String(),
            'is_overdue' => $isOverdue,
            'decided_by' => $item->decided_by,
            'decided_by_name' => $item->decider?->full_name,
            'decided_at' => $item->decided_at?->toIso8601String(),
            'decision_notes' => $item->decision_notes,
            'has_anomaly_flag' => (bool) $item->has_anomaly_flag,
            'requires_single_owner_override' => (bool) $item->requires_single_owner_override || $canSingleOwnerOverride,
            'is_payroll_final' => (bool) $item->is_payroll_final,
            'payroll_sub_batch' => $item->payroll_sub_batch,
            'is_period_reopen' => (bool) $item->is_period_reopen,
            'bulk_eligible' => $isActive && $bulkCheck['eligible'] && ! $isMaker,
            'bulk_ineligible_reason' => $bulkCheck['reason'] ?? ($isMaker ? 'Maker cannot bulk-approve own transaction.' : null),
            'is_maker' => $isMaker,
            'can_approve' => $isActive
                && $tenant->status !== 'SUSPENDED_READ_ONLY'
                && (! $isMaker || $canSingleOwnerOverride)
                && ($isTa || $isDeputy || ((int) $item->tier_level === 1 && $actor->hasRole('BRANCH_MANAGER'))),
            'can_resubmit' => $isMaker && $item->status === 'REQUEST_CHANGES',
            'timeline' => is_array($item->timeline) ? $item->timeline : [],
        ];
    }
}

