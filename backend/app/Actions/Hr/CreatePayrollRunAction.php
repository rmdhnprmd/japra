<?php

declare(strict_types=1);

namespace App\Actions\Hr;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\Employee;
use App\Models\PayrollBatch;
use App\Models\PayrollBatchItem;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingPeriodGuard;
use App\Services\Hr\HrAccessService;
use App\Services\Hr\PayrollCalculationService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Generates multi-sub-batch payroll drafts with mandatory auto-split into
 * REGULAR_STAFF, EXECUTIVE_OFFICER, and OWNER_PAYROLL (PRD 05 §6.7.4, PRD 23 §3.3).
 */
final class CreatePayrollRunAction
{
    public function __construct(
        private readonly HrAccessService $hrAccess,
        private readonly PayrollCalculationService $calculator,
        private readonly AccountingPeriodGuard $periodGuard,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, run_group_id: string, batches: list<PayrollBatch>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        $actor->loadMissing('roles');
        $periodYm = (string) $data['period_year_month'];

        $periodCheck = $this->periodGuard->assertPostingAllowed($tenant->id, $branch->id, Carbon::parse("{$periodYm}-01"));
        if (! $periodCheck['ok']) {
            return ['ok' => false, 'status' => $periodCheck['status'], 'block' => $periodCheck['block']];
        }

        // Authority check: HR_PAYROLL, ACCOUNTANT (fallback), TA (Trial/Light Acting-as-BM), or BM ONLY when 0 HR & 0 Accountant
        $isTa = $actor->isTenantAdmin();
        $isHr = $actor->hasRole('HR_PAYROLL');
        $isAccountant = $actor->hasRole('ACCOUNTANT');
        $isBm = $actor->hasRole('BRANCH_MANAGER');

        if (! $isTa && ! $isHr && ! $isAccountant) {
            if (! $isBm || $this->roleDirectory->hasActiveHrOrAccountant($tenant->id, $branch->id)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->hrAccess->payrollSelfActionBlocked(
                        'Branch Managers are blocked from Payroll unless the branch has zero HR and zero Accountant staff.',
                        ['actor_id' => $actor->id, 'branch_id' => $branch->id],
                    ),
                ];
            }
        }

        $entriesInput = isset($data['entries']) && is_array($data['entries']) ? $data['entries'] : [];
        $entriesByEmpId = [];
        foreach ($entriesInput as $entry) {
            $entriesByEmpId[(string) $entry['employee_id']] = $entry;
        }

        $isBmFallbackOnly = ! $isTa && ! $isHr && ! $isAccountant && $isBm;

        if ($entriesByEmpId !== []) {
            $employees = Employee::query()
                ->where('tenant_id', $tenant->id)
                ->whereIn('id', array_keys($entriesByEmpId))
                ->get();

            // Strict self-action guard when user explicitly picks employee_ids
            if (! $isTa) {
                foreach ($employees as $emp) {
                    $scope = $this->hrAccess->resolveBatchScope($emp);
                    if ($emp->user_id === $actor->id || $scope !== 'REGULAR_STAFF') {
                        return [
                            'ok' => false,
                            'status' => Response::HTTP_FORBIDDEN,
                            'block' => $this->hrAccess->payrollSelfActionBlocked(
                                'You cannot explicitly draft or modify payroll lines for yourself, executives, or the Tenant Admin.',
                                ['actor_id' => $actor->id, 'employee_id' => $emp->id, 'scope' => $scope],
                            ),
                        ];
                    }
                }
            }
        } else {
            $includeOwner = (bool) ($data['include_owner'] ?? true);
            $employees = Employee::query()
                ->where('tenant_id', $tenant->id)
                ->where('status', 'ACTIVE')
                ->where(static function ($q) use ($branch, $includeOwner): void {
                    $q->where('branch_id', $branch->id);
                    if ($includeOwner) {
                        $q->orWhereNull('branch_id');
                    }
                })
                ->orderBy('employee_code')
                ->get();
        }

        $runType = strtoupper((string) ($data['run_type'] ?? 'MONTHLY'));
        if (! in_array($runType, ['MONTHLY', 'THR'], true)) {
            $runType = 'MONTHLY';
        }
        $thrHolidayDate = $runType === 'THR'
            ? (isset($data['thr_holiday_date']) && $data['thr_holiday_date'] !== '' ? (string) $data['thr_holiday_date'] : "{$periodYm}-28")
            : null;

        $defaultInput = [
            'period_year_month' => $periodYm,
            'run_type' => $runType,
            'thr_holiday_date' => $thrHolidayDate,
            'auto_calculate_bpjs' => $runType === 'THR'
                ? (bool) ($data['auto_calculate_bpjs'] ?? false)
                : (bool) ($data['auto_calculate_bpjs'] ?? true),
            'auto_deduct_shortage_claims' => (bool) ($data['auto_deduct_shortage_claims'] ?? ($runType !== 'THR')),
            'auto_cap_shortage' => (bool) ($data['auto_cap_shortage'] ?? true),
            'force_annual_reconciliation' => (bool) ($data['force_annual_reconciliation'] ?? false),
        ];
        if (! empty($data['default_pph21_mode'])) {
            $defaultInput['pph21_mode'] = strtoupper((string) $data['default_pph21_mode']);
        }
        if (array_key_exists('auto_calculate_pph21', $data)) {
            $defaultInput['auto_calculate_pph21'] = (bool) $data['auto_calculate_pph21'];
        }

        $groupedLines = [
            'REGULAR_STAFF' => [],
            'EXECUTIVE_OFFICER' => [],
            'OWNER_PAYROLL' => [],
        ];

        try {
            foreach ($employees as $emp) {
                $scope = $this->hrAccess->resolveBatchScope($emp);

                // BM fallback is restricted strictly to non-manager regular staff
                if ($isBmFallbackOnly && $scope !== 'REGULAR_STAFF') {
                    continue;
                }

                // Non-owner tenant-wide branch_id=null employees only belong in OWNER_PAYROLL
                if ($emp->branch_id !== null && $emp->branch_id !== $branch->id && $scope !== 'OWNER_PAYROLL') {
                    continue;
                }

                $empInput = array_merge($defaultInput, $entriesByEmpId[$emp->id] ?? []);
                $line = $this->calculator->computeLine(
                    tenantId: $tenant->id,
                    employee: $emp,
                    input: $empInput,
                    allowBaseSalaryOverride: $isTa,
                );

                // In bulk THR runs, skip ineligible employees (<1 month tenure / 0 THR) unless explicitly listed
                if ($runType === 'THR' && $entriesByEmpId === [] && (float) $line['thr_amount'] <= 0.0) {
                    continue;
                }

                $groupedLines[$scope][] = $line;
            }
        } catch (\InvalidArgumentException $e) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PAYROLL_CALCULATION_ERROR',
                'message' => $e->getMessage(),
            ];
        }

        $nonEmptyScopes = array_filter($groupedLines, static fn (array $lines): bool => $lines !== []);
        if ($nonEmptyScopes === []) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'NO_ELIGIBLE_EMPLOYEES',
                'message' => 'No active eligible employees found for payroll generation in this scope.',
            ];
        }

        $normalizedIdemKey = $idempotencyKey !== null && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null;
        $runGroupId = Uuid::v7()->toRfc4122();
        $soloAdminStrict = $tenant->sod_profile === 'STRICT' && $this->roleDirectory->countActiveTenantAdmins($tenant->id) < 2;

        $createdBatches = DB::transaction(function () use (
            $tenant,
            $branch,
            $actor,
            $periodYm,
            $runType,
            $thrHolidayDate,
            $nonEmptyScopes,
            $runGroupId,
            $soloAdminStrict,
            $data,
            $normalizedIdemKey,
            $ipAddress,
        ): array {
            $batches = [];
            $scopeIndex = 0;
            $typePrefix = $runType === 'THR' ? 'THR' : 'PAY';

            foreach ($nonEmptyScopes as $scope => $lines) {
                $scopeIndex++;
                $batchId = Uuid::v7()->toRfc4122();
                $suffix = match ($scope) {
                    'REGULAR_STAFF' => 'REG',
                    'EXECUTIVE_OFFICER' => 'EXEC',
                    'OWNER_PAYROLL' => 'OWN',
                    default => 'PAY',
                };
                $batchNumber = $this->numberGenerator->next($tenant->id, 'payroll_batches', 'batch_number', "{$typePrefix}-{$suffix}");

                $totalGross = array_sum(array_column($lines, 'gross_salary'));
                $totalThr = array_sum(array_column($lines, 'thr_amount'));
                $totalPph21 = array_sum(array_column($lines, 'pph21_employee'));
                $totalBpjsEmp = array_sum(array_column($lines, 'bpjs_employee_total'));
                $totalBpjsEr = array_sum(array_column($lines, 'bpjs_employer_total'));
                $totalShortage = array_sum(array_column($lines, 'shortage_claim_deduction'));
                $totalNet = array_sum(array_column($lines, 'net_take_home_pay'));
                $hasYearEndRec = collect($lines)->contains(static fn (array $l): bool => (bool) ($l['is_year_end_reconciliation'] ?? false));

                $batch = PayrollBatch::create([
                    'id' => $batchId,
                    'tenant_id' => $tenant->id,
                    'branch_id' => $branch->id,
                    'run_group_id' => $runGroupId,
                    'batch_number' => $batchNumber,
                    'period_year_month' => $periodYm,
                    'run_type' => $runType,
                    'thr_holiday_date' => $thrHolidayDate,
                    'is_year_end_reconciliation' => $hasYearEndRec,
                    'batch_scope' => $scope,
                    'status' => 'DRAFT',
                    'requires_auditor_oversight' => $scope === 'OWNER_PAYROLL' && $soloAdminStrict,
                    'total_gross_amount' => number_format($totalGross, 4, '.', ''),
                    'total_thr_amount' => number_format($totalThr, 4, '.', ''),
                    'total_pph21_amount' => number_format($totalPph21, 4, '.', ''),
                    'total_bpjs_employee' => number_format($totalBpjsEmp, 4, '.', ''),
                    'total_bpjs_employer' => number_format($totalBpjsEr, 4, '.', ''),
                    'total_shortage_deduction' => number_format($totalShortage, 4, '.', ''),
                    'total_net_amount' => number_format($totalNet, 4, '.', ''),
                    'created_by' => $actor->id,
                    'notes' => $data['notes'] ?? null,
                    'cost_center_id' => isset($data['cost_center_id']) && $data['cost_center_id'] !== '' ? (string) $data['cost_center_id'] : null,
                    'department_id' => isset($data['department_id']) && $data['department_id'] !== '' ? (string) $data['department_id'] : null,
                    'project_id' => isset($data['project_id']) && $data['project_id'] !== '' ? (string) $data['project_id'] : null,
                    'idempotency_key' => $scopeIndex === 1 ? $normalizedIdemKey : null,
                    'is_sample_data' => false,
                ]);

                foreach ($lines as $line) {
                    PayrollBatchItem::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'payroll_batch_id' => $batch->id,
                        'employee_id' => $line['employee_id'],
                        'base_salary' => number_format($line['base_salary'], 4, '.', ''),
                        'allowances_amount' => number_format($line['allowances_amount'], 4, '.', ''),
                        'overtime_amount' => number_format($line['overtime_amount'], 4, '.', ''),
                        'thr_amount' => number_format($line['thr_amount'], 4, '.', ''),
                        'bonus_amount' => number_format($line['bonus_amount'], 4, '.', ''),
                        'pph21_mode' => $line['pph21_mode'],
                        'pph21_gross_up_allowance' => number_format($line['pph21_gross_up_allowance'], 4, '.', ''),
                        'pph21_employer_borne' => number_format($line['pph21_employer_borne'], 4, '.', ''),
                        'gross_salary' => number_format($line['gross_salary'], 4, '.', ''),
                        'pph21_employee' => number_format($line['pph21_employee'], 4, '.', ''),
                        'pph21_ter_category' => $line['pph21_ter_category'],
                        'pph21_ter_rate_percent' => $line['pph21_ter_rate_percent'] !== null ? number_format((float) $line['pph21_ter_rate_percent'], 4, '.', '') : null,
                        'pph21_taxable_gross' => number_format($line['pph21_taxable_gross'], 4, '.', ''),
                        'pph21_annual_reconciliation_adjustment' => number_format($line['pph21_annual_reconciliation_adjustment'], 4, '.', ''),
                        'pph21_calculation_method' => $line['pph21_calculation_method'],
                        'pph21_breakdown_json' => $line['pph21_breakdown_json'],
                        'bpjs_kes_employee' => number_format($line['bpjs_kes_employee'], 4, '.', ''),
                        'bpjs_jht_employee' => number_format($line['bpjs_jht_employee'], 4, '.', ''),
                        'bpjs_jp_employee' => number_format($line['bpjs_jp_employee'], 4, '.', ''),
                        'bpjs_kes_employer' => number_format($line['bpjs_kes_employer'], 4, '.', ''),
                        'bpjs_jkk_employer' => number_format($line['bpjs_jkk_employer'], 4, '.', ''),
                        'bpjs_jkm_employer' => number_format($line['bpjs_jkm_employer'], 4, '.', ''),
                        'bpjs_jht_employer' => number_format($line['bpjs_jht_employer'], 4, '.', ''),
                        'bpjs_jp_employer' => number_format($line['bpjs_jp_employer'], 4, '.', ''),
                        'bpjs_employer_total' => number_format($line['bpjs_employer_total'], 4, '.', ''),
                        'shortage_claim_deduction' => number_format($line['shortage_claim_deduction'], 4, '.', ''),
                        'shortage_claim_carry_forward' => number_format($line['shortage_claim_carry_forward'], 4, '.', ''),
                        'shortage_claim_id' => $line['shortage_claim_id'],
                        'net_take_home_pay' => number_format($line['net_take_home_pay'], 4, '.', ''),
                        'is_sample_data' => false,
                    ]);
                }

                $batches[] = $batch->fresh(['branch', 'creator', 'items.employee', 'payoutBatch.items']);
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'PAYROLL_RUN_DRAFTED',
                targetType: 'payroll_run',
                targetId: $runGroupId,
                auditMetadata: [
                    'period_year_month' => $periodYm,
                    'run_type' => $runType,
                    'scopes' => array_keys($nonEmptyScopes),
                    'batch_ids' => array_map(static fn (PayrollBatch $b): string => $b->id, $batches),
                ],
                ipAddress: $ipAddress,
            );

            return $batches;
        });

        return [
            'ok' => true,
            'run_group_id' => $runGroupId,
            'batches' => $createdBatches,
        ];
    }
}
