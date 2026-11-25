<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\BusinessUnit;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Onboarding\OnboardingCatalogService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use App\Services\Workspace\WorkspaceQuotaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Exclusive Tenant Admin management for Business Units & Branches (PRD 02 §5.4 & PRD 16).
 */
class UnitBranchController extends Controller
{
    public function __construct(
        private readonly WorkspaceQuotaService $quotaService,
        private readonly OnboardingCatalogService $catalog,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);

        $units = BusinessUnit::where('tenant_id', $tenant->id)
            ->with(['branches' => static fn ($q) => $q->orderBy('created_at')])
            ->orderBy('created_at')
            ->get();

        $branchMemberCounts = DB::table('users')
            ->select(['branch_id', DB::raw('COUNT(*) as member_count')])
            ->where('tenant_id', $tenant->id)
            ->where('status', '!=', 'DEACTIVATED')
            ->whereNotNull('branch_id')
            ->groupBy('branch_id')
            ->pluck('member_count', 'branch_id')
            ->all();

        return response()->json([
            'quotas' => $this->quotaService->summaryForTenant($tenant),
            'business_units' => $units->map(static fn (BusinessUnit $unit): array => [
                'id' => $unit->id,
                'name' => $unit->name,
                'unit_type' => $unit->unit_type,
                'status' => $unit->status,
                'created_at' => $unit->created_at?->toIso8601String(),
                'branches' => $unit->branches->map(static fn (Branch $branch): array => [
                    'id' => $branch->id,
                    'business_unit_id' => $branch->business_unit_id,
                    'code' => $branch->code,
                    'name' => $branch->name,
                    'address' => $branch->address,
                    'phone_number' => $branch->phone_number,
                    'timezone' => $branch->timezone,
                    'tax_scheme' => $branch->tax_scheme,
                    'service_charge_rate' => $branch->service_charge_rate,
                    'is_tax_inclusive' => $branch->is_tax_inclusive,
                    'active_modules' => $branch->active_modules ?? [],
                    'active_roles' => $branch->active_roles ?? [],
                    'offline_sales_limit_hours' => $branch->offline_sales_limit_hours,
                    'status' => $branch->status,
                    'member_count' => (int) ($branchMemberCounts[$branch->id] ?? 0),
                ])->values()->all(),
            ])->values()->all(),
        ]);
    }

    public function storeUnit(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);

        $validated = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:150'],
            'unit_type' => ['required', 'string', 'in:RETAIL,SERVICES,MANUFACTURING,AGENCY'],
        ]);

        if (! $this->quotaService->isUnitTypeAllowed($tenant, $validated['unit_type'])) {
            return $this->sodEngine->blockResponse(
                payload: $this->sodEngine->moduleNotInPlan(
                    featureName: "Business Unit type {$validated['unit_type']}",
                    currentTier: $tenant->subscription_tier,
                    minimumTier: 'BUSINESS',
                ),
                httpStatus: Response::HTTP_FORBIDDEN,
                actor: $user,
                targetType: 'business_unit',
                ipAddress: $request->ip(),
            );
        }

        if (! $this->quotaService->canAddBusinessUnit($tenant)) {
            $quotas = $this->quotaService->summaryForTenant($tenant);

            return response()->json([
                'status' => 'error',
                'code' => 'BUSINESS_UNIT_QUOTA_EXCEEDED',
                'message' => "Plan {$tenant->subscription_tier} allows at most {$quotas['max_business_units']} active business unit(s). Upgrade your plan or archive an unused unit.",
                'quotas' => $quotas,
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $unit = BusinessUnit::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'name' => trim($validated['name']),
            'unit_type' => strtoupper($validated['unit_type']),
            'status' => 'ACTIVE',
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: null,
            actorId: $user->id,
            eventType: 'BUSINESS_UNIT_CREATED',
            targetType: 'business_unit',
            targetId: $unit->id,
            auditMetadata: [
                'name' => $unit->name,
                'unit_type' => $unit->unit_type,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'business_unit' => $unit,
            'quotas' => $this->quotaService->summaryForTenant($tenant),
        ], Response::HTTP_CREATED);
    }

    public function updateUnit(Request $request, string $unitId): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);

        $unit = BusinessUnit::where('tenant_id', $tenant->id)->findOrFail($unitId);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'min:2', 'max:150'],
            'status' => ['sometimes', 'string', 'in:ACTIVE,ARCHIVED'],
        ]);

        if (($validated['status'] ?? null) === 'ARCHIVED' && $unit->status !== 'ARCHIVED') {
            $activeUnitsCount = BusinessUnit::where('tenant_id', $tenant->id)
                ->where('status', 'ACTIVE')
                ->count();

            if ($activeUnitsCount <= 1) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'LAST_ACTIVE_UNIT_CANNOT_BE_ARCHIVED',
                    'message' => 'Cannot archive the last active business unit in your workspace.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            $openShifts = DB::table('pos_shifts')
                ->join('branches', 'branches.id', '=', 'pos_shifts.branch_id')
                ->where('pos_shifts.tenant_id', $tenant->id)
                ->where('branches.business_unit_id', $unit->id)
                ->where('pos_shifts.status', 'OPEN')
                ->exists();

            if ($openShifts) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'POS_REGISTER_STILL_OPEN',
                    'message' => 'Cannot archive business unit while one or more branches have an active OPEN POS shift.',
                ], Response::HTTP_CONFLICT);
            }

            // Archive child branches alongside unit
            Branch::where('tenant_id', $tenant->id)
                ->where('business_unit_id', $unit->id)
                ->where('status', 'ACTIVE')
                ->update(['status' => 'ARCHIVED', 'updated_at' => now()]);
        }

        if (($validated['status'] ?? null) === 'ACTIVE' && $unit->status === 'ARCHIVED') {
            if (! $this->quotaService->canAddBusinessUnit($tenant)) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'BUSINESS_UNIT_QUOTA_EXCEEDED',
                    'message' => 'Cannot restore unit: active business unit quota reached for current plan.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
        }

        $unit->fill([
            'name' => isset($validated['name']) ? trim($validated['name']) : $unit->name,
            'status' => $validated['status'] ?? $unit->status,
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: null,
            actorId: $user->id,
            eventType: 'BUSINESS_UNIT_UPDATED',
            targetType: 'business_unit',
            targetId: $unit->id,
            auditMetadata: [
                'name' => $unit->name,
                'status' => $unit->status,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'business_unit' => $unit->fresh('branches'),
            'quotas' => $this->quotaService->summaryForTenant($tenant),
        ]);
    }

    public function storeBranch(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);

        $validated = $request->validate([
            'business_unit_id' => ['required', 'uuid'],
            'code' => ['required', 'string', 'min:2', 'max:32', 'regex:/^[A-Za-z0-9_-]+$/'],
            'name' => ['required', 'string', 'min:2', 'max:150'],
            'address' => ['nullable', 'string', 'max:500'],
            'phone_number' => ['nullable', 'string', 'max:40'],
            'timezone' => ['required', 'string', 'in:Asia/Jakarta,Asia/Makassar,Asia/Jayapura'],
            'tax_scheme' => ['sometimes', 'string', 'in:NONE,PPN,PB1'],
            'service_charge_rate' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'is_tax_inclusive' => ['sometimes', 'boolean'],
            'active_modules' => ['sometimes', 'array'],
            'active_modules.*' => ['string', 'max:50'],
            'active_roles' => ['sometimes', 'array'],
            'active_roles.*' => ['string', 'max:60'],
        ]);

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

        // Enforce plan addon entitlements on requested modules
        foreach ($requestedModules as $moduleCode) {
            if (in_array($moduleCode, WorkspaceQuotaService::ALL_STANDARD_ADDONS, true)
                && ! $this->quotaService->isAddonAllowed($tenant, $moduleCode)) {
                return $this->sodEngine->blockResponse(
                    payload: $this->sodEngine->moduleNotInPlan(
                        featureName: "Add-on module {$moduleCode}",
                        currentTier: $tenant->subscription_tier,
                        minimumTier: 'BUSINESS',
                    ),
                    httpStatus: Response::HTTP_FORBIDDEN,
                    actor: $user,
                    targetType: 'branch',
                    ipAddress: $request->ip(),
                );
            }
        }

        $activeRoles = isset($validated['active_roles'])
            ? array_values(array_unique(array_map('strtoupper', $validated['active_roles'])))
            : $unitCatalog['default_roles'];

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

        return response()->json([
            'branch' => $branch,
            'quotas' => $this->quotaService->summaryForTenant($tenant),
        ], Response::HTTP_CREATED);
    }

    public function updateBranch(Request $request, string $branchId): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);

        $branch = Branch::where('tenant_id', $tenant->id)->findOrFail($branchId);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'min:2', 'max:150'],
            'address' => ['nullable', 'string', 'max:500'],
            'phone_number' => ['nullable', 'string', 'max:40'],
            'timezone' => ['sometimes', 'string', 'in:Asia/Jakarta,Asia/Makassar,Asia/Jayapura'],
            'tax_scheme' => ['sometimes', 'string', 'in:NONE,PPN,PB1'],
            'service_charge_rate' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'is_tax_inclusive' => ['sometimes', 'boolean'],
            'active_modules' => ['sometimes', 'array'],
            'active_modules.*' => ['string', 'max:50'],
            'active_roles' => ['sometimes', 'array'],
            'active_roles.*' => ['string', 'max:60'],
            'status' => ['sometimes', 'string', 'in:ACTIVE,ARCHIVED'],
        ]);

        if (isset($validated['active_modules'])) {
            $normalizedModules = array_values(array_unique(array_map('strtoupper', $validated['active_modules'])));
            foreach ($normalizedModules as $moduleCode) {
                if (in_array($moduleCode, WorkspaceQuotaService::ALL_STANDARD_ADDONS, true)
                    && ! $this->quotaService->isAddonAllowed($tenant, $moduleCode)) {
                    return $this->sodEngine->blockResponse(
                        payload: $this->sodEngine->moduleNotInPlan(
                            featureName: "Add-on module {$moduleCode}",
                            currentTier: $tenant->subscription_tier,
                            minimumTier: 'BUSINESS',
                        ),
                        httpStatus: Response::HTTP_FORBIDDEN,
                        actor: $user,
                        targetType: 'branch',
                        targetId: $branch->id,
                        ipAddress: $request->ip(),
                    );
                }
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
                'status' => $branch->status,
                'timezone' => $branch->timezone,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'branch' => $branch->fresh(),
            'quotas' => $this->quotaService->summaryForTenant($tenant),
        ]);
    }
}
