<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\StoreBusinessUnitRequest;
use App\Http\Requests\Workspace\UpdateBusinessUnitRequest;
use App\Http\Resources\Workspace\BusinessUnitResource;
use App\Models\Branch;
use App\Models\BusinessUnit;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use App\Services\Workspace\CompanyLogoService;
use App\Services\Workspace\WorkspaceQuotaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Exclusive Tenant Admin management for Business Units (PRD 02 §5.4 & PRD 16).
 */
class BusinessUnitController extends Controller
{
    public function __construct(
        private readonly WorkspaceQuotaService $quotaService,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly CompanyLogoService $logoService,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);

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
            'business_units' => $units->map(
                static fn (BusinessUnit $unit): array => (new BusinessUnitResource($unit, $branchMemberCounts))->resolve($request),
            )->values()->all(),
        ]);
    }

    public function store(StoreBusinessUnitRequest $request): JsonResponse
    {
        [$user, $tenant] = $this->resolveTenant($request);
        $validated = $request->validated();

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

        $unit = DB::transaction(function () use ($tenant, $user, $validated, $request): BusinessUnit {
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

            return $unit;
        });

        return response()->json([
            'business_unit' => $unit,
            'quotas' => $this->quotaService->summaryForTenant($tenant),
        ], Response::HTTP_CREATED);
    }

    public function update(UpdateBusinessUnitRequest $request, string $unitId): JsonResponse
    {
        [$user, $tenant] = $this->resolveTenant($request);

        $unit = BusinessUnit::where('tenant_id', $tenant->id)->findOrFail($unitId);
        $validated = $request->validated();
        $isArchiving = ($validated['status'] ?? null) === 'ARCHIVED' && $unit->status !== 'ARCHIVED';

        if ($isArchiving) {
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

        if (array_key_exists('brand_name', $validated)) {
            $trimmedBrand = trim((string) ($validated['brand_name'] ?? ''));
            $unit->brand_name = $trimmedBrand !== '' ? $trimmedBrand : null;
        }

        $logoChanged = false;
        if (array_key_exists('logo_data_url', $validated)) {
            $rawLogo = $validated['logo_data_url'];
            $trimmedLogo = $rawLogo !== null ? trim((string) $rawLogo) : '';

            if ($trimmedLogo === '') {
                $logoChanged = $unit->logo_data_url !== null;
                $unit->logo_data_url = null;
                $unit->logo_updated_at = null;
            } elseif ($trimmedLogo !== $unit->logo_data_url) {
                $normalized = $this->logoService->normalizeLogoDataUrl($trimmedLogo);
                if ($normalized === null) {
                    return response()->json([
                        'status' => 'error',
                        'code' => 'INVALID_LOGO_IMAGE',
                        'message' => 'Logo must be a valid PNG, JPEG, or WEBP image (max 2 MB, at least 16x16px).',
                    ], Response::HTTP_UNPROCESSABLE_ENTITY);
                }

                $unit->logo_data_url = $normalized;
                $unit->logo_updated_at = now();
                $logoChanged = true;
            }
        }

        DB::transaction(function () use ($tenant, $user, $unit, $validated, $isArchiving, $logoChanged, $request): void {
            if ($isArchiving) {
                Branch::where('tenant_id', $tenant->id)
                    ->where('business_unit_id', $unit->id)
                    ->where('status', 'ACTIVE')
                    ->update(['status' => 'ARCHIVED', 'updated_at' => now()]);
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
                    'brand_name' => $unit->brand_name,
                    'has_logo' => $unit->logo_data_url !== null,
                    'logo_updated' => $logoChanged,
                ],
                ipAddress: $request->ip(),
            );
        });

        return response()->json([
            'business_unit' => (new BusinessUnitResource($unit->fresh('branches')))->resolve($request),
            'quotas' => $this->quotaService->summaryForTenant($tenant),
        ]);
    }
}

