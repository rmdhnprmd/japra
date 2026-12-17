<?php

declare(strict_types=1);

namespace App\Actions\Projects;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\Project;
use App\Models\ProjectMember;
use App\Models\ProjectMilestone;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Projects\ProjectProfitabilityQuery;
use App\Services\Projects\ProjectSerializer;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Projects & Team Members lifecycle (Read-only overview/detail, Create, Update, Members, Close).
 */
final class ManageProjectAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly ProjectSerializer $serializer,
        private readonly ProjectProfitabilityQuery $profitabilityQuery,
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
        ?string $search = null,
    ): array {
        $query = Project::query()
            ->with(['branch:id,code,name', 'customer:id,code,name', 'salesOrder:id,so_number', 'creator:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->orderByDesc('created_at');

        if ($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL') {
            $query->where('branch_id', $branchId);
        }
        if ($status !== null && $status !== '' && strtoupper($status) !== 'ALL') {
            $query->where('status', strtoupper($status));
        }
        if ($search !== null && trim($search) !== '') {
            $like = '%'.trim($search).'%';
            $query->where(static function ($sub) use ($like): void {
                $sub->where('project_code', 'ilike', $like)
                    ->orWhere('name', 'ilike', $like)
                    ->orWhere('contract_reference', 'ilike', $like)
                    ->orWhereHas('customer', static fn ($cq) => $cq->where('name', 'ilike', $like));
            });
        }

        $projects = $query->limit(100)->get();
        $projectIds = $projects->pluck('id')->all();

        $milestoneMetrics = $projectIds === []
            ? collect()
            : DB::table('project_milestones')
                ->where('tenant_id', $tenant->id)
                ->whereIn('project_id', $projectIds)
                ->groupBy('project_id')
                ->selectRaw('project_id, COUNT(*)::int AS cnt, COALESCE(AVG(progress_pct), 0)::int AS avg_pct')
                ->get()
                ->keyBy('project_id');

        $timesheetMetrics = $projectIds === []
            ? collect()
            : DB::table('project_timesheets')
                ->where('tenant_id', $tenant->id)
                ->whereIn('project_id', $projectIds)
                ->groupBy('project_id')
                ->selectRaw("
                    project_id,
                    COALESCE(SUM(total_hours), 0) AS logged_hours,
                    COALESCE(SUM(CASE WHEN status IN ('APPROVED', 'BILLED') THEN total_hours ELSE 0 END), 0) AS approved_hours,
                    COALESCE(SUM(CASE WHEN status IN ('APPROVED', 'BILLED') THEN billable_hours ELSE 0 END), 0) AS billable_hours
                ")
                ->get()
                ->keyBy('project_id');

        $memberCounts = $projectIds === []
            ? collect()
            : DB::table('project_members')
                ->where('tenant_id', $tenant->id)
                ->whereIn('project_id', $projectIds)
                ->groupBy('project_id')
                ->selectRaw('project_id, COUNT(*)::int AS cnt')
                ->pluck('cnt', 'project_id');

        $statusCounts = DB::table('projects')
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->selectRaw('status, COUNT(*)::int AS total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $totals = DB::table('projects')
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->selectRaw('COALESCE(SUM(contract_value), 0) AS contract_total, COALESCE(SUM(budget_hours), 0) AS budget_hours_total')
            ->first();

        $pendingBilling = (int) DB::table('project_milestones')
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->where('status', 'BILLING_REQUESTED')
            ->count();

        $serializedProjects = $projects->map(function (Project $p) use ($milestoneMetrics, $timesheetMetrics, $memberCounts): array {
            $mm = $milestoneMetrics->get($p->id);
            $tm = $timesheetMetrics->get($p->id);

            return $this->serializer->serializeProjectSummary($p, [
                'milestones_count' => (int) ($mm->cnt ?? 0),
                'avg_milestone_progress_pct' => (int) ($mm->avg_pct ?? 0),
                'logged_hours' => round((float) ($tm->logged_hours ?? 0), 2),
                'approved_hours' => round((float) ($tm->approved_hours ?? 0), 2),
                'billable_hours' => round((float) ($tm->billable_hours ?? 0), 2),
                'members_count' => (int) ($memberCounts[$p->id] ?? 0),
            ]);
        })->values()->all();

        $customers = Customer::query()
            ->where('tenant_id', $tenant->id)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'code', 'name'])
            ->map(static fn (Customer $c): array => ['id' => $c->id, 'code' => $c->code, 'name' => $c->name])
            ->values()
            ->all();

        $salesOrders = SalesOrder::query()
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereNotIn('status', ['CANCELLED'])
            ->orderByDesc('created_at')
            ->limit(100)
            ->get(['id', 'so_number', 'customer_id', 'total_amount', 'status'])
            ->map(static fn (SalesOrder $so): array => [
                'id' => $so->id,
                'so_number' => $so->so_number,
                'customer_id' => $so->customer_id,
                'total_amount' => (float) $so->total_amount,
                'status' => $so->status,
            ])
            ->values()
            ->all();

        $users = User::query()
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where(static fn ($sub) => $sub->where('branch_id', $branchId)->orWhereNull('branch_id')))
            ->orderBy('full_name')
            ->limit(200)
            ->get(['id', 'full_name', 'email', 'branch_id'])
            ->map(static fn (User $u): array => [
                'id' => $u->id,
                'full_name' => $u->full_name,
                'email' => $u->email,
                'branch_id' => $u->branch_id,
            ])
            ->values()
            ->all();

        return [
            'summary' => [
                'active_projects' => (int) ($statusCounts['PROJECT_ACTIVE'] ?? 0),
                'timesheet_submitted_projects' => (int) ($statusCounts['TIMESHEET_SUBMITTED'] ?? 0),
                'milestone_billed_projects' => (int) ($statusCounts['MILESTONE_BILLED'] ?? 0),
                'invoiced_projects' => (int) ($statusCounts['INVOICED'] ?? 0),
                'closed_projects' => (int) ($statusCounts['CLOSED'] ?? 0),
                'total_contract_value' => round((float) ($totals->contract_total ?? 0), 2),
                'total_budget_hours' => round((float) ($totals->budget_hours_total ?? 0), 2),
                'pending_billing_requests' => $pendingBilling,
            ],
            'projects' => $serializedProjects,
            'lookups' => [
                'customers' => $customers,
                'sales_orders' => $salesOrders,
                'users' => $users,
            ],
        ];
    }

    /**
     * Pure read-only detail query.
     *
     * @return ?array<string, mixed>
     */
    public function show(Tenant $tenant, string $projectId): ?array
    {
        $project = Project::query()
            ->with([
                'branch:id,code,name',
                'customer:id,code,name',
                'salesOrder:id,so_number',
                'creator:id,full_name',
                'members.user:id,full_name,email',
                'milestones.approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at',
                'milestones.approvalItem.branch:id,timezone',
                'milestones.salesInvoice:id,invoice_number,status,total_amount',
                'milestones.deliverableUploader:id,full_name',
                'milestones.billingRequester:id,full_name',
                'milestones.approver:id,full_name',
                'milestones.invoicer:id,full_name',
                'timesheets.worker:id,full_name',
                'timesheets.approver:id,full_name',
                'timesheets.approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at',
                'timesheets.approvalItem.branch:id,timezone',
            ])
            ->where('tenant_id', $tenant->id)
            ->find($projectId);

        if (! $project instanceof Project) {
            return null;
        }

        $loggedHours = round((float) $project->timesheets->sum('total_hours'), 2);
        $approvedHours = round((float) $project->timesheets->whereIn('status', ['APPROVED', 'BILLED'])->sum('total_hours'), 2);
        $billableHours = round((float) $project->timesheets->whereIn('status', ['APPROVED', 'BILLED'])->sum('billable_hours'), 2);
        $nonBillableHours = round((float) $project->timesheets->whereIn('status', ['APPROVED', 'BILLED'])->sum('non_billable_hours'), 2);
        $billedHours = round((float) $project->timesheets->where('status', 'BILLED')->sum('billable_hours'), 2);

        $milestones = $project->milestones;
        $avgPct = $milestones->isEmpty() ? 0 : (int) round((float) $milestones->avg('progress_pct'));

        return [
            'project' => $this->serializer->serializeProjectSummary($project, [
                'milestones_count' => $milestones->count(),
                'avg_milestone_progress_pct' => $avgPct,
                'logged_hours' => $loggedHours,
                'approved_hours' => $approvedHours,
                'billable_hours' => $billableHours,
                'members_count' => $project->members->count(),
            ]),
            'hours_breakdown' => [
                'budget_hours' => (float) $project->budget_hours,
                'logged_hours' => $loggedHours,
                'approved_hours' => $approvedHours,
                'billable_hours' => $billableHours,
                'non_billable_hours' => $nonBillableHours,
                'billed_hours' => $billedHours,
                'remaining_budget_hours' => max(0.0, round((float) $project->budget_hours - $loggedHours, 2)),
            ],
            'members' => $project->members->map(fn (ProjectMember $m): array => $this->serializer->serializeMember($m))->values()->all(),
            'milestones' => $milestones->map(fn (ProjectMilestone $ms): array => $this->serializer->serializeMilestone($ms))->values()->all(),
            'timesheets' => $project->timesheets->map(fn ($ts): array => $this->serializer->serializeTimesheet($ts))->values()->all(),
            'profitability' => $this->profitabilityQuery->execute($project),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function profitability(Project $project): array
    {
        return $this->profitabilityQuery->execute($project);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, detail: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $code = isset($data['project_code']) && trim((string) $data['project_code']) !== ''
            ? strtoupper(trim((string) $data['project_code']))
            : $this->numberGenerator->next($tenant->id, 'projects', 'project_code', 'PRJ');

        if (Project::query()->where('tenant_id', $tenant->id)->where('project_code', $code)->exists()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'DUPLICATE_PROJECT_CODE',
                'message' => "Project code {$code} already exists.",
            ];
        }

        if (! empty($data['customer_id'])) {
            $customerExists = Customer::query()->where('tenant_id', $tenant->id)->where('id', $data['customer_id'])->exists();
            if (! $customerExists) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'CUSTOMER_NOT_FOUND', 'message' => 'Customer not found.'];
            }
        }

        if (! empty($data['sales_order_id'])) {
            $soExists = SalesOrder::query()->where('tenant_id', $tenant->id)->where('id', $data['sales_order_id'])->exists();
            if (! $soExists) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'SO_NOT_FOUND', 'message' => 'Referenced Sales Order not found.'];
            }
        }

        $project = DB::transaction(function () use ($tenant, $branch, $actor, $data, $code, $ipAddress): Project {
            $project = Project::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'customer_id' => $data['customer_id'] ?? null,
                'sales_order_id' => $data['sales_order_id'] ?? null,
                'project_code' => $code,
                'name' => trim((string) $data['name']),
                'contract_reference' => isset($data['contract_reference']) ? trim((string) $data['contract_reference']) ?: null : null,
                'description' => isset($data['description']) ? trim((string) $data['description']) ?: null : null,
                'budget_hours' => number_format((float) ($data['budget_hours'] ?? 0), 2, '.', ''),
                'cost_budget_amount' => number_format((float) ($data['cost_budget_amount'] ?? 0), 4, '.', ''),
                'contract_value' => number_format((float) ($data['contract_value'] ?? 0), 4, '.', ''),
                'default_hourly_rate' => number_format((float) ($data['default_hourly_rate'] ?? 0), 4, '.', ''),
                'start_date' => $data['start_date'] ?? null,
                'due_date' => $data['due_date'] ?? null,
                'status' => 'PROJECT_ACTIVE',
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            if (! empty($data['members']) && is_array($data['members'])) {
                foreach ($data['members'] as $m) {
                    if (empty($m['user_id'])) {
                        continue;
                    }
                    $rawCostRate = $m['cost_rate_per_hour'] ?? $m['internal_cost_rate'] ?? null;
                    ProjectMember::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'branch_id' => $branch->id,
                        'project_id' => $project->id,
                        'user_id' => (string) $m['user_id'],
                        'role_label' => trim((string) ($m['role_label'] ?? 'MEMBER')) ?: 'MEMBER',
                        'hourly_billing_rate' => isset($m['hourly_billing_rate']) && $m['hourly_billing_rate'] !== ''
                            ? number_format((float) $m['hourly_billing_rate'], 4, '.', '')
                            : null,
                        'cost_rate_per_hour' => $rawCostRate !== null && $rawCostRate !== ''
                            ? number_format((float) $rawCostRate, 4, '.', '')
                            : null,
                        'is_sample_data' => false,
                    ]);
                }
            }

            if (! empty($data['milestones']) && is_array($data['milestones'])) {
                $seq = 1;
                foreach ($data['milestones'] as $ms) {
                    $msCode = isset($ms['milestone_code']) && trim((string) $ms['milestone_code']) !== ''
                        ? strtoupper(trim((string) $ms['milestone_code']))
                        : sprintf('MS-%02d', $seq);
                    ProjectMilestone::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'branch_id' => $branch->id,
                        'project_id' => $project->id,
                        'milestone_code' => $msCode,
                        'title' => trim((string) $ms['title']),
                        'description' => isset($ms['description']) ? trim((string) $ms['description']) ?: null : null,
                        'sequence_no' => $seq++,
                        'due_date' => $ms['due_date'] ?? null,
                        'progress_pct' => (int) ($ms['progress_pct'] ?? 0),
                        'billing_amount' => number_format((float) ($ms['billing_amount'] ?? 0), 4, '.', ''),
                        'status' => 'PENDING',
                        'is_sample_data' => false,
                    ]);
                }
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PROJECT_CREATED',
                targetType: 'project',
                targetId: $project->id,
                auditMetadata: ['project_code' => $project->project_code, 'contract_value' => (float) $project->contract_value],
                ipAddress: $ipAddress,
            );

            return $project;
        });

        return ['ok' => true, 'detail' => $this->show($tenant, $project->id) ?? []];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, detail: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function update(Tenant $tenant, User $actor, Project $project, array $data, ?string $ipAddress = null): array
    {
        if ($project->status === 'CLOSED') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PROJECT_CLOSED', 'message' => 'Closed projects cannot be modified.'];
        }

        $updates = [];
        foreach (['name', 'contract_reference', 'description', 'customer_id', 'sales_order_id', 'start_date', 'due_date'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = is_string($data[$field]) ? (trim($data[$field]) !== '' ? trim($data[$field]) : null) : $data[$field];
            }
        }
        if (array_key_exists('budget_hours', $data)) {
            $updates['budget_hours'] = number_format((float) $data['budget_hours'], 2, '.', '');
        }
        if (array_key_exists('cost_budget_amount', $data)) {
            $updates['cost_budget_amount'] = number_format((float) $data['cost_budget_amount'], 4, '.', '');
        }
        if (array_key_exists('contract_value', $data)) {
            $updates['contract_value'] = number_format((float) $data['contract_value'], 4, '.', '');
        }
        if (array_key_exists('default_hourly_rate', $data)) {
            $updates['default_hourly_rate'] = number_format((float) $data['default_hourly_rate'], 4, '.', '');
        }

        if ($updates !== []) {
            $project->forceFill($updates)->save();
            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $project->branch_id,
                actorId: $actor->id,
                eventType: 'PROJECT_UPDATED',
                targetType: 'project',
                targetId: $project->id,
                auditMetadata: ['project_code' => $project->project_code],
                ipAddress: $ipAddress,
            );
        }

        return ['ok' => true, 'detail' => $this->show($tenant, $project->id) ?? []];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, member: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function upsertMember(Tenant $tenant, User $actor, Project $project, array $data): array
    {
        $targetUser = User::query()->where('tenant_id', $tenant->id)->find((string) $data['user_id']);
        if (! $targetUser instanceof User) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'USER_NOT_FOUND', 'message' => 'Team member user was not found in this tenant.'];
        }

        $member = ProjectMember::query()
            ->where('tenant_id', $tenant->id)
            ->where('project_id', $project->id)
            ->where('user_id', $targetUser->id)
            ->first();

        $rate = isset($data['hourly_billing_rate']) && $data['hourly_billing_rate'] !== ''
            ? number_format((float) $data['hourly_billing_rate'], 4, '.', '')
            : null;
        $rawCostRate = $data['cost_rate_per_hour'] ?? $data['internal_cost_rate'] ?? null;
        $costRate = $rawCostRate !== null && $rawCostRate !== ''
            ? number_format((float) $rawCostRate, 4, '.', '')
            : null;
        $roleLabel = trim((string) ($data['role_label'] ?? 'MEMBER')) ?: 'MEMBER';

        if ($member instanceof ProjectMember) {
            $member->forceFill([
                'role_label' => $roleLabel,
                'hourly_billing_rate' => $rate,
                'cost_rate_per_hour' => $costRate,
            ])->save();
        } else {
            $member = ProjectMember::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $project->branch_id,
                'project_id' => $project->id,
                'user_id' => $targetUser->id,
                'role_label' => $roleLabel,
                'hourly_billing_rate' => $rate,
                'cost_rate_per_hour' => $costRate,
                'is_sample_data' => false,
            ]);
        }

        $member->load('user:id,full_name,email');

        return ['ok' => true, 'member' => $this->serializer->serializeMember($member)];
    }

    /**
     * @return array{ok: true}|array{ok: false, status: int, error: string, message: string}
     */
    public function removeMember(Tenant $tenant, Project $project, string $memberId): array
    {
        $deleted = ProjectMember::query()
            ->where('tenant_id', $tenant->id)
            ->where('project_id', $project->id)
            ->where('id', $memberId)
            ->delete();

        if ($deleted === 0) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'MEMBER_NOT_FOUND', 'message' => 'Project member not found.'];
        }

        return ['ok' => true];
    }

    /**
     * @return array{ok: true, detail: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function close(Tenant $tenant, User $actor, Project $project, ?string $ipAddress = null): array
    {
        if ($project->status === 'CLOSED') {
            return ['ok' => true, 'detail' => $this->show($tenant, $project->id) ?? []];
        }

        $hasPendingTimesheets = DB::table('project_timesheets')
            ->where('tenant_id', $tenant->id)
            ->where('project_id', $project->id)
            ->where('status', 'SUBMITTED')
            ->exists();

        if ($hasPendingTimesheets) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PENDING_TIMESHEETS_EXIST',
                'message' => 'Approve or reject all submitted timesheets before closing the project.',
            ];
        }

        $hasPendingMilestones = DB::table('project_milestones')
            ->where('tenant_id', $tenant->id)
            ->where('project_id', $project->id)
            ->where('status', 'BILLING_REQUESTED')
            ->exists();

        if ($hasPendingMilestones) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PENDING_BILLING_APPROVALS',
                'message' => 'Decide all pending milestone billing requests before closing the project.',
            ];
        }

        $project->forceFill([
            'status' => 'CLOSED',
            'closed_by' => $actor->id,
            'closed_at' => now(),
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $project->branch_id,
            actorId: $actor->id,
            eventType: 'PROJECT_CLOSED',
            targetType: 'project',
            targetId: $project->id,
            auditMetadata: ['project_code' => $project->project_code],
            ipAddress: $ipAddress,
        );

        return ['ok' => true, 'detail' => $this->show($tenant, $project->id) ?? []];
    }
}
