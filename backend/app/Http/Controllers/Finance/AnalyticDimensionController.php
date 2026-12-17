<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\CostCenter;
use App\Models\Department;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\SecurityAuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

final class AnalyticDimensionController extends Controller
{
    /** @var list<string> */
    private const VIEW_PERMISSIONS = [
        'finance.view',
        'finance.journal_create',
        'sales.create_order',
        'purchasing.create_po',
        'hr.payroll_draft',
    ];

    /** @var list<string> */
    private const MANAGE_PERMISSIONS = [
        'finance.journal_create',
        'finance.period_lock',
    ];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function listCostCenters(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'cost_center');
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'];
        $activeOnly = $request->boolean('active_only');
        $centerType = $request->query('center_type') ? strtoupper(trim((string) $request->query('center_type'))) : null;

        $rows = CostCenter::query()
            ->with(['branch:id,code,name', 'parent:id,code,name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static function ($q) use ($branch): void {
                $q->where(static function ($sub) use ($branch): void {
                    $sub->whereNull('branch_id')->orWhere('branch_id', $branch->id);
                });
            })
            ->when($activeOnly, static fn ($q) => $q->where('is_active', true))
            ->when($centerType !== null && in_array($centerType, ['COST_CENTER', 'PROFIT_CENTER'], true), static fn ($q) => $q->where('center_type', $centerType))
            ->orderBy('code')
            ->get();

        return response()->json([
            'data' => $rows->map(fn (CostCenter $c): array => $this->formatCostCenter($c))->values()->all(),
        ]);
    }

    public function storeCostCenter(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'parent_id' => ['nullable', 'uuid'],
            'code' => ['required', 'string', 'max:32'],
            'name' => ['required', 'string', 'max:120'],
            'center_type' => ['nullable', 'in:COST_CENTER,PROFIT_CENTER'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: isset($validated['branch_id']) ? (string) $validated['branch_id'] : null,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'cost_center');
        }

        $code = strtoupper(trim((string) $validated['code']));
        if (CostCenter::query()->where('tenant_id', $tenant->id)->where('code', $code)->exists()) {
            return response()->json([
                'error' => 'COST_CENTER_CODE_EXISTS',
                'message' => "Cost center code [{$code}] already exists.",
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $parentId = isset($validated['parent_id']) && $validated['parent_id'] !== '' ? (string) $validated['parent_id'] : null;
        if ($parentId !== null && ! CostCenter::query()->where('tenant_id', $tenant->id)->where('id', $parentId)->exists()) {
            return response()->json([
                'error' => 'PARENT_COST_CENTER_NOT_FOUND',
                'message' => 'Parent cost center not found.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'];
        $item = CostCenter::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch?->id,
            'parent_id' => $parentId,
            'code' => $code,
            'name' => trim((string) $validated['name']),
            'center_type' => (string) ($validated['center_type'] ?? 'COST_CENTER'),
            'description' => isset($validated['description']) && trim((string) $validated['description']) !== '' ? trim((string) $validated['description']) : null,
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'created_by' => $actor->id,
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branch?->id,
            actorId: $actor->id,
            eventType: 'COST_CENTER_CREATED',
            targetType: 'cost_center',
            targetId: $item->id,
            auditMetadata: ['code' => $item->code, 'center_type' => $item->center_type],
            ipAddress: $request->ip(),
        );

        return response()->json(['data' => $this->formatCostCenter($item->load(['branch:id,code,name', 'parent:id,code,name']))], Response::HTTP_CREATED);
    }

    public function updateCostCenter(Request $request, string $costCenterId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'parent_id' => ['nullable', 'uuid'],
            'code' => ['sometimes', 'string', 'max:32'],
            'name' => ['sometimes', 'string', 'max:120'],
            'center_type' => ['sometimes', 'in:COST_CENTER,PROFIT_CENTER'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $item = CostCenter::query()->where('tenant_id', $tenant->id)->find($costCenterId);
        if (! $item instanceof CostCenter) {
            return response()->json(['error' => 'COST_CENTER_NOT_FOUND', 'message' => 'Cost center not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: array_key_exists('branch_id', $validated) ? ($validated['branch_id'] ? (string) $validated['branch_id'] : null) : $item->branch_id,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'cost_center', $item->id);
        }

        if (isset($validated['code'])) {
            $code = strtoupper(trim((string) $validated['code']));
            if (CostCenter::query()->where('tenant_id', $tenant->id)->where('code', $code)->where('id', '!=', $item->id)->exists()) {
                return response()->json([
                    'error' => 'COST_CENTER_CODE_EXISTS',
                    'message' => "Cost center code [{$code}] already exists.",
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
            $item->code = $code;
        }
        if (array_key_exists('branch_id', $validated)) {
            $item->branch_id = $auth['branch']?->id;
        }
        if (array_key_exists('parent_id', $validated)) {
            $pid = $validated['parent_id'] !== '' && $validated['parent_id'] !== null ? (string) $validated['parent_id'] : null;
            if ($pid === $item->id) {
                return response()->json(['error' => 'INVALID_PARENT', 'message' => 'Cost center cannot be its own parent.'], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
            if ($pid !== null && ! CostCenter::query()->where('tenant_id', $tenant->id)->where('id', $pid)->exists()) {
                return response()->json(['error' => 'PARENT_COST_CENTER_NOT_FOUND', 'message' => 'Parent cost center not found.'], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
            $item->parent_id = $pid;
        }
        if (isset($validated['name'])) {
            $item->name = trim((string) $validated['name']);
        }
        if (isset($validated['center_type'])) {
            $item->center_type = (string) $validated['center_type'];
        }
        if (array_key_exists('description', $validated)) {
            $item->description = $validated['description'] !== null && trim((string) $validated['description']) !== '' ? trim((string) $validated['description']) : null;
        }
        if (array_key_exists('is_active', $validated)) {
            $item->is_active = (bool) $validated['is_active'];
        }

        $item->save();

        return response()->json(['data' => $this->formatCostCenter($item->load(['branch:id,code,name', 'parent:id,code,name']))]);
    }

    public function deleteCostCenter(Request $request, string $costCenterId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $item = CostCenter::query()->where('tenant_id', $tenant->id)->find($costCenterId);
        if (! $item instanceof CostCenter) {
            return response()->json(['error' => 'COST_CENTER_NOT_FOUND', 'message' => 'Cost center not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: $item->branch_id,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'cost_center', $item->id);
        }

        $inUse = DB::table('journal_entry_lines')
            ->where('tenant_id', $tenant->id)
            ->where('cost_center_id', $item->id)
            ->exists();

        if ($inUse) {
            return response()->json([
                'error' => 'DIMENSION_IN_USE',
                'message' => 'Cost center is referenced by posted journal lines. Archive it by setting is_active = false instead.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $item->delete();

        return response()->json(['message' => 'Cost center deleted.', 'deleted_id' => $costCenterId]);
    }

    public function listDepartments(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'department');
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'];
        $activeOnly = $request->boolean('active_only');

        $rows = Department::query()
            ->with(['branch:id,code,name', 'parent:id,code,name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static function ($q) use ($branch): void {
                $q->where(static function ($sub) use ($branch): void {
                    $sub->whereNull('branch_id')->orWhere('branch_id', $branch->id);
                });
            })
            ->when($activeOnly, static fn ($q) => $q->where('is_active', true))
            ->orderBy('code')
            ->get();

        return response()->json([
            'data' => $rows->map(fn (Department $d): array => $this->formatDepartment($d))->values()->all(),
        ]);
    }

    public function storeDepartment(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'parent_id' => ['nullable', 'uuid'],
            'code' => ['required', 'string', 'max:32'],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: isset($validated['branch_id']) ? (string) $validated['branch_id'] : null,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'department');
        }

        $code = strtoupper(trim((string) $validated['code']));
        if (Department::query()->where('tenant_id', $tenant->id)->where('code', $code)->exists()) {
            return response()->json([
                'error' => 'DEPARTMENT_CODE_EXISTS',
                'message' => "Department code [{$code}] already exists.",
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $parentId = isset($validated['parent_id']) && $validated['parent_id'] !== '' ? (string) $validated['parent_id'] : null;
        if ($parentId !== null && ! Department::query()->where('tenant_id', $tenant->id)->where('id', $parentId)->exists()) {
            return response()->json([
                'error' => 'PARENT_DEPARTMENT_NOT_FOUND',
                'message' => 'Parent department not found.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        /** @var ?Branch $branch */
        $branch = $auth['branch'];
        $item = Department::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch?->id,
            'parent_id' => $parentId,
            'code' => $code,
            'name' => trim((string) $validated['name']),
            'description' => isset($validated['description']) && trim((string) $validated['description']) !== '' ? trim((string) $validated['description']) : null,
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'created_by' => $actor->id,
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branch?->id,
            actorId: $actor->id,
            eventType: 'DEPARTMENT_CREATED',
            targetType: 'department',
            targetId: $item->id,
            auditMetadata: ['code' => $item->code],
            ipAddress: $request->ip(),
        );

        return response()->json(['data' => $this->formatDepartment($item->load(['branch:id,code,name', 'parent:id,code,name']))], Response::HTTP_CREATED);
    }

    public function updateDepartment(Request $request, string $departmentId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'parent_id' => ['nullable', 'uuid'],
            'code' => ['sometimes', 'string', 'max:32'],
            'name' => ['sometimes', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $item = Department::query()->where('tenant_id', $tenant->id)->find($departmentId);
        if (! $item instanceof Department) {
            return response()->json(['error' => 'DEPARTMENT_NOT_FOUND', 'message' => 'Department not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: array_key_exists('branch_id', $validated) ? ($validated['branch_id'] ? (string) $validated['branch_id'] : null) : $item->branch_id,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'department', $item->id);
        }

        if (isset($validated['code'])) {
            $code = strtoupper(trim((string) $validated['code']));
            if (Department::query()->where('tenant_id', $tenant->id)->where('code', $code)->where('id', '!=', $item->id)->exists()) {
                return response()->json([
                    'error' => 'DEPARTMENT_CODE_EXISTS',
                    'message' => "Department code [{$code}] already exists.",
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
            $item->code = $code;
        }
        if (array_key_exists('branch_id', $validated)) {
            $item->branch_id = $auth['branch']?->id;
        }
        if (array_key_exists('parent_id', $validated)) {
            $pid = $validated['parent_id'] !== '' && $validated['parent_id'] !== null ? (string) $validated['parent_id'] : null;
            if ($pid === $item->id) {
                return response()->json(['error' => 'INVALID_PARENT', 'message' => 'Department cannot be its own parent.'], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
            if ($pid !== null && ! Department::query()->where('tenant_id', $tenant->id)->where('id', $pid)->exists()) {
                return response()->json(['error' => 'PARENT_DEPARTMENT_NOT_FOUND', 'message' => 'Parent department not found.'], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
            $item->parent_id = $pid;
        }
        if (isset($validated['name'])) {
            $item->name = trim((string) $validated['name']);
        }
        if (array_key_exists('description', $validated)) {
            $item->description = $validated['description'] !== null && trim((string) $validated['description']) !== '' ? trim((string) $validated['description']) : null;
        }
        if (array_key_exists('is_active', $validated)) {
            $item->is_active = (bool) $validated['is_active'];
        }

        $item->save();

        return response()->json(['data' => $this->formatDepartment($item->load(['branch:id,code,name', 'parent:id,code,name']))]);
    }

    public function deleteDepartment(Request $request, string $departmentId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $item = Department::query()->where('tenant_id', $tenant->id)->find($departmentId);
        if (! $item instanceof Department) {
            return response()->json(['error' => 'DEPARTMENT_NOT_FOUND', 'message' => 'Department not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::MANAGE_PERMISSIONS,
            requestedBranchId: $item->branch_id,
            isMutation: true,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'department', $item->id);
        }

        $inUse = DB::table('journal_entry_lines')
            ->where('tenant_id', $tenant->id)
            ->where('department_id', $item->id)
            ->exists();

        if ($inUse) {
            return response()->json([
                'error' => 'DIMENSION_IN_USE',
                'message' => 'Department is referenced by posted journal lines. Archive it by setting is_active = false instead.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $item->delete();

        return response()->json(['message' => 'Department deleted.', 'deleted_id' => $departmentId]);
    }

    /**
     * @return array<string, mixed>
     */
    private function formatCostCenter(CostCenter $c): array
    {
        return [
            'id' => $c->id,
            'branch_id' => $c->branch_id,
            'branch_name' => $c->branch?->name,
            'parent_id' => $c->parent_id,
            'parent_name' => $c->parent?->name,
            'code' => $c->code,
            'name' => $c->name,
            'center_type' => $c->center_type,
            'description' => $c->description,
            'is_active' => (bool) $c->is_active,
            'created_at' => $c->created_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatDepartment(Department $d): array
    {
        return [
            'id' => $d->id,
            'branch_id' => $d->branch_id,
            'branch_name' => $d->branch?->name,
            'parent_id' => $d->parent_id,
            'parent_name' => $d->parent?->name,
            'code' => $d->code,
            'name' => $d->name,
            'description' => $d->description,
            'is_active' => (bool) $d->is_active,
            'created_at' => $d->created_at?->toIso8601String(),
        ];
    }
}
