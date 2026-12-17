<?php

declare(strict_types=1);

namespace App\Actions\Projects;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Project;
use App\Models\ProjectMilestone;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Projects\ProjectAccessService;
use App\Services\Projects\ProjectSerializer;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Project Milestones, Deliverable Proof attachments, Billing Requests,
 * Manager/TA Billing Approvals, and Read-Only Billing Queue.
 */
final class ManageProjectMilestoneAction
{
    public function __construct(
        private readonly ProjectAccessService $access,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly ProjectSerializer $serializer,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, milestone: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function createMilestone(Tenant $tenant, User $actor, Project $project, array $data, ?string $ipAddress = null): array
    {
        if ($project->status === 'CLOSED') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PROJECT_CLOSED', 'message' => 'Cannot add milestones to a closed project.'];
        }

        $nextSeq = (int) ProjectMilestone::query()
            ->where('tenant_id', $tenant->id)
            ->where('project_id', $project->id)
            ->max('sequence_no') + 1;

        $code = isset($data['milestone_code']) && trim((string) $data['milestone_code']) !== ''
            ? strtoupper(trim((string) $data['milestone_code']))
            : sprintf('MS-%02d', $nextSeq);

        if (ProjectMilestone::query()->where('tenant_id', $tenant->id)->where('project_id', $project->id)->where('milestone_code', $code)->exists()) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'DUPLICATE_MILESTONE_CODE', 'message' => "Milestone code {$code} already exists on this project."];
        }

        $milestone = ProjectMilestone::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $project->branch_id,
            'project_id' => $project->id,
            'milestone_code' => $code,
            'title' => trim((string) $data['title']),
            'description' => isset($data['description']) ? trim((string) $data['description']) ?: null : null,
            'sequence_no' => (int) ($data['sequence_no'] ?? $nextSeq),
            'due_date' => $data['due_date'] ?? null,
            'progress_pct' => (int) ($data['progress_pct'] ?? 0),
            'billing_amount' => number_format((float) ($data['billing_amount'] ?? 0), 4, '.', ''),
            'status' => 'PENDING',
            'is_sample_data' => false,
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $project->branch_id,
            actorId: $actor->id,
            eventType: 'PROJECT_MILESTONE_CREATED',
            targetType: 'project_milestone',
            targetId: $milestone->id,
            auditMetadata: ['project_code' => $project->project_code, 'milestone_code' => $milestone->milestone_code],
            ipAddress: $ipAddress,
        );

        return ['ok' => true, 'milestone' => $this->serializer->serializeMilestone($milestone)];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, milestone: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateMilestone(Tenant $tenant, User $actor, Project $project, ProjectMilestone $milestone, array $data): array
    {
        if (in_array($milestone->status, ['BILLING_REQUESTED', 'APPROVED', 'INVOICED'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'MILESTONE_LOCKED',
                'message' => "Milestone {$milestone->milestone_code} cannot be edited after billing request or approval.",
            ];
        }

        $updates = [];
        foreach (['title', 'description', 'due_date'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = is_string($data[$field]) ? (trim($data[$field]) !== '' ? trim($data[$field]) : null) : $data[$field];
            }
        }
        if (array_key_exists('progress_pct', $data)) {
            $updates['progress_pct'] = max(0, min(100, (int) $data['progress_pct']));
        }
        if (array_key_exists('billing_amount', $data)) {
            $updates['billing_amount'] = number_format((float) $data['billing_amount'], 4, '.', '');
        }
        if (array_key_exists('status', $data) && in_array($data['status'], ['PENDING', 'IN_PROGRESS'], true)) {
            $updates['status'] = (string) $data['status'];
        }

        if ($updates !== []) {
            $milestone->forceFill($updates)->save();
        }

        $milestone->load(['approvalItem', 'approvalItem.branch:id,timezone', 'salesInvoice', 'deliverableUploader', 'billingRequester', 'approver', 'invoicer']);

        return ['ok' => true, 'milestone' => $this->serializer->serializeMilestone($milestone)];
    }

    /**
     * Attaches deliverable proof (uploaded file OR R2/storage metadata) to a milestone.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, milestone: array<string, mixed>}|array{ok: false, status: int, error: string, message: string}
     */
    public function attachDeliverable(
        Tenant $tenant,
        User $actor,
        Project $project,
        ProjectMilestone $milestone,
        ?UploadedFile $file,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if (in_array($milestone->status, ['APPROVED', 'INVOICED'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'MILESTONE_ALREADY_APPROVED',
                'message' => 'Deliverables cannot be overwritten after billing approval or invoicing.',
            ];
        }

        $now = now();
        if ($file instanceof UploadedFile) {
            $originalName = $file->getClientOriginalName() ?: 'deliverable.pdf';
            $safeName = preg_replace('/[^A-Za-z0-9._-]/', '-', $originalName) ?: 'deliverable.pdf';
            $dir = "tenants/{$tenant->id}/projects/{$project->id}/milestones/{$milestone->id}";
            $storedPath = Storage::disk('local')->putFileAs($dir, $file, Uuid::v7()->toRfc4122().'-'.$safeName);
            $metadata = [
                'file_name' => $originalName,
                'mime_type' => $file->getClientMimeType() ?: 'application/octet-stream',
                'file_size' => $file->getSize() ?: 0,
                'storage_key' => $storedPath,
                'notes' => isset($data['notes']) ? trim((string) $data['notes']) ?: null : null,
                'uploaded_by_name' => $actor->full_name,
                'uploaded_at' => $now->toIso8601String(),
            ];
            $filePath = (string) $storedPath;
        } else {
            $rawPath = trim((string) ($data['file_path'] ?? $data['storage_key'] ?? ''));
            $fileName = trim((string) ($data['file_name'] ?? basename($rawPath ?: 'deliverable-handover.pdf')));
            if ($rawPath === '' && $fileName === '') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'DELIVERABLE_FILE_REQUIRED',
                    'message' => 'Attach a deliverable file or provide deliverable file metadata.',
                ];
            }
            $filePath = $rawPath !== ''
                ? $rawPath
                : "tenants/{$tenant->id}/projects/{$project->id}/milestones/{$milestone->id}/{$fileName}";
            $metadata = [
                'file_name' => $fileName,
                'mime_type' => trim((string) ($data['mime_type'] ?? 'application/pdf')),
                'file_size' => (int) ($data['file_size'] ?? 0),
                'storage_key' => $filePath,
                'notes' => isset($data['notes']) ? trim((string) $data['notes']) ?: null : null,
                'uploaded_by_name' => $actor->full_name,
                'uploaded_at' => $now->toIso8601String(),
            ];
        }

        $milestone->forceFill([
            'deliverable_file_path' => $filePath,
            'deliverable_metadata' => $metadata,
            'deliverable_uploaded_by' => $actor->id,
            'deliverable_uploaded_at' => $now,
            'progress_pct' => array_key_exists('progress_pct', $data) ? max(0, min(100, (int) $data['progress_pct'])) : 100,
            'status' => $milestone->status === 'BILLING_REQUESTED' ? 'BILLING_REQUESTED' : 'DELIVERABLE_UPLOADED',
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $project->branch_id,
            actorId: $actor->id,
            eventType: 'PROJECT_DELIVERABLE_UPLOADED',
            targetType: 'project_milestone',
            targetId: $milestone->id,
            auditMetadata: ['project_code' => $project->project_code, 'milestone_code' => $milestone->milestone_code, 'file_path' => $filePath],
            ipAddress: $ipAddress,
        );

        $milestone->load(['approvalItem', 'approvalItem.branch:id,timezone', 'salesInvoice', 'deliverableUploader', 'billingRequester', 'approver', 'invoicer']);

        return ['ok' => true, 'milestone' => $this->serializer->serializeMilestone($milestone)];
    }

    /**
     * Submits a Milestone Billing Request into Approvals (Tier 1 BM <= Limit, Tier 2 TA > Limit / No Independent BM).
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, milestone: array<string, mixed>, approval_item_id: string, tier_level: int, approval_status: string, rule_code: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function requestBilling(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        Project $project,
        ProjectMilestone $milestone,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if (! in_array($milestone->status, ['DELIVERABLE_UPLOADED', 'PENDING', 'IN_PROGRESS'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_MILESTONE_STATUS',
                'message' => "Milestone {$milestone->milestone_code} in status {$milestone->status} cannot request billing.",
            ];
        }

        if ($milestone->deliverable_file_path === null && $milestone->status !== 'DELIVERABLE_UPLOADED') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'DELIVERABLE_REQUIRED',
                'message' => 'Upload deliverable proof before requesting milestone billing.',
            ];
        }

        $billingAmount = array_key_exists('billing_amount', $data) && $data['billing_amount'] !== null
            ? round((float) $data['billing_amount'], 4)
            : round((float) $milestone->billing_amount, 4);

        if ($billingAmount <= 0.0) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'ZERO_BILLING_AMOUNT',
                'message' => 'Milestone billing amount must be greater than zero.',
            ];
        }

        $billingDate = (string) ($data['billing_date'] ?? now()->toDateString());
        if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $branch->id, [$billingDate])) {
            return $periodBlock;
        }

        $hasUnapprovedLinkedTimesheets = DB::table('project_timesheet_entries')
            ->where('tenant_id', $tenant->id)
            ->where('milestone_id', $milestone->id)
            ->where('is_billable', true)
            ->whereIn('status', ['DRAFT', 'SUBMITTED'])
            ->exists();

        if ($hasUnapprovedLinkedTimesheets) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'UNAPPROVED_MILESTONE_TIMESHEETS',
                'message' => 'All billable timesheet entries linked to this milestone must be approved before requesting billing.',
            ];
        }

        $project->loadMissing('customer:id,name');
        $approvalInput = [
            'subject_type' => 'PROJECT_MILESTONE_BILLING',
            'subject_id' => $milestone->id,
            'subject_reference' => "{$project->project_code} · {$milestone->milestone_code}",
            'subject_summary' => "Milestone Billing: {$milestone->title} ({$project->name})",
            'amount' => $billingAmount,
            'action_payload' => [
                'project_id' => $project->id,
                'project_code' => $project->project_code,
                'project_name' => $project->name,
                'customer_name' => $project->customer?->name,
                'milestone_id' => $milestone->id,
                'milestone_code' => $milestone->milestone_code,
                'milestone_title' => $milestone->title,
                'deliverable_file_path' => $milestone->deliverable_file_path,
                'billing_amount' => $billingAmount,
                'billing_date' => $billingDate,
                'notes' => isset($data['notes']) ? trim((string) $data['notes']) ?: null : null,
            ],
        ];

        $existingApproval = $milestone->approval_item_id
            ? ApprovalItem::query()->where('tenant_id', $tenant->id)->find($milestone->approval_item_id)
            : null;

        if ($existingApproval instanceof ApprovalItem && $existingApproval->status === 'REQUEST_CHANGES') {
            $approvalRes = $this->approvalWorkflow->resubmit($tenant, $actor, $existingApproval, [
                'amount' => $billingAmount,
                'subject_summary' => $approvalInput['subject_summary'],
                'resubmit_notes' => $data['notes'] ?? 'Resubmitted milestone billing request',
            ], $ipAddress);
        } else {
            $approvalRes = $this->approvalWorkflow->submit($tenant, $actor, $branch, $approvalInput, $ipAddress);
        }

        if (! $approvalRes['ok']) {
            return $approvalRes;
        }

        /** @var ApprovalItem $approvalItem */
        $approvalItem = $approvalRes['item'];

        $milestone->forceFill([
            'billing_amount' => number_format($billingAmount, 4, '.', ''),
            'billing_date' => $billingDate,
            'status' => 'BILLING_REQUESTED',
            'billing_requested_by' => $actor->id,
            'billing_requested_at' => now(),
            'approval_item_id' => $approvalItem->id,
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branch->id,
            actorId: $actor->id,
            eventType: 'PROJECT_BILLING_REQUESTED',
            ruleCode: $approvalItem->rule_code,
            targetType: 'project_milestone',
            targetId: $milestone->id,
            auditMetadata: [
                'project_code' => $project->project_code,
                'milestone_code' => $milestone->milestone_code,
                'billing_amount' => $billingAmount,
                'approval_item_id' => $approvalItem->id,
                'tier_level' => (int) $approvalItem->tier_level,
            ],
            ipAddress: $ipAddress,
        );

        $milestone->load(['approvalItem', 'approvalItem.branch:id,timezone', 'salesInvoice', 'deliverableUploader', 'billingRequester', 'approver', 'invoicer']);

        return [
            'ok' => true,
            'milestone' => $this->serializer->serializeMilestone($milestone),
            'approval_item_id' => $approvalItem->id,
            'tier_level' => (int) $approvalItem->tier_level,
            'approval_status' => (string) $approvalItem->status,
            'rule_code' => $approvalItem->rule_code,
        ];
    }

    /**
     * Decides on a Milestone Billing Request via ApprovalWorkflowService (delegated from Projects UI or endpoint).
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, milestone: array<string, mixed>, approval_status: string, escalated: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function decideBilling(
        Tenant $tenant,
        User $actor,
        Project $project,
        ProjectMilestone $milestone,
        string $decision,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($milestone->status !== 'BILLING_REQUESTED' || $milestone->approval_item_id === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'MILESTONE_NOT_PENDING_BILLING',
                'message' => 'Milestone does not have an active billing approval request.',
            ];
        }

        $actor->loadMissing('roles');
        $deputy = ! $actor->isTenantAdmin() ? $this->approvalWorkflow->activeDeputyFor($actor) : null;
        if (! $actor->isTenantAdmin() && $deputy === null && $actor->branch_id !== $project->branch_id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch((string) $actor->branch_id, $project->branch_id),
            ];
        }

        $allowLightOverride = $actor->isTenantAdmin() && $tenant->sod_profile === 'LIGHT';
        if ($milestone->billing_requested_by === $actor->id && ! $allowLightOverride) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard((string) $milestone->billing_requested_by, $actor->id),
            ];
        }

        $mappedDecision = strtoupper($decision) === 'REQUEST_REVISION' ? 'REQUEST_CHANGES' : strtoupper($decision);
        if ($mappedDecision === 'APPROVE') {
            $checkDate = $milestone->billing_date?->toDateString() ?? now()->toDateString();
            if ($periodBlock = $this->access->assertDatesUnlocked($tenant->id, $project->branch_id, [$checkDate])) {
                return $periodBlock;
            }
        }

        $item = ApprovalItem::query()->where('tenant_id', $tenant->id)->find($milestone->approval_item_id);
        if (! $item instanceof ApprovalItem) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'APPROVAL_NOT_FOUND', 'message' => 'Linked approval item not found.'];
        }

        $res = $this->approvalWorkflow->decide($tenant, $actor, $item, $mappedDecision, $data, $ipAddress);
        if (! $res['ok']) {
            return $res;
        }

        $milestone->refresh()->load(['approvalItem', 'approvalItem.branch:id,timezone', 'salesInvoice', 'deliverableUploader', 'billingRequester', 'approver', 'invoicer']);

        return [
            'ok' => true,
            'milestone' => $this->serializer->serializeMilestone($milestone),
            'approval_status' => (string) $res['item']->status,
            'escalated' => (bool) ($res['escalated'] ?? false),
        ];
    }

    /**
     * Pure read-only billing queue for Accountant, BM, TA, and Project Staff.
     *
     * @return list<array<string, mixed>>
     */
    public function billingQueue(Tenant $tenant, ?string $branchId = null): array
    {
        $milestones = ProjectMilestone::query()
            ->with([
                'project:id,project_code,name,customer_id,status',
                'project.customer:id,code,name',
                'branch:id,code,name',
                'approvalItem:id,branch_id,subject_type,status,tier_level,rule_code,amount,first_submitted_at,created_at,sla_due_at,sla_paused_at,decided_at',
                'approvalItem.branch:id,timezone',
                'salesInvoice:id,invoice_number,status,total_amount,paid_amount',
                'billingRequester:id,full_name',
                'approver:id,full_name',
                'invoicer:id,full_name',
            ])
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null && $branchId !== '' && strtoupper($branchId) !== 'ALL', static fn ($q) => $q->where('branch_id', $branchId))
            ->whereIn('status', ['DELIVERABLE_UPLOADED', 'BILLING_REQUESTED', 'APPROVED', 'INVOICED'])
            ->orderByDesc('updated_at')
            ->limit(150)
            ->get();

        $milestoneIds = $milestones->pluck('id')->all();
        $approvedHoursMap = $milestoneIds === []
            ? collect()
            : DB::table('project_timesheet_entries')
                ->where('tenant_id', $tenant->id)
                ->whereIn('milestone_id', $milestoneIds)
                ->where('is_billable', true)
                ->whereIn('status', ['APPROVED', 'BILLED'])
                ->groupBy('milestone_id')
                ->selectRaw('milestone_id, COALESCE(SUM(hours), 0) AS hours_sum')
                ->pluck('hours_sum', 'milestone_id');

        return $milestones->map(function (ProjectMilestone $ms) use ($approvedHoursMap): array {
            $base = $this->serializer->serializeMilestone($ms);
            $base['branch_code'] = $ms->branch?->code;
            $base['branch_name'] = $ms->branch?->name;
            $base['project_code'] = $ms->project?->project_code;
            $base['project_name'] = $ms->project?->name;
            $base['project_status'] = $ms->project?->status;
            $base['customer_id'] = $ms->project?->customer_id;
            $base['customer_name'] = $ms->project?->customer?->name;
            $base['approved_billable_hours'] = round((float) ($approvedHoursMap[$ms->id] ?? 0), 2);

            return $base;
        })->values()->all();
    }
}
