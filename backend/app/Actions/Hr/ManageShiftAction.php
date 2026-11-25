<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Models\Branch;
use App\Models\Employee;
use App\Models\Tenant;
use App\Models\User;
use App\Models\WorkShift;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Creates or updates weekly branch work shift schedules (PRD 17 §7, PRD 23 §3.2).
 */
final class ManageShiftAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $shifts
     * @return array{ok: true, shifts: list<WorkShift>}|array{ok: false, status: int, error: string, message: string}
     */
    public function upsertBatch(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $shifts,
        ?string $ipAddress = null,
    ): array {
        $employeeIds = array_values(array_unique(array_map(
            static fn (array $s): string => (string) $s['employee_id'],
            $shifts,
        )));

        $count = Employee::query()
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->whereIn('id', $employeeIds)
            ->count();

        if ($count !== count($employeeIds)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_BRANCH_EMPLOYEE',
                'message' => 'All scheduled shifts must target employees assigned to this branch.',
            ];
        }

        $saved = DB::transaction(function () use ($tenant, $branch, $actor, $shifts, $ipAddress): array {
            $results = [];
            foreach ($shifts as $entry) {
                $date = Carbon::parse((string) $entry['shift_date'])->toDateString();
                $name = trim((string) $entry['shift_name']);

                $existing = WorkShift::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('employee_id', (string) $entry['employee_id'])
                    ->where('shift_date', $date)
                    ->where('shift_name', $name)
                    ->first();

                $attrs = [
                    'branch_id' => $branch->id,
                    'start_time' => (string) $entry['start_time'],
                    'end_time' => (string) $entry['end_time'],
                    'notes' => $entry['notes'] ?? null,
                ];

                if ($existing instanceof WorkShift) {
                    $existing->forceFill($attrs)->save();
                    $results[] = $existing->fresh(['employee', 'creator']);
                } else {
                    $created = WorkShift::create(array_merge($attrs, [
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'employee_id' => (string) $entry['employee_id'],
                        'shift_date' => $date,
                        'shift_name' => $name,
                        'created_by' => $actor->id,
                        'is_sample_data' => false,
                    ]));
                    $results[] = $created->fresh(['employee', 'creator']);
                }
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'WORK_SHIFTS_SCHEDULED',
                targetType: 'work_shift',
                auditMetadata: ['count' => count($results)],
                ipAddress: $ipAddress,
            );

            return $results;
        });

        return ['ok' => true, 'shifts' => $saved];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, shift: WorkShift}|array{ok: false, status: int, error: string, message: string}
     */
    public function update(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        WorkShift $shift,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($shift->branch_id !== $branch->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'BRANCH_CONTEXT_MISMATCH',
                'message' => 'Cannot modify shift outside your assigned branch.',
            ];
        }

        $updates = [];
        foreach (['shift_date', 'shift_name', 'start_time', 'end_time', 'notes'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = $data[$field];
            }
        }
        if ($updates !== []) {
            $shift->forceFill($updates)->save();
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branch->id,
            actorId: $actor->id,
            eventType: 'WORK_SHIFT_UPDATED',
            targetType: 'work_shift',
            targetId: $shift->id,
            ipAddress: $ipAddress,
        );

        return ['ok' => true, 'shift' => $shift->fresh(['employee', 'creator'])];
    }
}
