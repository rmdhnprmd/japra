<?php

declare(strict_types=1);

namespace App\Actions\Projects;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Project;
use App\Models\ProjectMember;
use App\Models\ProjectMilestone;
use App\Models\ProjectTimesheet;
use App\Models\ProjectTimesheetEntry;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Projects\ProjectAccessService;
use App\Services\Projects\ProjectSerializer;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Project Timesheets (Read-Only list & HR summary, Draft CRUD, Submit, and Manager/TA Approval).
 */
final class ManageProjectTimesheetAction
{
    public function __construct(
        private readonly ProjectAccessService $access,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly ProjectSerializer $serializer,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * Pure read-only timesheets listing (pgsql_read safe).
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function list(Tenant $tenant, ?string $branchId = null, array $filters = []): array
    {
        $query = ProjectTimesheet::query()
            ->with([
                'branch:id,code,name',
                'project:id,project_code,name',
                'worker:id,full_name',
                'submitter:id,full_name',
                'approver:id,full_name',
                'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at',
                'approvalItem.branch:id,timezone',
                'entries.milestone:id,milestone_code,title',
            ])
            ->where('tenant_id', $tenant->id)
            ->orderByDesc('period_start')
            ->orderByDesc('created_at');

        if ($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL') {
            $query->where('branch_id', $branchId);
        }
        if (! empty($filters['project_id'])) {
            $query->where('project_id', (string) $filters['project_id']);
        }
        if (! empty($filters['status']) && strtoupper((string) $filters['status']) !== 'ALL') {
            $query->where('status', strtoupper((string) $filters['status']));
        }
        if (! empty($filters['user_id'])) {
            $query->where('user_id', (string) $filters['user_id']);
        }

        $timesheets = $query->limit(150)->get();

        $summaryStats = DB::table('project_timesheets')
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->when(! empty($filters['project_id']), static fn ($q) => $q->where('project_id', (string) $filters['project_id']))
            ->selectRaw("
                COUNT(*) FILTER (WHERE status = 'DRAFT')::int AS draft_count,
                COUNT(*) FILTER (WHERE status = 'SUBMITTED')::int AS submitted_count,
                COUNT(*) FILTER (WHERE status = 'APPROVED')::int AS approved_count,
                COUNT(*) FILTER (WHERE status = 'REJECTED')::int AS rejected_count,
                COUNT(*) FILTER (WHERE status = 'BILLED')::int AS billed_count,
                COALESCE(SUM(total_hours), 0) AS total_hours,
                COALESCE(SUM(billable_hours), 0) AS billable_hours,
                COALESCE(SUM(non_billable_hours), 0) AS non_billable_hours
            ")
            ->first();

        return [
            'summary' => [
                'draft_count' => (int) ($summaryStats->draft_count ?? 0),
                'submitted_count' => (int) ($summaryStats->submitted_count ?? 0),
                'approved_count' => (int) ($summaryStats->approved_count ?? 0),
                'rejected_count' => (int) ($summaryStats->rejected_count ?? 0),
                'billed_count' => (int) ($summaryStats->billed_count ?? 0),
                'total_hours' => round((float) ($summaryStats->total_hours ?? 0), 2),
                'billable_hours' => round((float) ($summaryStats->billable_hours ?? 0), 2),
                'non_billable_hours' => round((float) ($summaryStats->non_billable_hours ?? 0), 2),
            ],
            'timesheets' => $timesheets->map(fn (ProjectTimesheet $ts): array => $this->serializer->serializeTimesheet($ts))->values()->all(),
        ];
    }

    /**
     * Pure read-only Timesheets Summary for HR & Payroll and Accountant (APPROVED & BILLED hours only).
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function summary(Tenant $tenant, ?string $branchId = null, array $filters = []): array
    {
        $baseQuery = DB::table('project_timesheet_entries as e')
            ->join('project_timesheets as ts', 'ts.id', '=', 'e.timesheet_id')
            ->join('projects as p', 'p.id', '=', 'e.project_id')
            ->join('users as u', 'u.id', '=', 'e.user_id')
            ->leftJoin('branches as br', 'br.id', '=', 'e.branch_id')
            ->where('e.tenant_id', $tenant->id)
            ->whereIn('ts.status', ['APPROVED', 'BILLED'])
            ->whereIn('e.status', ['APPROVED', 'BILLED']);

        if ($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL') {
            $baseQuery->where('e.branch_id', $branchId);
        }
        if (! empty($filters['project_id'])) {
            $baseQuery->where('e.project_id', (string) $filters['project_id']);
        }
        if (! empty($filters['period_start'])) {
            $baseQuery->where('e.work_date', '>=', (string) $filters['period_start']);
        }
        if (! empty($filters['period_end'])) {
            $baseQuery->where('e.work_date', '<=', (string) $filters['period_end']);
        }

        $byStaff = (clone $baseQuery)
            ->groupBy('e.user_id', 'u.full_name', 'u.email', 'e.branch_id', 'br.name')
            ->orderBy('u.full_name')
            ->get([
                'e.user_id',
                'u.full_name as worker_name',
                'u.email as worker_email',
                'e.branch_id',
                'br.name as branch_name',
                DB::raw('COUNT(DISTINCT e.timesheet_id)::int AS approved_timesheets_count'),
                DB::raw('COALESCE(SUM(e.hours), 0) AS total_approved_hours'),
                DB::raw('COALESCE(SUM(CASE WHEN e.is_billable THEN e.hours ELSE 0 END), 0) AS billable_hours'),
                DB::raw('COALESCE(SUM(CASE WHEN NOT e.is_billable THEN e.hours ELSE 0 END), 0) AS non_billable_hours'),
                DB::raw("COALESCE(SUM(CASE WHEN e.status = 'BILLED' THEN e.hours ELSE 0 END), 0) AS billed_hours"),
                DB::raw('COALESCE(SUM(CASE WHEN e.is_billable THEN e.hours * e.hourly_rate ELSE 0 END), 0) AS billable_value'),
            ]);

        $byProject = (clone $baseQuery)
            ->groupBy('e.project_id', 'p.project_code', 'p.name')
            ->orderBy('p.project_code')
            ->get([
                'e.project_id',
                'p.project_code',
                'p.name as project_name',
                DB::raw('COALESCE(SUM(e.hours), 0) AS total_approved_hours'),
                DB::raw('COALESCE(SUM(CASE WHEN e.is_billable THEN e.hours ELSE 0 END), 0) AS billable_hours'),
                DB::raw('COALESCE(SUM(CASE WHEN NOT e.is_billable THEN e.hours ELSE 0 END), 0) AS non_billable_hours'),
                DB::raw('COALESCE(SUM(CASE WHEN e.is_billable THEN e.hours * e.hourly_rate ELSE 0 END), 0) AS billable_value'),
            ]);

        $totalHours = round((float) $byStaff->sum('total_approved_hours'), 2);
        $billableHours = round((float) $byStaff->sum('billable_hours'), 2);
        $nonBillableHours = round((float) $byStaff->sum('non_billable_hours'), 2);
        $billedHours = round((float) $byStaff->sum('billed_hours'), 2);
        $billableValue = round((float) $byStaff->sum('billable_value'), 2);

        return [
            'totals' => [
                'staff_count' => $byStaff->count(),
                'projects_count' => $byProject->count(),
                'total_approved_hours' => $totalHours,
                'billable_hours' => $billableHours,
                'non_billable_hours' => $nonBillableHours,
                'billed_hours' => $billedHours,
                'billable_value' => $billableValue,
            ],
            'by_staff' => $byStaff->map(static fn (object $r): array => [
                'user_id' => (string) $r->user_id,
                'worker_name' => (string) $r->worker_name,
                'worker_email' => $r->worker_email ? (string) $r->worker_email : null,
                'branch_id' => (string) $r->branch_id,
                'branch_name' => $r->branch_name ? (string) $r->branch_name : null,
                'approved_timesheets_count' => (int) $r->approved_timesheets_count,
                'total_approved_hours' => round((float) $r->total_approved_hours, 2),
                'billable_hours' => round((float) $r->billable_hours, 2),
                'non_billable_hours' => round((float) $r->non_billable_hours, 2),
                'billed_hours' => round((float) $r->billed_hours, 2),
                'billable_value' => round((float) $r->billable_value, 2),
            ])->values()->all(),
            'by_project' => $byProject->map(static fn (object $r): array => [
                'project_id' => (string) $r->project_id,
                'project_code' => (string) $r->project_code,
                'project_name' => (string) $r->project_name,
                'total_approved_hours' => round((float) $r->total_approved_hours, 2),
                'billable_hours' => round((float) $r->billable_hours, 2),
                'non_billable_hours' => round((float) $r->non_billable_hours, 2),
                'billable_value' => round((float) $r->billable_value, 2),
            ])->values()->all(),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, timesheet: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $project = Project::query()->where('tenant_id', $tenant->id)->find((string) $data['project_id']);
        if (! $project instanceof Project) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'PROJECT_NOT_FOUND', 'message' => 'Project not found.'];
        }

        if ($project->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $project->branch_id)];
        }

        if ($project->status === 'CLOSED') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PROJECT_CLOSED', 'message' => 'Cannot log timesheets against a closed project.'];
        }

        $entries = is_array($data['entries'] ?? null) ? $data['entries'] : [];
        $validationError = $this->validateEntries($tenant, $project, (string) $data['period_start'], (string) $data['period_end'], $entries);
        if ($validationError !== null) {
            return $validationError;
        }

        $workerId = ! empty($data['user_id']) ? (string) $data['user_id'] : $actor->id;
        if ($workerId !== $actor->id && ! User::query()->where('tenant_id', $tenant->id)->where('id', $workerId)->exists()) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'USER_NOT_FOUND', 'message' => 'Target worker user was not found in this tenant.'];
        }
        $hourlyRate = $this->resolveMemberHourlyRate($tenant->id, $project, $workerId);

        $timesheet = DB::transaction(function () use ($tenant, $branch, $actor, $project, $workerId, $hourlyRate, $data, $entries, $ipAddress): ProjectTimesheet {
            $totals = $this->computeTotals($entries);

            $timesheet = ProjectTimesheet::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'project_id' => $project->id,
                'user_id' => $workerId,
                'timesheet_number' => $this->numberGenerator->next($tenant->id, 'project_timesheets', 'timesheet_number', 'TS'),
                'period_start' => (string) $data['period_start'],
                'period_end' => (string) $data['period_end'],
                'total_hours' => number_format($totals['total'], 2, '.', ''),
                'billable_hours' => number_format($totals['billable'], 2, '.', ''),
                'non_billable_hours' => number_format($totals['non_billable'], 2, '.', ''),
                'status' => 'DRAFT',
                'notes' => isset($data['notes']) ? trim((string) $data['notes']) ?: null : null,
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            $this->insertEntries($tenant->id, $branch->id, $project->id, $timesheet->id, $workerId, $hourlyRate, $entries);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PROJECT_TIMESHEET_CREATED',
                targetType: 'project_timesheet',
                targetId: $timesheet->id,
                auditMetadata: ['timesheet_number' => $timesheet->timesheet_number, 'total_hours' => $totals['total']],
                ipAddress: $ipAddress,
            );

            return $timesheet;
        });

        $timesheet->load(['branch:id,code,name', 'project:id,project_code,name', 'worker:id,full_name', 'entries.milestone:id,milestone_code,title']);

        return ['ok' => true, 'timesheet' => $this->serializer->serializeTimesheet($timesheet)];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, timesheet: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function update(Tenant $tenant, User $actor, ProjectTimesheet $timesheet, array $data): array
    {
        if (! in_array($timesheet->status, ['DRAFT', 'REJECTED'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'TIMESHEET_LOCKED',
                'message' => "Timesheet {$timesheet->timesheet_number} in status {$timesheet->status} cannot be edited.",
            ];
        }

        $project = Project::query()->where('tenant_id', $tenant->id)->findOrFail($timesheet->project_id);
        $periodStart = (string) ($data['period_start'] ?? $timesheet->period_start?->toDateString());
        $periodEnd = (string) ($data['period_end'] ?? $timesheet->period_end?->toDateString());

        $entries = array_key_exists('entries', $data) && is_array($data['entries'])
            ? $data['entries']
            : $timesheet->entries->map(static fn (ProjectTimesheetEntry $e): array => [
                'milestone_id' => $e->milestone_id,
                'work_date' => $e->work_date?->toDateString(),
                'task_title' => $e->task_title,
                'activity_notes' => $e->activity_notes,
                'hours' => (float) $e->hours,
                'is_billable' => (bool) $e->is_billable,
            ])->all();

        $validationError = $this->validateEntries($tenant, $project, $periodStart, $periodEnd, $entries);
        if ($validationError !== null) {
            return $validationError;
        }

        $hourlyRate = $this->resolveMemberHourlyRate($tenant->id, $project, $timesheet->user_id);

        DB::transaction(function () use ($tenant, $timesheet, $project, $periodStart, $periodEnd, $hourlyRate, $data, $entries): void {
            $totals = $this->computeTotals($entries);

            $timesheet->forceFill([
                'period_start' => $periodStart,
                'period_end' => $periodEnd,
                'total_hours' => number_format($totals['total'], 2, '.', ''),
                'billable_hours' => number_format($totals['billable'], 2, '.', ''),
                'non_billable_hours' => number_format($totals['non_billable'], 2, '.', ''),
                'status' => 'DRAFT',
                'notes' => array_key_exists('notes', $data)
                    ? (trim((string) $data['notes']) ?: null)
                    : $timesheet->notes,
            ])->save();

            if (array_key_exists('entries', $data)) {
                ProjectTimesheetEntry::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('timesheet_id', $timesheet->id)
                    ->delete();

                $this->insertEntries($tenant->id, $timesheet->branch_id, $project->id, $timesheet->id, $timesheet->user_id, $hourlyRate, $entries);
            }
        });

        $timesheet->refresh()->load(['branch:id,code,name', 'project:id,project_code,name', 'worker:id,full_name', 'entries.milestone:id,milestone_code,title']);

        return ['ok' => true, 'timesheet' => $this->serializer->serializeTimesheet($timesheet)];
    }

    /**
     * Submits a DRAFT timesheet for Manager/TA approval (or escalates via SOD_NO_INDEPENDENT_CHECKER).
     *
     * @return array{ok: true, timesheet: array<string, mixed>, approval_item_id: string, escalated: bool, rule_code: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submit(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        ProjectTimesheet $timesheet,
        ?string $ipAddress = null,
    ): array {
        if ($timesheet->status !== 'DRAFT') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_TIMESHEET_STATUS',
                'message' => "Only DRAFT timesheets can be submitted (current status: {$timesheet->status}).",
            ];
        }

        $timesheet->load(['entries', 'project']);
        if ($timesheet->entries->isEmpty()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'TIMESHEET_EMPTY',
                'message' => 'Add at least one timesheet activity entry before submitting.',
            ];
        }

        $dates = $timesheet->entries->map(static fn (ProjectTimesheetEntry $e): string => (string) $e->work_date?->toDateString())->all();
        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $branch->id, $dates)) {
            return $periodBlock;
        }

        $existingApproval = $timesheet->approval_item_id
            ? ApprovalItem::query()->where('tenant_id', $tenant->id)->find($timesheet->approval_item_id)
            : null;

        $summaryText = sprintf(
            'Timesheet %s (%s · %.2fh billable / %.2fh total)',
            $timesheet->timesheet_number,
            $timesheet->project?->project_code ?? 'PRJ',
            (float) $timesheet->billable_hours,
            (float) $timesheet->total_hours,
        );

        if ($existingApproval instanceof ApprovalItem && $existingApproval->status === 'REQUEST_CHANGES') {
            $approvalRes = $this->approvalWorkflow->resubmit($tenant, $actor, $existingApproval, [
                'amount' => 0,
                'subject_summary' => $summaryText,
                'resubmit_notes' => 'Resubmitted revised timesheet',
            ], $ipAddress);
        } else {
            $approvalRes = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'PROJECT_TIMESHEET',
                'subject_id' => $timesheet->id,
                'subject_reference' => $timesheet->timesheet_number,
                'subject_summary' => $summaryText,
                'amount' => 0,
                'action_payload' => [
                    'project_id' => $timesheet->project_id,
                    'project_code' => $timesheet->project?->project_code,
                    'project_name' => $timesheet->project?->name,
                    'period_start' => $timesheet->period_start?->toDateString(),
                    'period_end' => $timesheet->period_end?->toDateString(),
                    'total_hours' => (float) $timesheet->total_hours,
                    'billable_hours' => (float) $timesheet->billable_hours,
                    'non_billable_hours' => (float) $timesheet->non_billable_hours,
                ],
            ], $ipAddress);
        }

        if (! $approvalRes['ok']) {
            return $approvalRes;
        }

        /** @var ApprovalItem $approvalItem */
        $approvalItem = $approvalRes['item'];

        DB::transaction(function () use ($tenant, $timesheet, $approvalItem, $actor): void {
            $timesheet->forceFill([
                'status' => 'SUBMITTED',
                'submitted_by' => $actor->id,
                'submitted_at' => now(),
                'approval_item_id' => $approvalItem->id,
            ])->save();

            ProjectTimesheetEntry::query()
                ->where('tenant_id', $tenant->id)
                ->where('timesheet_id', $timesheet->id)
                ->update(['status' => 'SUBMITTED', 'updated_at' => now()]);

            if ($timesheet->project && $timesheet->project->status === 'PROJECT_ACTIVE') {
                $timesheet->project->forceFill(['status' => 'TIMESHEET_SUBMITTED'])->save();
            }
        });

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branch->id,
            actorId: $actor->id,
            eventType: 'PROJECT_TIMESHEET_SUBMITTED',
            ruleCode: $approvalItem->rule_code,
            targetType: 'project_timesheet',
            targetId: $timesheet->id,
            auditMetadata: [
                'timesheet_number' => $timesheet->timesheet_number,
                'total_hours' => (float) $timesheet->total_hours,
                'billable_hours' => (float) $timesheet->billable_hours,
                'approval_item_id' => $approvalItem->id,
                'tier_level' => (int) $approvalItem->tier_level,
            ],
            ipAddress: $ipAddress,
        );

        $timesheet->refresh()->load(['branch:id,code,name', 'project:id,project_code,name', 'worker:id,full_name', 'submitter:id,full_name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'entries.milestone:id,milestone_code,title']);

        return [
            'ok' => true,
            'timesheet' => $this->serializer->serializeTimesheet($timesheet),
            'approval_item_id' => $approvalItem->id,
            'escalated' => (int) $approvalItem->tier_level === 2,
            'rule_code' => $approvalItem->rule_code,
        ];
    }

    /**
     * Approves, requests revision, or rejects a SUBMITTED timesheet with strict Anti-Self-Approval & Period Lock checks.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, timesheet: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function decide(
        Tenant $tenant,
        User $actor,
        ProjectTimesheet $timesheet,
        string $decision,
        array $data,
        ?string $ipAddress = null,
    ): array {
        // 1. Strict Anti-Self-Approval guard (maker/submitter CANNOT approve/decide own timesheet)
        $makerId = (string) ($timesheet->submitted_by ?: $timesheet->created_by ?: $timesheet->user_id);
        if (
            $actor->id === $timesheet->created_by
            || $actor->id === $timesheet->submitted_by
            || $actor->id === $timesheet->user_id
        ) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard($makerId, $actor->id),
            ];
        }

        // 2. Branch scope & approver authority check
        $actor->loadMissing('roles');
        $isTa = $actor->isTenantAdmin();
        $deputy = ! $isTa ? $this->approvalWorkflow->activeDeputyFor($actor) : null;
        $isBm = ! $isTa && $actor->hasRole('BRANCH_MANAGER');

        if (! $isTa && $deputy === null && $actor->branch_id !== $timesheet->branch_id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch((string) $actor->branch_id, $timesheet->branch_id),
            ];
        }

        if (! $isTa && $deputy === null && ! $isBm) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'APPROVAL_PERMISSION_REQUIRED',
                'message' => 'Only a Branch Manager, Tenant Admin, or active Deputy Approver can decide timesheets.',
            ];
        }

        if ($timesheet->status !== 'SUBMITTED') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_TIMESHEET_STATUS',
                'message' => "Timesheet {$timesheet->timesheet_number} must be SUBMITTED before decision.",
            ];
        }

        $timesheet->load('entries');
        $normalizedDecision = strtoupper($decision) === 'REQUEST_REVISION' ? 'REQUEST_CHANGES' : strtoupper($decision);

        if ($normalizedDecision === 'APPROVE') {
            $dates = $timesheet->entries->map(static fn (ProjectTimesheetEntry $e): string => (string) $e->work_date?->toDateString())->all();
            if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $timesheet->branch_id, $dates)) {
                return $periodBlock;
            }
        }

        if ($timesheet->approval_item_id !== null) {
            $item = ApprovalItem::query()->where('tenant_id', $tenant->id)->find($timesheet->approval_item_id);
            if ($item instanceof ApprovalItem) {
                $res = $this->approvalWorkflow->decide($tenant, $actor, $item, $normalizedDecision, $data, $ipAddress);
                if (! $res['ok']) {
                    return $res;
                }

                $timesheet->refresh()->load(['branch:id,code,name', 'project:id,project_code,name', 'worker:id,full_name', 'submitter:id,full_name', 'approver:id,full_name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'entries.milestone:id,milestone_code,title']);

                return ['ok' => true, 'timesheet' => $this->serializer->serializeTimesheet($timesheet)];
            }
        }

        $notes = trim((string) ($data['decision_notes'] ?? ''));
        if (in_array($normalizedDecision, ['REJECT', 'REQUEST_CHANGES'], true) && $notes === '') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'DECISION_NOTES_REQUIRED',
                'message' => 'A written reason is required when rejecting or requesting revision.',
            ];
        }

        $targetStatus = match ($normalizedDecision) {
            'APPROVE' => 'APPROVED',
            'REQUEST_CHANGES' => 'DRAFT',
            default => 'REJECTED',
        };

        DB::transaction(function () use ($tenant, $timesheet, $actor, $targetStatus, $notes): void {
            $timesheet->forceFill([
                'status' => $targetStatus,
                'decision_notes' => $notes !== '' ? $notes : null,
                'approved_by' => $targetStatus === 'APPROVED' ? $actor->id : null,
                'approved_at' => $targetStatus === 'APPROVED' ? now() : null,
            ])->save();

            ProjectTimesheetEntry::query()
                ->where('tenant_id', $tenant->id)
                ->where('timesheet_id', $timesheet->id)
                ->update(['status' => $targetStatus, 'updated_at' => now()]);
        });

        $timesheet->refresh()->load(['branch:id,code,name', 'project:id,project_code,name', 'worker:id,full_name', 'submitter:id,full_name', 'approver:id,full_name', 'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at', 'approvalItem.branch:id,timezone', 'entries.milestone:id,milestone_code,title']);

        return ['ok' => true, 'timesheet' => $this->serializer->serializeTimesheet($timesheet)];
    }

    /**
     * @param  list<array<string, mixed>>  $entries
     * @return ?array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    private function validateEntries(Tenant $tenant, Project $project, string $periodStart, string $periodEnd, array $entries): ?array
    {
        if ($periodEnd < $periodStart) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_PERIOD_RANGE', 'message' => 'Period end date must be on or after period start date.'];
        }

        if ($entries === []) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'ENTRIES_REQUIRED', 'message' => 'At least one activity entry is required.'];
        }

        $dates = [];
        $milestoneIds = [];
        foreach ($entries as $entry) {
            $workDate = (string) ($entry['work_date'] ?? '');
            if ($workDate < $periodStart || $workDate > $periodEnd) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'WORK_DATE_OUT_OF_PERIOD',
                    'message' => "Entry date {$workDate} must fall within {$periodStart} and {$periodEnd}.",
                ];
            }
            if (trim((string) ($entry['activity_notes'] ?? '')) === '') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'ACTIVITY_NOTES_REQUIRED',
                    'message' => 'Activity notes are mandatory for every timesheet entry.',
                ];
            }
            $dates[] = $workDate;
            if (! empty($entry['milestone_id'])) {
                $milestoneIds[] = (string) $entry['milestone_id'];
            }
        }

        if ($milestoneIds !== []) {
            $validCount = ProjectMilestone::query()
                ->where('tenant_id', $tenant->id)
                ->where('project_id', $project->id)
                ->whereIn('id', array_unique($milestoneIds))
                ->count();
            if ($validCount !== count(array_unique($milestoneIds))) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_MILESTONE', 'message' => 'Referenced milestone does not belong to this project.'];
            }
        }

        return $this->access->assertDatesUnlocked($tenant->id, $project->branch_id, $dates);
    }

    private function resolveMemberHourlyRate(string $tenantId, Project $project, string $userId): float
    {
        $memberRate = ProjectMember::query()
            ->where('tenant_id', $tenantId)
            ->where('project_id', $project->id)
            ->where('user_id', $userId)
            ->value('hourly_billing_rate');

        return $memberRate !== null ? (float) $memberRate : (float) $project->default_hourly_rate;
    }

    /**
     * @param  list<array<string, mixed>>  $entries
     * @return array{total: float, billable: float, non_billable: float}
     */
    private function computeTotals(array $entries): array
    {
        $billable = 0.0;
        $nonBillable = 0.0;
        foreach ($entries as $entry) {
            $hours = round((float) ($entry['hours'] ?? 0), 2);
            if ((bool) ($entry['is_billable'] ?? true)) {
                $billable += $hours;
            } else {
                $nonBillable += $hours;
            }
        }

        return [
            'total' => round($billable + $nonBillable, 2),
            'billable' => round($billable, 2),
            'non_billable' => round($nonBillable, 2),
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $entries
     */
    private function insertEntries(
        string $tenantId,
        string $branchId,
        string $projectId,
        string $timesheetId,
        string $userId,
        float $defaultRate,
        array $entries,
    ): void {
        foreach ($entries as $entry) {
            $rate = isset($entry['hourly_rate']) && $entry['hourly_rate'] !== null && $entry['hourly_rate'] !== ''
                ? (float) $entry['hourly_rate']
                : $defaultRate;

            ProjectTimesheetEntry::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'timesheet_id' => $timesheetId,
                'project_id' => $projectId,
                'milestone_id' => ! empty($entry['milestone_id']) ? (string) $entry['milestone_id'] : null,
                'user_id' => $userId,
                'work_date' => (string) $entry['work_date'],
                'task_title' => trim((string) $entry['task_title']),
                'activity_notes' => trim((string) $entry['activity_notes']),
                'hours' => number_format((float) $entry['hours'], 2, '.', ''),
                'is_billable' => (bool) ($entry['is_billable'] ?? true),
                'hourly_rate' => number_format($rate, 4, '.', ''),
                'status' => 'DRAFT',
                'is_sample_data' => false,
            ]);
        }
    }
}
