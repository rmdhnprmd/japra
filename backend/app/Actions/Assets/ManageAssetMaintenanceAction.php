<?php

declare(strict_types=1);

namespace App\Actions\Assets;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\AssetMaintenanceSchedule;
use App\Models\AssetMaintenanceTicket;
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
 * Manages Preventive Maintenance Schedules and Repair/Service Tickets with Approval Limits & GL Expense Posting.
 */
final class ManageAssetMaintenanceAction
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
    public function listSchedules(Tenant $tenant, ?string $branchId = null): array
    {
        return AssetMaintenanceSchedule::query()
            ->with(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'creator:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->orderBy('next_due_date')
            ->limit(150)
            ->get()
            ->map(fn (AssetMaintenanceSchedule $s): array => $this->serializer->serializeSchedule($s))
            ->values()
            ->all();
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listTickets(Tenant $tenant, ?string $branchId = null): array
    {
        return AssetMaintenanceTicket::query()
            ->with(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'journalEntry:id,journal_number', 'creator:id,full_name', 'approver:id,full_name', 'completer:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->orderByDesc('created_at')
            ->limit(150)
            ->get()
            ->map(fn (AssetMaintenanceTicket $t): array => $this->serializer->serializeTicket($t))
            ->values()
            ->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, schedule: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function createSchedule(Tenant $tenant, Branch $branch, User $actor, FixedAsset $asset, array $data, ?string $ipAddress = null): array
    {
        if ($asset->status === 'DISPOSED') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'ASSET_DISPOSED', 'message' => 'Cannot schedule maintenance for a disposed asset.'];
        }

        $code = isset($data['schedule_code']) && trim((string) $data['schedule_code']) !== ''
            ? strtoupper(trim((string) $data['schedule_code']))
            : $this->numberGenerator->next($tenant->id, 'asset_maintenance_schedules', 'schedule_code', 'SCH');

        if (AssetMaintenanceSchedule::query()->where('tenant_id', $tenant->id)->where('schedule_code', $code)->exists()) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'DUPLICATE_SCHEDULE_CODE', 'message' => "Schedule code {$code} already exists."];
        }

        $schedule = AssetMaintenanceSchedule::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'asset_id' => $asset->id,
            'schedule_code' => $code,
            'title' => trim((string) $data['title']),
            'maintenance_type' => strtoupper(trim((string) ($data['maintenance_type'] ?? 'PREVENTIVE'))),
            'interval_days' => (int) $data['interval_days'],
            'next_due_date' => (string) $data['next_due_date'],
            'estimated_cost' => number_format((float) ($data['estimated_cost'] ?? 0), 4, '.', ''),
            'vendor_name' => isset($data['vendor_name']) ? trim((string) $data['vendor_name']) ?: null : null,
            'status' => 'ACTIVE',
            'notes' => isset($data['notes']) ? trim((string) $data['notes']) ?: null : null,
            'created_by' => $actor->id,
            'is_sample_data' => false,
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branch->id,
            actorId: $actor->id,
            eventType: 'ASSET_MAINTENANCE_SCHEDULE_CREATED',
            targetType: 'asset_maintenance_schedule',
            targetId: $schedule->id,
            auditMetadata: ['asset_code' => $asset->asset_code, 'schedule_code' => $schedule->schedule_code],
            ipAddress: $ipAddress,
        );

        $schedule->load(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'creator:id,full_name']);

        return ['ok' => true, 'schedule' => $this->serializer->serializeSchedule($schedule)];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, schedule: array<string, mixed>}
     */
    public function updateSchedule(AssetMaintenanceSchedule $schedule, array $data): array
    {
        $updates = [];
        foreach (['title', 'next_due_date', 'vendor_name', 'notes'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = is_string($data[$field]) ? (trim($data[$field]) !== '' ? trim($data[$field]) : null) : $data[$field];
            }
        }
        if (array_key_exists('interval_days', $data)) {
            $updates['interval_days'] = max(1, (int) $data['interval_days']);
        }
        if (array_key_exists('estimated_cost', $data)) {
            $updates['estimated_cost'] = number_format((float) $data['estimated_cost'], 4, '.', '');
        }
        if (array_key_exists('status', $data)) {
            $updates['status'] = strtoupper(trim((string) $data['status']));
        }

        if ($updates !== []) {
            $schedule->forceFill($updates)->save();
        }

        $schedule->load(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'creator:id,full_name']);

        return ['ok' => true, 'schedule' => $this->serializer->serializeSchedule($schedule)];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, ticket: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function createTicket(Tenant $tenant, Branch $branch, User $actor, FixedAsset $asset, array $data, ?string $ipAddress = null): array
    {
        if ($asset->status === 'DISPOSED') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'ASSET_DISPOSED', 'message' => 'Cannot open maintenance ticket for a disposed asset.'];
        }

        $scheduledDate = (string) ($data['scheduled_date'] ?? now()->toDateString());
        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $branch->id, [$scheduledDate])) {
            return $periodBlock;
        }

        $scheduleId = isset($data['schedule_id']) && $data['schedule_id'] !== '' ? (string) $data['schedule_id'] : null;
        if ($scheduleId !== null) {
            $scheduleExists = AssetMaintenanceSchedule::query()
                ->where('tenant_id', $tenant->id)
                ->where('asset_id', $asset->id)
                ->where('id', $scheduleId)
                ->exists();
            if (! $scheduleExists) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'SCHEDULE_NOT_FOUND', 'message' => 'Maintenance schedule not found for this asset.'];
            }
        }

        $ticketStatus = strtoupper(trim((string) ($data['initial_status'] ?? 'SCHEDULED')));
        if (! in_array($ticketStatus, ['OPEN', 'SCHEDULED'], true)) {
            $ticketStatus = 'OPEN';
        }

        $ticket = DB::transaction(function () use ($tenant, $branch, $actor, $asset, $scheduleId, $data, $scheduledDate, $ticketStatus, $ipAddress): AssetMaintenanceTicket {
            /** @var FixedAsset $lockedAsset */
            $lockedAsset = FixedAsset::query()->where('tenant_id', $tenant->id)->lockForUpdate()->findOrFail($asset->id);
            $prevStatus = $lockedAsset->status === 'MAINTENANCE_SCHEDULED'
                ? ((float) $lockedAsset->accumulated_depreciation > 0 ? 'DEPRECIATED' : 'IN_SERVICE')
                : $lockedAsset->status;

            $ticket = AssetMaintenanceTicket::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'asset_id' => $lockedAsset->id,
                'schedule_id' => $scheduleId,
                'ticket_number' => $this->numberGenerator->next($tenant->id, 'asset_maintenance_tickets', 'ticket_number', 'MNT'),
                'title' => trim((string) $data['title']),
                'issue_description' => isset($data['issue_description']) ? trim((string) $data['issue_description']) ?: null : null,
                'maintenance_type' => strtoupper(trim((string) ($data['maintenance_type'] ?? 'CORRECTIVE'))),
                'scheduled_date' => $scheduledDate,
                'vendor_name' => isset($data['vendor_name']) ? trim((string) $data['vendor_name']) ?: null : null,
                'estimated_cost' => number_format((float) ($data['estimated_cost'] ?? 0), 4, '.', ''),
                'actual_cost' => '0.0000',
                'settlement_coa_code' => isset($data['settlement_coa_code']) ? strtoupper(trim((string) $data['settlement_coa_code'])) : '2101',
                'status' => $ticketStatus,
                'previous_asset_status' => $prevStatus,
                'created_by' => $actor->id,
                'notes' => isset($data['notes']) ? trim((string) $data['notes']) ?: null : null,
                'is_sample_data' => false,
            ]);

            if (in_array($lockedAsset->status, ['IN_SERVICE', 'DEPRECIATED'], true)) {
                $lockedAsset->forceFill(['status' => 'MAINTENANCE_SCHEDULED'])->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'ASSET_MAINTENANCE_TICKET_CREATED',
                targetType: 'asset_maintenance_ticket',
                targetId: $ticket->id,
                auditMetadata: [
                    'ticket_number' => $ticket->ticket_number,
                    'asset_code' => $lockedAsset->asset_code,
                    'estimated_cost' => (float) $ticket->estimated_cost,
                ],
                ipAddress: $ipAddress,
            );

            return $ticket;
        });

        $ticket->load(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'journalEntry:id,journal_number', 'creator:id,full_name']);

        return ['ok' => true, 'ticket' => $this->serializer->serializeTicket($ticket)];
    }

    /**
     * Submits a maintenance ticket cost estimate for Branch Manager (<= Limit) or Tenant Admin (> Limit / BM Maker) approval.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, ticket: array<string, mixed>, approval_item_id: string, tier_level: int, approval_status: string, rule_code: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submitTicketForApproval(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        AssetMaintenanceTicket $ticket,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if (! in_array($ticket->status, ['OPEN', 'SCHEDULED'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_TICKET_STATUS',
                'message' => "Ticket {$ticket->ticket_number} in status {$ticket->status} cannot be submitted for approval.",
            ];
        }

        $estimatedCost = array_key_exists('estimated_cost', $data) && $data['estimated_cost'] !== null
            ? round((float) $data['estimated_cost'], 4)
            : round((float) $ticket->estimated_cost, 4);

        if ($estimatedCost <= 0.0) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'ZERO_MAINTENANCE_COST',
                'message' => 'Estimated maintenance cost must be greater than zero to request cost approval.',
            ];
        }

        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $branch->id, [$ticket->scheduled_date?->toDateString() ?? now()->toDateString()])) {
            return $periodBlock;
        }

        $ticket->loadMissing('asset:id,asset_code,name');
        $existingApproval = $ticket->approval_item_id
            ? ApprovalItem::query()->where('tenant_id', $tenant->id)->find($ticket->approval_item_id)
            : null;

        if ($existingApproval instanceof ApprovalItem && $existingApproval->status === 'REQUEST_CHANGES') {
            $res = $this->approvalWorkflow->resubmit($tenant, $actor, $existingApproval, [
                'amount' => $estimatedCost,
                'subject_summary' => "Maintenance Cost Approval: {$ticket->title} ({$ticket->asset?->asset_code})",
                'resubmit_notes' => $data['notes'] ?? 'Resubmitted maintenance cost request',
            ], $ipAddress);
        } else {
            $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'ASSET_MAINTENANCE',
                'subject_id' => $ticket->id,
                'subject_reference' => $ticket->ticket_number,
                'subject_summary' => "Maintenance Cost: {$ticket->title} ({$ticket->asset?->asset_code})",
                'amount' => $estimatedCost,
                'action_payload' => [
                    'ticket_id' => $ticket->id,
                    'ticket_number' => $ticket->ticket_number,
                    'asset_code' => $ticket->asset?->asset_code,
                    'asset_name' => $ticket->asset?->name,
                    'vendor_name' => $ticket->vendor_name,
                    'estimated_cost' => $estimatedCost,
                    'scheduled_date' => $ticket->scheduled_date?->toDateString(),
                ],
            ], $ipAddress);
        }

        if (! $res['ok']) {
            return $res;
        }

        /** @var ApprovalItem $item */
        $item = $res['item'];
        $ticket->forceFill([
            'estimated_cost' => number_format($estimatedCost, 4, '.', ''),
            'status' => 'PENDING_APPROVAL',
            'approval_item_id' => $item->id,
        ])->save();

        $ticket->load(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'journalEntry:id,journal_number', 'creator:id,full_name']);

        return [
            'ok' => true,
            'ticket' => $this->serializer->serializeTicket($ticket),
            'approval_item_id' => $item->id,
            'tier_level' => (int) $item->tier_level,
            'approval_status' => (string) $item->status,
            'rule_code' => $item->rule_code,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, ticket: array<string, mixed>, approval_status: string, escalated: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function decideTicket(
        Tenant $tenant,
        User $actor,
        AssetMaintenanceTicket $ticket,
        string $decision,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($ticket->status !== 'PENDING_APPROVAL' || $ticket->approval_item_id === null) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'TICKET_NOT_PENDING_APPROVAL', 'message' => 'Ticket does not have an active approval request.'];
        }

        $actor->loadMissing('roles');
        $deputy = ! $actor->isTenantAdmin() ? $this->approvalWorkflow->activeDeputyFor($actor) : null;
        if (! $actor->isTenantAdmin() && $deputy === null && $actor->branch_id !== $ticket->branch_id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch((string) $actor->branch_id, $ticket->branch_id)];
        }

        $item = ApprovalItem::query()->where('tenant_id', $tenant->id)->find($ticket->approval_item_id);
        if (! $item instanceof ApprovalItem) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'APPROVAL_NOT_FOUND', 'message' => 'Linked approval item not found.'];
        }

        $mappedDecision = strtoupper($decision) === 'REQUEST_REVISION' ? 'REQUEST_CHANGES' : strtoupper($decision);
        $res = $this->approvalWorkflow->decide($tenant, $actor, $item, $mappedDecision, $data, $ipAddress);
        if (! $res['ok']) {
            return $res;
        }

        $ticket->refresh()->load(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'journalEntry:id,journal_number', 'creator:id,full_name', 'approver:id,full_name', 'completer:id,full_name']);

        return [
            'ok' => true,
            'ticket' => $this->serializer->serializeTicket($ticket),
            'approval_status' => (string) $res['item']->status,
            'escalated' => (bool) ($res['escalated'] ?? false),
        ];
    }

    public function applyApprovedTicket(ApprovalItem $item, string $outcome, User $actor): void
    {
        $ticket = AssetMaintenanceTicket::query()
            ->where('tenant_id', $item->tenant_id)
            ->lockForUpdate()
            ->find($item->subject_id);

        if (! $ticket instanceof AssetMaintenanceTicket || $ticket->status !== 'PENDING_APPROVAL') {
            return;
        }

        if ($outcome === 'APPROVED') {
            $ticket->forceFill([
                'status' => 'APPROVED',
                'approved_by' => $actor->id,
                'approved_at' => now(),
            ])->save();
        } elseif ($outcome === 'REJECTED') {
            $ticket->forceFill(['status' => 'CANCELLED'])->save();
            $this->restoreAssetStatusIfNoActiveTickets($item->tenant_id, $ticket);
        } elseif ($outcome === 'REQUEST_CHANGES') {
            $ticket->forceFill(['status' => 'OPEN'])->save();
        }
    }

    /**
     * Completes a maintenance ticket, posts 6302 Maintenance Expense journal if actual_cost > 0, and advances schedule.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, ticket: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function completeTicket(
        Tenant $tenant,
        User $actor,
        AssetMaintenanceTicket $ticket,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if (! in_array($ticket->status, ['OPEN', 'SCHEDULED', 'APPROVED'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_TICKET_STATUS',
                'message' => "Ticket {$ticket->ticket_number} in status {$ticket->status} cannot be completed.",
            ];
        }

        $actualCost = array_key_exists('actual_cost', $data) && $data['actual_cost'] !== null
            ? round((float) $data['actual_cost'], 4)
            : round((float) $ticket->estimated_cost, 4);

        if ($actualCost > 0.0) {
            if ($ticket->status !== 'APPROVED') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'MAINTENANCE_APPROVAL_REQUIRED',
                    'message' => 'Maintenance tickets with service cost must be submitted and approved before completion.',
                ];
            }

            if ($ticket->approval_item_id !== null) {
                $approvalItem = ApprovalItem::query()->where('tenant_id', $tenant->id)->find($ticket->approval_item_id);
                $rule = $this->approvalWorkflow->resolveRule($tenant->id, 'ASSET_MAINTENANCE');
                $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
                if ($approvalItem instanceof ApprovalItem && (int) $approvalItem->tier_level === 1 && $actualCost > $managerLimit) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'block' => new StructuredBlockPayload(
                            ruleCode: RuleCode::MANAGER_LIMIT_EXCEEDED,
                            responseCategory: RuleCode::MANAGER_LIMIT_EXCEEDED->category(),
                            i18nKey: 'sod.error.manager_limit_exceeded',
                            userMessage: 'Actual maintenance cost exceeds the approved Branch Manager limit and requires Tenant Admin approval.',
                            nextStepActor: 'TENANT_ADMIN',
                            auditMetadata: ['ticket_id' => $ticket->id, 'actual_cost' => $actualCost, 'manager_limit' => $managerLimit],
                        ),
                    ];
                }
            }
        }

        $completedDate = (string) ($data['completed_date'] ?? now()->toDateString());
        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $ticket->branch_id, [$completedDate])) {
            return $periodBlock;
        }

        $settlementCoa = strtoupper(trim((string) ($data['settlement_coa_code'] ?? $ticket->settlement_coa_code ?? '2101')));
        if (! in_array($settlementCoa, ['1101', '1102', '2101'], true)) {
            $settlementCoa = '2101';
        }

        try {
            DB::transaction(function () use ($tenant, $actor, $ticket, $data, $actualCost, $completedDate, $settlementCoa, $ipAddress): void {
                /** @var AssetMaintenanceTicket $lockedTicket */
                $lockedTicket = AssetMaintenanceTicket::query()->where('tenant_id', $tenant->id)->lockForUpdate()->findOrFail($ticket->id);
                /** @var FixedAsset $lockedAsset */
                $lockedAsset = FixedAsset::query()->where('tenant_id', $tenant->id)->lockForUpdate()->findOrFail($lockedTicket->asset_id);

                $journal = $actualCost > 0.0
                    ? $this->accounting->postMaintenanceExpense(
                        ticket: $lockedTicket,
                        asset: $lockedAsset,
                        actorId: $actor->id,
                        amount: $actualCost,
                        settlementCoaCode: $settlementCoa,
                        postingDate: Carbon::parse($completedDate),
                    )
                    : null;

                $lockedTicket->forceFill([
                    'status' => 'COMPLETED',
                    'actual_cost' => number_format($actualCost, 4, '.', ''),
                    'settlement_coa_code' => $settlementCoa,
                    'completed_date' => $completedDate,
                    'completed_by' => $actor->id,
                    'completed_at' => now(),
                    'journal_entry_id' => $journal?->id,
                    'notes' => isset($data['notes']) ? trim((string) $data['notes']) ?: $lockedTicket->notes : $lockedTicket->notes,
                ])->save();

                if ($lockedTicket->schedule_id !== null) {
                    $schedule = AssetMaintenanceSchedule::query()
                        ->where('tenant_id', $tenant->id)
                        ->lockForUpdate()
                        ->find($lockedTicket->schedule_id);
                    if ($schedule instanceof AssetMaintenanceSchedule) {
                        $nextDue = Carbon::parse($completedDate)->addDays(max(1, (int) $schedule->interval_days))->toDateString();
                        $schedule->forceFill([
                            'last_performed_date' => $completedDate,
                            'next_due_date' => $nextDue,
                        ])->save();
                    }
                }

                $this->restoreAssetStatusIfNoActiveTickets($tenant->id, $lockedTicket);

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $lockedTicket->branch_id,
                    actorId: $actor->id,
                    eventType: 'ASSET_MAINTENANCE_COMPLETED',
                    targetType: 'asset_maintenance_ticket',
                    targetId: $lockedTicket->id,
                    auditMetadata: [
                        'ticket_number' => $lockedTicket->ticket_number,
                        'actual_cost' => $actualCost,
                        'journal_entry_id' => $journal?->id,
                    ],
                    ipAddress: $ipAddress,
                );
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        $ticket->refresh()->load(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'journalEntry:id,journal_number', 'creator:id,full_name', 'approver:id,full_name', 'completer:id,full_name']);

        return ['ok' => true, 'ticket' => $this->serializer->serializeTicket($ticket)];
    }

    /**
     * @return array{ok: true, ticket: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancelTicket(Tenant $tenant, User $actor, AssetMaintenanceTicket $ticket, ?string $ipAddress = null): array
    {
        if (in_array($ticket->status, ['COMPLETED', 'CANCELLED'], true)) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_TICKET_STATUS', 'message' => 'Ticket is already completed or cancelled.'];
        }

        DB::transaction(function () use ($tenant, $actor, $ticket, $ipAddress): void {
            /** @var AssetMaintenanceTicket $lockedTicket */
            $lockedTicket = AssetMaintenanceTicket::query()->where('tenant_id', $tenant->id)->lockForUpdate()->findOrFail($ticket->id);
            $lockedTicket->forceFill(['status' => 'CANCELLED'])->save();
            $this->restoreAssetStatusIfNoActiveTickets($tenant->id, $lockedTicket);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedTicket->branch_id,
                actorId: $actor->id,
                eventType: 'ASSET_MAINTENANCE_CANCELLED',
                targetType: 'asset_maintenance_ticket',
                targetId: $lockedTicket->id,
                auditMetadata: ['ticket_number' => $lockedTicket->ticket_number],
                ipAddress: $ipAddress,
            );
        });

        $ticket->refresh()->load(['branch:id,name', 'asset:id,asset_code,asset_tag,name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'journalEntry:id,journal_number', 'creator:id,full_name']);

        return ['ok' => true, 'ticket' => $this->serializer->serializeTicket($ticket)];
    }

    private function restoreAssetStatusIfNoActiveTickets(string $tenantId, AssetMaintenanceTicket $ticket): void
    {
        $hasOtherActive = AssetMaintenanceTicket::query()
            ->where('tenant_id', $tenantId)
            ->where('asset_id', $ticket->asset_id)
            ->where('id', '!=', $ticket->id)
            ->whereIn('status', ['OPEN', 'SCHEDULED', 'PENDING_APPROVAL', 'APPROVED'])
            ->exists();

        if ($hasOtherActive) {
            return;
        }

        $asset = FixedAsset::query()->where('tenant_id', $tenantId)->lockForUpdate()->find($ticket->asset_id);
        if (! $asset instanceof FixedAsset || $asset->status !== 'MAINTENANCE_SCHEDULED') {
            return;
        }

        $restoredStatus = (float) $asset->accumulated_depreciation > 0.0
            ? 'DEPRECIATED'
            : ($ticket->previous_asset_status && $ticket->previous_asset_status !== 'MAINTENANCE_SCHEDULED'
                ? $ticket->previous_asset_status
                : 'IN_SERVICE');

        $asset->forceFill(['status' => $restoredStatus])->save();
    }
}
