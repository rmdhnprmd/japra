<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\StoreBranchRequest;
use App\Http\Requests\Workspace\UpdateBranchRequest;
use App\Models\Branch;
use App\Models\BusinessUnit;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Onboarding\OnboardingCatalogService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use App\Services\Workspace\WorkspaceQuotaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Exclusive Tenant Admin management for Branches (PRD 02 §5.4 & PRD 16).
 */
class BranchController extends Controller
{
    public function __construct(
        private readonly WorkspaceQuotaService $quotaService,
        private readonly OnboardingCatalogService $catalog,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function store(StoreBranchRequest $request): JsonResponse
    {
        [$user, $tenant] = $this->resolveTenant($request);
        $validated = $request->validated();

        if (! $this->quotaService->canAddBranch($tenant)) {
            $quotas = $this->quotaService->summaryForTenant($tenant);

            return response()->json([
                'status' => 'error',
                'code' => 'BRANCH_QUOTA_EXCEEDED',
                'message' => "Plan {$tenant->subscription_tier} allows at most {$quotas['max_branches']} active branch(es). Upgrade your plan or archive an unused branch.",
                'quotas' => $quotas,
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $unit = BusinessUnit::where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->findOrFail($validated['business_unit_id']);

        $normalizedCode = strtoupper(trim($validated['code']));
        $codeExists = Branch::where('tenant_id', $tenant->id)
            ->where('code', $normalizedCode)
            ->exists();

        if ($codeExists) {
            return response()->json([
                'status' => 'error',
                'code' => 'BRANCH_CODE_TAKEN',
                'message' => "Branch code {$normalizedCode} is already in use in this workspace.",
            ], Response::HTTP_CONFLICT);
        }

        $unitCatalog = $this->catalog->catalogForUnitType($unit->unit_type);
        $requestedModules = isset($validated['active_modules'])
            ? array_values(array_unique(array_map('strtoupper', $validated['active_modules'])))
            : array_values(array_unique(array_merge(
                $unitCatalog['core_modules'],
                array_values(array_filter(
                    $unitCatalog['default_addons'],
                    fn (string $addon): bool => $this->quotaService->isAddonAllowed($tenant, $addon),
                )),
            )));

        if ($blocked = $this->validateAddonEntitlements($tenant, $user, $requestedModules, null, $request->ip())) {
            return $blocked;
        }

        $activeRoles = isset($validated['active_roles'])
            ? array_values(array_unique(array_map('strtoupper', $validated['active_roles'])))
            : $unitCatalog['default_roles'];

        $branch = DB::transaction(function () use (
            $tenant,
            $user,
            $unit,
            $normalizedCode,
            $validated,
            $requestedModules,
            $activeRoles,
            $request,
        ): Branch {
            $branch = Branch::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'business_unit_id' => $unit->id,
                'code' => $normalizedCode,
                'name' => trim($validated['name']),
                'address' => $validated['address'] ?? null,
                'phone_number' => $validated['phone_number'] ?? null,
                'timezone' => $validated['timezone'],
                'tax_scheme' => $validated['tax_scheme'] ?? 'PPN',
                'service_charge_rate' => $validated['service_charge_rate'] ?? '0.0000',
                'is_tax_inclusive' => (bool) ($validated['is_tax_inclusive'] ?? false),
                'use_bins' => (bool) ($validated['use_bins'] ?? false),
                'active_modules' => $requestedModules,
                'active_roles' => $activeRoles,
                'offline_sales_limit_hours' => 72,
                'status' => 'ACTIVE',
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: null,
                actorId: $user->id,
                eventType: 'BRANCH_CREATED',
                targetType: 'branch',
                targetId: $branch->id,
                auditMetadata: [
                    'branch_id' => $branch->id,
                    'code' => $branch->code,
                    'name' => $branch->name,
                    'timezone' => $branch->timezone,
                    'business_unit_id' => $unit->id,
                ],
                ipAddress: $request->ip(),
            );

            return $branch;
        });

        return response()->json([
            'branch' => $branch,
            'quotas' => $this->quotaService->summaryForTenant($tenant),
        ], Response::HTTP_CREATED);
    }

    public function update(UpdateBranchRequest $request, string $branchId): JsonResponse
    {
        [$user, $tenant] = $this->resolveTenant($request);

        $branch = Branch::where('tenant_id', $tenant->id)->findOrFail($branchId);
        $validated = $request->validated();

        if (isset($validated['active_modules'])) {
            $normalizedModules = array_values(array_unique(array_map('strtoupper', $validated['active_modules'])));
            if ($blocked = $this->validateAddonEntitlements($tenant, $user, $normalizedModules, $branch->id, $request->ip())) {
                return $blocked;
            }
            $validated['active_modules'] = $normalizedModules;
        }

        if (($validated['status'] ?? null) === 'ARCHIVED' && $branch->status !== 'ARCHIVED') {
            $activeBranches = Branch::where('tenant_id', $tenant->id)
                ->where('status', 'ACTIVE')
                ->count();

            if ($activeBranches <= 1) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'LAST_ACTIVE_BRANCH_CANNOT_BE_ARCHIVED',
                    'message' => 'Cannot archive the last active branch in your workspace.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            $openShift = DB::table('pos_shifts')
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $branch->id)
                ->where('status', 'OPEN')
                ->exists();

            if ($openShift) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'POS_REGISTER_STILL_OPEN',
                    'message' => 'Cannot archive branch while a POS register shift is still OPEN. Run Force Close Shift first.',
                ], Response::HTTP_CONFLICT);
            }
        }

        if (($validated['status'] ?? null) === 'ACTIVE' && $branch->status === 'ARCHIVED') {
            if (! $this->quotaService->canAddBranch($tenant)) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'BRANCH_QUOTA_EXCEEDED',
                    'message' => 'Cannot restore branch: active branch quota reached for current plan.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
        }

        DB::transaction(function () use ($tenant, $user, $branch, $validated, $request): void {
            $branch->fill($validated)->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $user->id,
                eventType: 'BRANCH_UPDATED',
                targetType: 'branch',
                targetId: $branch->id,
                auditMetadata: [
                    'code' => $branch->code,
                    'name' => $branch->name,
                    'status' => $branch->status,
                    'timezone' => $branch->timezone,
                    'has_address' => filled($branch->address),
                    'has_phone' => filled($branch->phone_number),
                ],
                ipAddress: $request->ip(),
            );
        });

        return response()->json([
            'branch' => $branch->fresh(),
            'quotas' => $this->quotaService->summaryForTenant($tenant),
        ]);
    }

    /**
     * @param  list<string>  $modules
     */
    private function validateAddonEntitlements(
        Tenant $tenant,
        User $actor,
        array $modules,
        ?string $branchId,
        ?string $ipAddress,
    ): ?JsonResponse {
        foreach ($modules as $moduleCode) {
            if (in_array($moduleCode, WorkspaceQuotaService::ALL_STANDARD_ADDONS, true)
                && ! $this->quotaService->isAddonAllowed($tenant, $moduleCode)) {
                return $this->sodEngine->blockResponse(
                    payload: $this->sodEngine->moduleNotInPlan(
                        featureName: "Add-on module {$moduleCode}",
                        currentTier: $tenant->subscription_tier,
                        minimumTier: 'BUSINESS',
                    ),
                    httpStatus: Response::HTTP_FORBIDDEN,
                    actor: $actor,
                    targetType: 'branch',
                    targetId: $branchId,
                    ipAddress: $ipAddress,
                );
            }
        }

        return null;
    }
}
