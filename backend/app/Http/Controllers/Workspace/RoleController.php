<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\BuiltInRoles;
use App\Services\Rbac\PermissionCatalog;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use App\Services\Workspace\WorkspaceQuotaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Exclusive Tenant Admin management for Roles & Permissions (PRD 07 §6.10 & PRD 14 §2).
 * - Built-in roles are strictly immutable.
 * - Custom roles MUST be created via Duplicate Built-in Role (locked on BASIC plan).
 * - Tenant-exclusive permissions cannot be granted to branch custom roles.
 */
class RoleController extends Controller
{
    public function __construct(
        private readonly WorkspaceQuotaService $quotaService,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);
        $quotas = $this->quotaService->summaryForTenant($tenant);

        $roles = Role::where('tenant_id', $tenant->id)
            ->with('permissions')
            ->withCount('users')
            ->orderByDesc('is_built_in')
            ->orderBy('created_at')
            ->get();

        $catalogIndexed = PermissionCatalog::indexed();

        return response()->json([
            'can_create_custom_roles' => (bool) $quotas['can_create_custom_roles'],
            'subscription_tier' => $tenant->subscription_tier,
            'task_markers' => PermissionCatalog::TASK_MARKERS,
            'permission_catalog' => PermissionCatalog::definitions(),
            'roles' => $roles->map(static fn (Role $role): array => [
                'id' => $role->id,
                'code' => $role->code,
                'name' => $role->name,
                'is_built_in' => $role->is_built_in,
                'base_built_in_code' => $role->base_built_in_code,
                'member_count' => (int) ($role->users_count ?? 0),
                'permissions' => $role->permissions->map(static fn (Permission $perm): array => [
                    'id' => $perm->id,
                    'code' => $perm->code,
                    'module' => $perm->module,
                    'task_marker' => $perm->task_marker,
                    'label' => $catalogIndexed[$perm->code]['label'] ?? $perm->code,
                    'is_tenant_exclusive' => (bool) ($catalogIndexed[$perm->code]['is_tenant_exclusive'] ?? false),
                ])->values()->all(),
            ])->values()->all(),
        ]);
    }

    public function duplicate(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);
        $quotas = $this->quotaService->summaryForTenant($tenant);

        if (! $quotas['can_create_custom_roles']) {
            return $this->sodEngine->blockResponse(
                payload: $this->sodEngine->moduleNotInPlan(
                    featureName: 'Custom Roles (Duplicate Built-in Role)',
                    currentTier: $tenant->subscription_tier,
                    minimumTier: 'BUSINESS',
                ),
                httpStatus: Response::HTTP_FORBIDDEN,
                actor: $user,
                targetType: 'role',
                ipAddress: $request->ip(),
            );
        }

        $validated = $request->validate([
            'base_role_code' => ['required', 'string', 'in:'.implode(',', BuiltInRoles::BRANCH_BUILT_IN_CODES)],
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'permission_codes' => ['sometimes', 'array', 'min:1'],
            'permission_codes.*' => ['string', 'max:100'],
        ]);

        $baseCode = strtoupper($validated['base_role_code']);
        $permissionCodes = isset($validated['permission_codes'])
            ? array_values(array_unique($validated['permission_codes']))
            : PermissionCatalog::defaultPermissionsForRole($baseCode);

        $forbiddenPerms = $this->findForbiddenTenantPermissions($permissionCodes);
        if ($forbiddenPerms !== []) {
            return response()->json([
                'status' => 'error',
                'code' => 'TENANT_LEVEL_PERMISSION_FORBIDDEN',
                'message' => 'Tenant-level permissions (Billing, Workspace, Roles, Payroll Final, System) cannot be assigned to custom branch roles.',
                'forbidden_permissions' => $forbiddenPerms,
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $permissions = Permission::whereIn('code', $permissionCodes)->get();
        if ($permissions->count() !== count($permissionCodes)) {
            return response()->json([
                'status' => 'error',
                'code' => 'UNKNOWN_PERMISSION_CODE',
                'message' => 'One or more permission codes are not in the canonical JapraERP catalog.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $slugCode = 'CUSTOM_'.strtoupper(Str::slug($validated['name'], '_'));
        $slugCode = substr($slugCode, 0, 52);
        if (Role::where('tenant_id', $tenant->id)->where('code', $slugCode)->exists()) {
            $slugCode .= '_'.strtoupper(Str::random(4));
        }

        $role = Role::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'code' => $slugCode,
            'name' => trim($validated['name']),
            'is_built_in' => false,
            'base_built_in_code' => $baseCode,
        ]);

        $pivotRows = $permissions->map(static fn (Permission $perm): array => [
            'role_id' => $role->id,
            'permission_id' => $perm->id,
        ])->all();

        DB::table('role_permission')->insert($pivotRows);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: null,
            actorId: $user->id,
            eventType: 'CUSTOM_ROLE_CREATED',
            targetType: 'role',
            targetId: $role->id,
            auditMetadata: [
                'code' => $role->code,
                'name' => $role->name,
                'base_built_in_code' => $baseCode,
                'permission_codes' => $permissionCodes,
            ],
            ipAddress: $request->ip(),
        );

        $role->load('permissions');

        return response()->json([
            'role' => [
                'id' => $role->id,
                'code' => $role->code,
                'name' => $role->name,
                'is_built_in' => false,
                'base_built_in_code' => $role->base_built_in_code,
                'member_count' => 0,
                'permissions' => $role->permissions->map(static fn (Permission $p): array => [
                    'id' => $p->id,
                    'code' => $p->code,
                    'module' => $p->module,
                    'task_marker' => $p->task_marker,
                ])->values()->all(),
            ],
        ], Response::HTTP_CREATED);
    }

    public function update(Request $request, string $roleId): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);

        $role = Role::where('tenant_id', $tenant->id)->findOrFail($roleId);

        if ($role->is_built_in) {
            return response()->json([
                'status' => 'error',
                'code' => 'BUILT_IN_ROLE_IMMUTABLE',
                'message' => 'Built-in roles are immutable to preserve SoD integrity. Use Duplicate to Custom Role instead.',
            ], Response::HTTP_FORBIDDEN);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'min:2', 'max:100'],
            'permission_codes' => ['sometimes', 'array', 'min:1'],
            'permission_codes.*' => ['string', 'max:100'],
        ]);

        if (isset($validated['name'])) {
            $role->name = trim($validated['name']);
            $role->save();
        }

        if (isset($validated['permission_codes'])) {
            $permissionCodes = array_values(array_unique($validated['permission_codes']));
            $forbiddenPerms = $this->findForbiddenTenantPermissions($permissionCodes);
            if ($forbiddenPerms !== []) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'TENANT_LEVEL_PERMISSION_FORBIDDEN',
                    'message' => 'Tenant-level permissions cannot be assigned to custom branch roles.',
                    'forbidden_permissions' => $forbiddenPerms,
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            $permissions = Permission::whereIn('code', $permissionCodes)->get();
            if ($permissions->count() !== count($permissionCodes)) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'UNKNOWN_PERMISSION_CODE',
                    'message' => 'One or more permission codes are invalid.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            DB::table('role_permission')->where('role_id', $role->id)->delete();
            DB::table('role_permission')->insert(
                $permissions->map(static fn (Permission $p): array => [
                    'role_id' => $role->id,
                    'permission_id' => $p->id,
                ])->all(),
            );

            // Bump context_version for all members assigned this role so sessions refresh permissions
            $affectedUserIds = DB::table('role_user')
                ->where('tenant_id', $tenant->id)
                ->where('role_id', $role->id)
                ->pluck('user_id')
                ->all();

            if ($affectedUserIds !== []) {
                DB::table('users')
                    ->where('tenant_id', $tenant->id)
                    ->whereIn('id', $affectedUserIds)
                    ->increment('context_version');
            }
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: null,
            actorId: $user->id,
            eventType: 'CUSTOM_ROLE_UPDATED',
            targetType: 'role',
            targetId: $role->id,
            auditMetadata: [
                'code' => $role->code,
                'name' => $role->name,
            ],
            ipAddress: $request->ip(),
        );

        $role->load('permissions')->loadCount('users');

        return response()->json([
            'role' => [
                'id' => $role->id,
                'code' => $role->code,
                'name' => $role->name,
                'is_built_in' => false,
                'base_built_in_code' => $role->base_built_in_code,
                'member_count' => (int) ($role->users_count ?? 0),
                'permissions' => $role->permissions->map(static fn (Permission $p): array => [
                    'id' => $p->id,
                    'code' => $p->code,
                    'module' => $p->module,
                    'task_marker' => $p->task_marker,
                ])->values()->all(),
            ],
        ]);
    }

    public function destroy(Request $request, string $roleId): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);

        $role = Role::where('tenant_id', $tenant->id)->withCount('users')->findOrFail($roleId);

        if ($role->is_built_in) {
            return response()->json([
                'status' => 'error',
                'code' => 'BUILT_IN_ROLE_IMMUTABLE',
                'message' => 'Built-in roles cannot be deleted.',
            ], Response::HTTP_FORBIDDEN);
        }

        if ((int) ($role->users_count ?? 0) > 0) {
            return response()->json([
                'status' => 'error',
                'code' => 'ROLE_HAS_ASSIGNED_MEMBERS',
                'message' => 'Reassign or remove all members holding this custom role before deleting it.',
            ], Response::HTTP_CONFLICT);
        }

        $roleCode = $role->code;
        $role->delete();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: null,
            actorId: $user->id,
            eventType: 'CUSTOM_ROLE_DELETED',
            targetType: 'role',
            targetId: $roleId,
            auditMetadata: ['code' => $roleCode],
            ipAddress: $request->ip(),
        );

        return response()->json(['status' => 'deleted', 'role_id' => $roleId]);
    }

    /**
     * @param  list<string>  $permissionCodes
     * @return list<string>
     */
    private function findForbiddenTenantPermissions(array $permissionCodes): array
    {
        $forbidden = [];
        foreach ($permissionCodes as $code) {
            if (PermissionCatalog::isTenantExclusive($code)) {
                $forbidden[] = $code;
            }
        }

        return $forbidden;
    }
}

