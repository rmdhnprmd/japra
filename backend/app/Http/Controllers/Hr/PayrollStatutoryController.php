<?php

declare(strict_types=1);

namespace App\Http\Controllers\Hr;

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Hr\UpdatePayrollStatutoryConfigRequest;
use App\Models\Employee;
use App\Models\PayrollStatutoryConfig;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Hr\BpjsCalculator;
use App\Services\Hr\HrAccessService;
use App\Services\Hr\PayrollCalculationService;
use App\Services\Hr\PayrollStatutoryExportService;
use App\Services\Hr\ThrCalculationService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\SecurityAuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\Response;

/**
 * Manages per-tenant BPJS statutory caps & JKK risk classes (L2-HR-02),
 * THR calculation previews (L2-HR-05), and SIPP / e-Dabu / 1721-A1 / Coretax e-Bupot 21 exports (L2-HR-01).
 */
final class PayrollStatutoryController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $guard,
        private readonly HrAccessService $hrAccess,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly BpjsCalculator $bpjsCalculator,
        private readonly ThrCalculationService $thrCalculator,
        private readonly PayrollCalculationService $payrollCalculator,
        private readonly PayrollStatutoryExportService $exporter,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    #[RequiresPrimaryRead]
    public function showConfig(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.view', 'hr.manage_staff', 'hr.payroll_draft', 'hr.payroll_verify', 'hr.payroll_disburse'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'payroll_statutory_config');
        }

        $cfg = $this->bpjsCalculator->configForTenant($tenant->id);

        return response()->json([
            'data' => $this->serializeConfig($cfg),
            'jkk_risk_options' => collect(PayrollStatutoryConfig::JKK_RISK_CLASSES)->map(
                static fn (float $rate, string $code): array => [
                    'code' => $code,
                    'rate' => $rate,
                    'rate_percent' => round($rate * 100, 2),
                    'label' => PayrollStatutoryConfig::JKK_RISK_LABELS[$code] ?? $code,
                ],
            )->values()->all(),
            'can_edit' => $actor->isTenantAdmin() || $actor->hasRole('HR_PAYROLL'),
        ]);
    }

    public function updateConfig(UpdatePayrollStatutoryConfigRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        if (! $actor->isTenantAdmin() && ! $actor->hasRole('HR_PAYROLL')) {
            return $this->respondFailure([
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->hrAccess->payrollSelfActionBlocked(
                    'Only Tenant Admins or HR Payroll officers may modify statutory BPJS and PPh 21 configurations.',
                    ['actor_id' => $actor->id],
                ),
            ], $request, $actor, 'payroll_statutory_config');
        }

        if (! $actor->isTenantAdmin()) {
            $auth = $this->guard->authorize(
                tenant: $tenant,
                actor: $actor,
                requiredPermissions: ['hr.manage_staff', 'hr.payroll_draft'],
                requestedBranchId: null,
                isMutation: true,
                requireBranch: false,
            );
            if (! $auth['ok']) {
                return $this->respondFailure($auth, $request, $actor, 'payroll_statutory_config');
            }
        }

        $validated = $request->validated();
        $existing = PayrollStatutoryConfig::query()->where('tenant_id', $tenant->id)->first();
        $cfg = $existing ?? PayrollStatutoryConfig::defaultValuesForTenant($tenant->id);

        $attributes = $validated;
        if (isset($validated['jkk_risk_class'])) {
            $class = strtoupper((string) $validated['jkk_risk_class']);
            $attributes['jkk_risk_class'] = $class;
            $attributes['jkk_rate'] = PayrollStatutoryConfig::JKK_RISK_CLASSES[$class] ?? 0.0024;
        }
        $attributes['updated_by'] = $actor->id;

        $cfg->forceFill($attributes);
        $cfg->tenant_id = $tenant->id;
        $cfg->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $actor->branch_id,
            actorId: $actor->id,
            eventType: 'PAYROLL_STATUTORY_CONFIG_UPDATED',
            targetType: 'payroll_statutory_config',
            targetId: $cfg->id,
            auditMetadata: [
                'bpjs_kes_cap' => (float) $cfg->bpjs_kes_cap,
                'bpjs_jp_cap' => (float) $cfg->bpjs_jp_cap,
                'jkk_risk_class' => $cfg->jkk_risk_class,
                'jkk_rate' => (float) $cfg->jkk_rate,
                'default_pph21_method' => $cfg->default_pph21_method,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'data' => $this->serializeConfig($cfg->fresh()),
        ]);
    }

    #[RequiresPrimaryRead]
    public function thrPreview(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'period_year_month' => ['required', 'string', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'thr_holiday_date' => ['required', 'date'],
            'pph21_mode' => ['nullable', 'string', 'in:GROSS,NET,NETT,GROSS_UP'],
            'include_owner' => ['nullable', 'boolean'],
        ]);

        $requestedBranchId = isset($validated['branch_id']) ? (string) $validated['branch_id'] : null;
        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.payroll_draft', 'hr.manage_staff'],
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'thr_preview');
        }

        $isTa = $actor->isTenantAdmin();
        $isHr = $actor->hasRole('HR_PAYROLL');
        $isAccountant = $actor->hasRole('ACCOUNTANT');
        $isBm = $actor->hasRole('BRANCH_MANAGER');
        $effectiveBranchId = $auth['branch']?->id ?? $actor->branch_id;
        $branchHasHrOrAcc = $effectiveBranchId !== null
            ? $this->roleDirectory->hasActiveHrOrAccountant($tenant->id, $effectiveBranchId)
            : true;

        if (! $isTa && ! $isHr && ! $isAccountant && (! $isBm || $branchHasHrOrAcc)) {
            return $this->respondFailure([
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->hrAccess->payrollSelfActionBlocked(
                    'Branch Managers cannot preview THR payroll when active HR or Accountant staff exist.',
                    ['actor_id' => $actor->id],
                ),
            ], $request, $actor, 'thr_preview');
        }

        $includeOwner = (bool) ($validated['include_owner'] ?? true);
        $employees = Employee::query()
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->when($auth['branch'] !== null, static function ($q) use ($auth, $includeOwner): void {
                $q->where(static function ($sub) use ($auth, $includeOwner): void {
                    $sub->where('branch_id', $auth['branch']->id);
                    if ($includeOwner) {
                        $sub->orWhereNull('branch_id');
                    }
                });
            })
            ->orderBy('employee_code')
            ->get();

        $holidayDate = Carbon::parse((string) $validated['thr_holiday_date']);
        $periodYm = (string) $validated['period_year_month'];
        $mode = $validated['pph21_mode'] ?? null;
        $isBmFallbackOnly = ! $isTa && ! $isHr && ! $isAccountant && $isBm;

        $rows = [];
        $totalThr = 0.0;
        $totalPph21 = 0.0;
        $totalNet = 0.0;
        $eligibleCount = 0;

        foreach ($employees as $emp) {
            $scope = $this->hrAccess->resolveBatchScope($emp);
            if ($isBmFallbackOnly && $scope !== 'REGULAR_STAFF') {
                continue;
            }
            if ($auth['branch'] !== null && $emp->branch_id !== null && $emp->branch_id !== $auth['branch']->id && $scope !== 'OWNER_PAYROLL') {
                continue;
            }

            $redacted = ! $isTa && ($scope !== 'REGULAR_STAFF' || $emp->user_id === $actor->id);
            $thrMeta = $this->thrCalculator->calculateForEmployee($emp, $holidayDate);
            $line = $this->payrollCalculator->computeLine($tenant->id, $emp, [
                'period_year_month' => $periodYm,
                'run_type' => 'THR',
                'thr_holiday_date' => $holidayDate->toDateString(),
                'auto_calculate_bpjs' => false,
                'auto_deduct_shortage_claims' => false,
                ...($mode ? ['pph21_mode' => $mode] : []),
            ]);

            if ($thrMeta['thr_amount'] > 0) {
                $eligibleCount++;
            }

            if (! $redacted) {
                $totalThr = round($totalThr + (float) $line['thr_amount'], 2);
                $totalPph21 = round($totalPph21 + (float) $line['pph21_employee'], 2);
                $totalNet = round($totalNet + (float) $line['net_take_home_pay'], 2);
            }

            $rows[] = [
                'employee_id' => $emp->id,
                'employee_code' => $emp->employee_code,
                'employee_name' => $emp->full_name,
                'batch_scope' => $scope,
                'redacted' => $redacted,
                'joined_at' => $thrMeta['joined_at'],
                'service_months' => $thrMeta['service_months'],
                'eligibility' => $thrMeta['eligibility'],
                'prorate_ratio' => $thrMeta['prorate_ratio'],
                'fixed_wage_basis' => $redacted ? null : $thrMeta['fixed_wage_basis'],
                'thr_amount' => $redacted ? null : (float) $line['thr_amount'],
                'pph21_ter_category' => $line['pph21_ter_category'],
                'pph21_ter_rate_percent' => $redacted ? null : $line['pph21_ter_rate_percent'],
                'estimated_pph21' => $redacted ? null : (float) $line['pph21_employee'],
                'estimated_net_thr' => $redacted ? null : (float) $line['net_take_home_pay'],
                'same_month_prior_gross' => $redacted ? null : ($line['pph21_breakdown_json']['same_month_prior_gross'] ?? 0.0),
                'combined_period_gross' => $redacted ? null : ($line['pph21_breakdown_json']['combined_period_taxable_gross'] ?? (float) $line['thr_amount']),
            ];
        }

        return response()->json([
            'period_year_month' => $periodYm,
            'thr_holiday_date' => $holidayDate->toDateString(),
            'summary' => [
                'total_employees' => count($rows),
                'eligible_employees' => $eligibleCount,
                'total_thr_amount' => $totalThr,
                'total_estimated_pph21' => $totalPph21,
                'total_estimated_net' => $totalNet,
            ],
            'items' => $rows,
        ]);
    }

    #[RequiresPrimaryRead]
    public function exportSipp(Request $request): HttpResponse|JsonResponse
    {
        return $this->handlePeriodExport($request, 'sipp', ['csv', 'xlsx']);
    }

    #[RequiresPrimaryRead]
    public function exportEdabu(Request $request): HttpResponse|JsonResponse
    {
        return $this->handlePeriodExport($request, 'edabu', ['csv', 'xlsx']);
    }

    #[RequiresPrimaryRead]
    public function exportCoretaxEbupot21(Request $request): HttpResponse|JsonResponse
    {
        return $this->handlePeriodExport($request, 'coretax-ebupot21', ['csv', 'xlsx', 'xml']);
    }

    #[RequiresPrimaryRead]
    public function export1721A1(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'tax_year' => ['required', 'integer', 'min:2020', 'max:2100'],
            'employee_id' => ['nullable', 'uuid'],
            'format' => ['nullable', 'string', 'in:csv,xlsx,xml'],
        ]);

        if ($denied = $this->authorizeExport($request, $actor, $tenant, $validated['branch_id'] ?? null)) {
            return $denied;
        }

        $result = $this->exporter->export1721A1(
            tenant: $tenant,
            actor: $actor,
            branchId: isset($validated['branch_id']) ? (string) $validated['branch_id'] : null,
            taxYear: (int) $validated['tax_year'],
            employeeId: isset($validated['employee_id']) ? (string) $validated['employee_id'] : null,
            format: (string) ($validated['format'] ?? 'csv'),
            ipAddress: $request->ip(),
        );

        return response($result['content'], Response::HTTP_OK, [
            'Content-Type' => $result['content_type'],
            'Content-Disposition' => 'attachment; filename="'.$result['filename'].'"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * @param  list<string>  $allowedFormats
     */
    private function handlePeriodExport(Request $request, string $kind, array $allowedFormats): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $actor->loadMissing('roles');

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'period_year_month' => ['required', 'string', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'format' => ['nullable', 'string', 'in:'.implode(',', $allowedFormats)],
        ]);

        if ($denied = $this->authorizeExport($request, $actor, $tenant, $validated['branch_id'] ?? null)) {
            return $denied;
        }

        $branchId = isset($validated['branch_id']) ? (string) $validated['branch_id'] : null;
        $periodYm = (string) $validated['period_year_month'];
        $format = (string) ($validated['format'] ?? 'csv');

        $result = match ($kind) {
            'sipp' => $this->exporter->exportSipp($tenant, $actor, $branchId, $periodYm, $format, $request->ip()),
            'edabu' => $this->exporter->exportEdabu($tenant, $actor, $branchId, $periodYm, $format, $request->ip()),
            'coretax-ebupot21' => $this->exporter->exportCoretaxEbupot21($tenant, $actor, $branchId, $periodYm, $format, $request->ip()),
        };

        return response($result['content'], Response::HTTP_OK, [
            'Content-Type' => $result['content_type'],
            'Content-Disposition' => 'attachment; filename="'.$result['filename'].'"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function authorizeExport(Request $request, User $actor, Tenant $tenant, ?string $branchId): ?JsonResponse
    {
        $auth = $this->guard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['hr.export', 'hr.payroll_draft', 'hr.payroll_verify', 'hr.payroll_disburse'],
            requestedBranchId: $branchId,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'payroll_export');
        }

        if (! $actor->isTenantAdmin() && $actor->hasRole('BRANCH_MANAGER') && ! $actor->hasRole('HR_PAYROLL') && ! $actor->hasRole('ACCOUNTANT')) {
            return $this->respondFailure([
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->hrAccess->payrollSelfActionBlocked(
                    'Branch Managers cannot export statutory payroll filings containing staff salaries and NIK/NPWP.',
                    ['actor_id' => $actor->id],
                ),
            ], $request, $actor, 'payroll_export');
        }

        return null;
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeConfig(PayrollStatutoryConfig $cfg): array
    {
        return [
            'id' => $cfg->id,
            'tenant_id' => $cfg->tenant_id,
            'bpjs_kes_enabled' => (bool) $cfg->bpjs_kes_enabled,
            'bpjs_tk_enabled' => (bool) $cfg->bpjs_tk_enabled,
            'bpjs_kes_cap' => (float) $cfg->bpjs_kes_cap,
            'bpjs_jp_cap' => (float) $cfg->bpjs_jp_cap,
            'jkk_risk_class' => $cfg->jkk_risk_class,
            'jkk_rate' => (float) $cfg->jkk_rate,
            'jkk_rate_percent' => round((float) $cfg->jkk_rate * 100, 2),
            'bpjs_kes_employee_rate' => (float) $cfg->bpjs_kes_employee_rate,
            'bpjs_kes_employer_rate' => (float) $cfg->bpjs_kes_employer_rate,
            'bpjs_jht_employee_rate' => (float) $cfg->bpjs_jht_employee_rate,
            'bpjs_jht_employer_rate' => (float) $cfg->bpjs_jht_employer_rate,
            'bpjs_jp_employee_rate' => (float) $cfg->bpjs_jp_employee_rate,
            'bpjs_jp_employer_rate' => (float) $cfg->bpjs_jp_employer_rate,
            'bpjs_jkm_employer_rate' => (float) $cfg->bpjs_jkm_employer_rate,
            'default_pph21_method' => $cfg->default_pph21_method ?: 'GROSS',
            'payslip_password_mode' => $cfg->payslip_password_mode ?: 'NONE',
            'company_npwp' => $cfg->company_npwp,
            'tax_signer_name' => $cfg->tax_signer_name,
            'tax_signer_npwp' => $cfg->tax_signer_npwp,
            'updated_at' => $cfg->updated_at?->toIso8601String(),
        ];
    }
}
