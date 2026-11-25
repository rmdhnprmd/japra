<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Data\StructuredBlockPayload;
use App\Models\Attendance;
use App\Models\Branch;
use App\Models\Employee;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Records daily attendance (single or CSV batch) & handles supervisor verification (PRD 17 §7, PRD 23 §3.2).
 */
final class ManageAttendanceAction
{
    public function __construct(
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $records
     * @return array{ok: true, records: list<Attendance>}|array{ok: false, status: int, error: string, message: string}
     */
    public function recordBatch(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $records,
        string $source = 'MANUAL',
        ?string $ipAddress = null,
    ): array {
        $employeeIds = array_values(array_unique(array_map(
            static fn (array $r): string => (string) $r['employee_id'],
            $records,
        )));

        $employees = Employee::query()
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->whereIn('id', $employeeIds)
            ->get()
            ->keyBy('id');

        if ($employees->count() !== count($employeeIds)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_BRANCH_EMPLOYEE',
                'message' => 'All attendance records must belong to active employees in the target branch.',
            ];
        }

        $saved = DB::transaction(function () use ($tenant, $branch, $actor, $records, $source, $ipAddress): array {
            $results = [];

            foreach ($records as $entry) {
                $date = Carbon::parse((string) $entry['attendance_date'])->toDateString();
                $existing = Attendance::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('employee_id', (string) $entry['employee_id'])
                    ->where('attendance_date', $date)
                    ->first();

                $payload = [
                    'branch_id' => $branch->id,
                    'status' => strtoupper((string) ($entry['status'] ?? 'PRESENT')),
                    'clock_in_at' => ! empty($entry['clock_in_at']) ? Carbon::parse((string) $entry['clock_in_at']) : null,
                    'clock_out_at' => ! empty($entry['clock_out_at']) ? Carbon::parse((string) $entry['clock_out_at']) : null,
                    'overtime_hours' => number_format((float) ($entry['overtime_hours'] ?? 0), 2, '.', ''),
                    'source' => strtoupper($source),
                    'notes' => $entry['notes'] ?? null,
                    'recorded_by' => $actor->id,
                ];

                if ($existing instanceof Attendance) {
                    $existing->forceFill($payload)->save();
                    $results[] = $existing->fresh(['employee', 'recorder', 'verifier']);
                } else {
                    $created = Attendance::create(array_merge($payload, [
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'employee_id' => (string) $entry['employee_id'],
                        'attendance_date' => $date,
                        'is_sample_data' => false,
                    ]));
                    $results[] = $created->fresh(['employee', 'recorder', 'verifier']);
                }
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'ATTENDANCE_RECORDED',
                targetType: 'attendance',
                auditMetadata: ['count' => count($results), 'source' => $source],
                ipAddress: $ipAddress,
            );

            return $results;
        });

        return ['ok' => true, 'records' => $saved];
    }

    /**
     * @return array{ok: true, attendance: Attendance}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function verify(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        Attendance $attendance,
        ?string $ipAddress = null,
    ): array {
        if ($attendance->branch_id !== $branch->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch($branch->id, $attendance->branch_id),
            ];
        }

        if ($attendance->recorded_by === $actor->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->selfApprovalGuard((string) $attendance->recorded_by, $actor->id),
            ];
        }

        $attendance->forceFill([
            'verified_by' => $actor->id,
            'verified_at' => now(),
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branch->id,
            actorId: $actor->id,
            eventType: 'ATTENDANCE_VERIFIED',
            targetType: 'attendance',
            targetId: $attendance->id,
            auditMetadata: ['attendance_date' => $attendance->attendance_date?->toDateString()],
            ipAddress: $ipAddress,
        );

        return ['ok' => true, 'attendance' => $attendance->fresh(['employee', 'recorder', 'verifier'])];
    }
}
