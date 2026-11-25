<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles employee leave submissions, annual quota enforcement, and anti-self-approval decisions (PRD 23 §3.2).
 */
final class ManageLeaveAction
{
    public function __construct(
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, leave: LeaveRequest}|array{ok: false, status: int, error: string, message: string}
     */
    public function submit(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $employee = Employee::query()
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->find($data['employee_id']);

        if (! $employee instanceof Employee) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'EMPLOYEE_NOT_FOUND',
                'message' => 'Employee not found in this branch.',
            ];
        }

        $start = Carbon::parse((string) $data['start_date'])->startOfDay();
        $end = Carbon::parse((string) $data['end_date'])->startOfDay();
        if ($end->lt($start)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_LEAVE_DATES',
                'message' => 'Leave end date must be on or after start date.',
            ];
        }

        $totalDays = (int) $start->diffInDays($end) + 1;
        $leaveType = strtoupper((string) ($data['leave_type'] ?? 'ANNUAL'));

        if ($leaveType === 'ANNUAL') {
            $remaining = max(0, (int) $employee->annual_leave_quota - (int) $employee->annual_leave_used);
            if ($totalDays > $remaining) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'LEAVE_QUOTA_EXCEEDED',
                    'message' => "Requested {$totalDays} day(s) exceeds remaining annual leave quota ({$remaining} day(s)).",
                ];
            }
        }

        $leave = DB::transaction(function () use ($tenant, $branch, $actor, $employee, $leaveType, $start, $end, $totalDays, $data, $ipAddress): LeaveRequest {
            $req = LeaveRequest::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'employee_id' => $employee->id,
                'leave_type' => $leaveType,
                'start_date' => $start->toDateString(),
                'end_date' => $end->toDateString(),
                'total_days' => $totalDays,
                'reason' => trim((string) $data['reason']),
                'status' => 'PENDING',
                'requested_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'LEAVE_REQUEST_SUBMITTED',
                targetType: 'leave_request',
                targetId: $req->id,
                auditMetadata: [
                    'employee_id' => $employee->id,
                    'leave_type' => $leaveType,
                    'total_days' => $totalDays,
                ],
                ipAddress: $ipAddress,
            );

            return $req;
        });

        return ['ok' => true, 'leave' => $leave->fresh(['employee', 'requester', 'decider'])];
    }

    /**
     * @return array{ok: true, leave: LeaveRequest}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function decide(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        LeaveRequest $leave,
        string $decision,
        ?string $notes,
        ?string $ipAddress = null,
    ): array {
        if ($leave->branch_id !== $branch->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch($branch->id, $leave->branch_id),
            ];
        }

        if ($leave->status !== 'PENDING') {
            return [
                'ok' => false,
                'status' => Response::HTTP_CONFLICT,
                'error' => 'LEAVE_ALREADY_DECIDED',
                'message' => "Leave request is already {$leave->status}.",
            ];
        }

        $employee = Employee::query()->where('tenant_id', $tenant->id)->lockForUpdate()->findOrFail($leave->employee_id);
        if ($leave->requested_by === $actor->id || $employee->user_id === $actor->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard((string) ($leave->requested_by ?: $employee->user_id), $actor->id),
            ];
        }

        $normalized = strtoupper($decision) === 'APPROVE' ? 'APPROVED' : 'REJECTED';

        if ($normalized === 'APPROVED' && $leave->leave_type === 'ANNUAL') {
            $remaining = max(0, (int) $employee->annual_leave_quota - (int) $employee->annual_leave_used);
            if ((int) $leave->total_days > $remaining) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'LEAVE_QUOTA_EXCEEDED',
                    'message' => 'Employee no longer has enough annual leave quota to approve this request.',
                ];
            }
        }

        DB::transaction(function () use ($tenant, $branch, $actor, $leave, $employee, $normalized, $notes, $ipAddress): void {
            $leave->forceFill([
                'status' => $normalized,
                'decided_by' => $actor->id,
                'decided_at' => now(),
                'decision_notes' => $notes,
            ])->save();

            if ($normalized === 'APPROVED' && $leave->leave_type === 'ANNUAL') {
                $employee->forceFill([
                    'annual_leave_used' => (int) $employee->annual_leave_used + (int) $leave->total_days,
                ])->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: $normalized === 'APPROVED' ? 'LEAVE_REQUEST_APPROVED' : 'LEAVE_REQUEST_REJECTED',
                targetType: 'leave_request',
                targetId: $leave->id,
                auditMetadata: [
                    'employee_id' => $employee->id,
                    'leave_type' => $leave->leave_type,
                    'total_days' => $leave->total_days,
                ],
                ipAddress: $ipAddress,
            );
        });

        return ['ok' => true, 'leave' => $leave->fresh(['employee', 'requester', 'decider'])];
    }
}
