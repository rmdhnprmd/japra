<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\DeputyAssignment;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\BuiltInRoles;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\RoleCombinationEvaluator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Exclusive Tenant Admin Member Registration (5-step flow), SoD Role Evaluation,
 * Move User Pre-Check Guard + Reassignment Preview, & Deactivation Guard (PRD 07 §6.10 & PRD 14).
 */
class MemberController extends Controller
{
    public function __construct(
        private readonly RoleCombinationEvaluator $roleEvaluator,
        private readonly SodRuleEngine $sodEngine,
        private readonly PinSecurityService $pinSecurity,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $tenant = Tenant::findOrFail($actor->tenant_id);

        $members = User::where('tenant_id', $tenant->id)
            ->with(['roles.permissions', 'branch.businessUnit'])
            ->orderBy('created_at')
            ->get();

        $openShiftsByUser = DB::table('pos_shifts')
            ->select(['cashier_user_id', DB::raw('COUNT(*) as cnt'), DB::raw('BOOL_OR(is_cover_shift) as has_cover')])
            ->where('tenant_id', $tenant->id)
            ->where('status', 'OPEN')
            ->groupBy('cashier_user_id')
            ->get()
            ->keyBy('cashier_user_id');

        $claimsByUser = DB::table('employee_shortage_claims')
            ->select(['employee_user_id', DB::raw('SUM(remaining_balance) as balance')])
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED'])
            ->where('remaining_balance', '>', 0)
            ->groupBy('employee_user_id')
            ->pluck('balance', 'employee_user_id')
            ->all();

        $activeDeputies = DeputyAssignment::where('tenant_id', $tenant->id)
            ->currentlyActive()
            ->get()
            ->keyBy('deputy_user_id');

        return response()->json([
            'sod_profile' => $tenant->sod_profile,
            'members' => $members->map(function (User $member) use ($tenant, $openShiftsByUser, $claimsByUser, $activeDeputies): array {
                $evaluation = $this->roleEvaluator->evaluateRoles($member->roles, $tenant->sod_profile);
                $shiftRow = $openShiftsByUser->get($member->id);
                $deputy = $activeDeputies->get($member->id);

                return [
                    'id' => $member->id,
                    'full_name' => $member->full_name,
                    'email' => $member->email,
                    'staff_id' => $member->staff_id,
                    'username' => $member->username,
                    'phone_number' => $member->phone_number,
                    'status' => $member->status,
                    'is_mfa_enabled' => $member->is_mfa_enabled,
                    'has_export_permission' => $member->has_export_permission,
                    'has_pos_pin' => ! empty($member->pos_pin_hash),
                    'force_change_credentials' => $member->force_change_credentials,
                    'context_version' => $member->context_version,
                    'branch' => $member->branch ? [
                        'id' => $member->branch->id,
                        'code' => $member->branch->code,
                        'name' => $member->branch->name,
                        'timezone' => $member->branch->timezone,
                        'business_unit_id' => $member->branch->business_unit_id,
                        'business_unit_name' => $member->branch->businessUnit?->name,
                    ] : null,
                    'roles' => $member->roles->map(static fn (Role $role): array => [
                        'id' => $role->id,
                        'code' => $role->code,
                        'name' => $role->name,
                        'is_built_in' => $role->is_built_in,
                        'base_built_in_code' => $role->base_built_in_code,
                    ])->values()->all(),
                    'sod_evaluation' => $evaluation,
                    'has_open_pos_shift' => $shiftRow !== null && (int) $shiftRow->cnt > 0,
                    'has_open_cover_shift' => $shiftRow !== null && (bool) $shiftRow->has_cover,
                    'open_shortage_claim_balance' => (string) ($claimsByUser[$member->id] ?? '0.0000'),
                    'active_deputy' => $deputy ? [
                        'id' => $deputy->id,
                        'starts_at' => $deputy->starts_at?->toIso8601String(),
                        'ends_at' => $deputy->ends_at?->toIso8601String(),
                        'grant_payroll_final' => $deputy->grant_payroll_final,
                        'grant_bank_settlement' => $deputy->grant_bank_settlement,
                    ] : null,
                ];
            })->values()->all(),
        ]);
    }

    public function evaluateRoles(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $tenant = Tenant::findOrFail($actor->tenant_id);

        $validated = $request->validate([
            'role_ids' => ['sometimes', 'array'],
            'role_ids.*' => ['uuid'],
            'role_codes' => ['sometimes', 'array'],
            'role_codes.*' => ['string', 'max:60'],
        ]);

        $roles = $this->resolveTenantRoles(
            $tenant->id,
            $validated['role_ids'] ?? [],
            $validated['role_codes'] ?? [],
        );

        $evaluation = $this->roleEvaluator->evaluateRoles($roles, $tenant->sod_profile);

        return response()->json([
            'sod_profile' => $tenant->sod_profile,
            'status' => $evaluation['status'],
            'has_blocking_conflict' => $evaluation['has_blocking_conflict'],
            'conflicts' => $evaluation['conflicts'],
            'direct_staff_id_eligible' => $this->isDirectStaffIdEligible($roles),
            'requires_pos_pin' => $this->requiresPosPin($roles),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $tenant = Tenant::findOrFail($actor->tenant_id);

        $validated = $request->validate([
            'full_name' => ['required', 'string', 'min:2', 'max:150'],
            'branch_id' => ['nullable', 'uuid'],
            'role_ids' => ['sometimes', 'array'],
            'role_ids.*' => ['uuid'],
            'role_codes' => ['sometimes', 'array'],
            'role_codes.*' => ['string', 'max:60'],
            'has_export_permission' => ['sometimes', 'boolean'],
            'credential_method' => ['required', 'string', 'in:EMAIL,DIRECT_STAFF_ID'],
            'email' => ['nullable', 'email', 'max:255'],
            'staff_id' => ['nullable', 'string', 'min:2', 'max:60', 'regex:/^[A-Za-z0-9._-]+$/'],
            'username' => ['nullable', 'string', 'min:2', 'max:80', 'regex:/^[A-Za-z0-9._-]+$/'],
            'phone_number' => ['nullable', 'string', 'max:40'],
            'password' => ['required', 'string', 'min:8', 'max:128'],
            'pos_pin' => ['nullable', 'string', 'regex:/^\d{6}$/'],
        ]);

        $roles = $this->resolveTenantRoles(
            $tenant->id,
            $validated['role_ids'] ?? [],
            $validated['role_codes'] ?? [],
        );

        if ($roles->isEmpty()) {
            return response()->json([
                'status' => 'error',
                'code' => 'AT_LEAST_ONE_ROLE_REQUIRED',
                'message' => 'Select at least one valid role for this member.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $isCoAdmin = $roles->contains(static fn (Role $r): bool => in_array($r->code, ['TENANT_ADMIN', 'CO_ADMIN'], true));

        // Step 1: 1 Akun = 1 Cabang for branch roles
        $branch = null;
        if (! $isCoAdmin) {
            if (empty($validated['branch_id'])) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'BRANCH_ASSIGNMENT_REQUIRED',
                    'message' => 'Branch operational roles must be assigned to exactly one active branch (1 Account = 1 Branch).',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            $branch = Branch::where('tenant_id', $tenant->id)
                ->where('status', 'ACTIVE')
                ->findOrFail($validated['branch_id']);
        }

        // Step 3: Evaluate SoD multi-role conflicts
        $evaluation = $this->roleEvaluator->evaluateRoles($roles, $tenant->sod_profile);
        if ($evaluation['has_blocking_conflict']) {
            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch?->id,
                actorId: $actor->id,
                eventType: 'SOD_ROLE_COMBINATION_BLOCKED',
                targetType: 'member_invite',
                auditMetadata: [
                    'roles' => $roles->pluck('code')->values()->all(),
                    'conflicts' => $evaluation['conflicts'],
                ],
                ipAddress: $request->ip(),
            );

            return response()->json([
                'status' => 'error',
                'code' => 'SOD_ROLE_COMBINATION_BLOCKED',
                'message' => $evaluation['conflicts'][0]['message'] ?? 'This role combination is prohibited under STRICT SoD profile.',
                'sod_evaluation' => $evaluation,
            ], Response::HTTP_FORBIDDEN);
        }

        // Step 4: Validate credentials (Email vs Direct Staff ID)
        $method = $validated['credential_method'];
        $password = (string) $validated['password'];

        if ($isCoAdmin) {
            if ($method !== 'EMAIL') {
                return response()->json([
                    'status' => 'error',
                    'code' => 'EMAIL_REQUIRED_FOR_ROLE',
                    'message' => 'Co-Tenant Admin accounts require a unique work email address.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
            if (! $this->isStrongAdminPassword($password)) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'WEAK_ADMIN_PASSWORD',
                    'message' => 'Admin/Co-Admin passwords must be at least 10 characters and include uppercase, lowercase, number, and symbol.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
        } elseif (! $this->isValidBranchPassword($password)) {
            return response()->json([
                'status' => 'error',
                'code' => 'WEAK_BRANCH_PASSWORD',
                'message' => 'Branch staff passwords must be at least 8 alphanumeric characters (letters and numbers).',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $email = null;
        $staffId = null;
        $username = null;

        if ($method === 'EMAIL') {
            if (empty($validated['email'])) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'EMAIL_REQUIRED',
                    'message' => 'Work email is required for email-based invitations.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            $email = strtolower(trim((string) $validated['email']));

            // Enforce global 1 Email = 1 Tenant via narrow app_auth_lookup (PRD 14 §3 Step 1)
            $emailExists = DB::connection('pgsql_auth_lookup')
                ->table('users')
                ->select(['id'])
                ->whereRaw('LOWER(email) = ?', [$email])
                ->exists();

            if ($emailExists) {
                return $this->sodEngine->blockResponse(
                    payload: $this->sodEngine->emailGloballyTaken(),
                    httpStatus: Response::HTTP_CONFLICT,
                    actor: $actor,
                    targetType: 'member_invite',
                    ipAddress: $request->ip(),
                );
            }
        } else {
            if (! $this->isDirectStaffIdEligible($roles)) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'DIRECT_STAFF_ID_RESTRICTED',
                    'message' => 'Direct Staff ID login is only permitted for POS Cashier and Warehouse Staff roles.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            if (empty($validated['staff_id'])) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'STAFF_ID_REQUIRED',
                    'message' => 'Staff ID is required for Direct Staff ID registration.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            $staffId = trim((string) $validated['staff_id']);
            $username = ! empty($validated['username']) ? strtolower(trim((string) $validated['username'])) : strtolower($staffId);

            $duplicateStaff = User::where('tenant_id', $tenant->id)
                ->where(static function ($q) use ($staffId, $username): void {
                    $q->whereRaw('LOWER(staff_id) = ?', [strtolower($staffId)])
                        ->orWhereRaw('LOWER(username) = ?', [strtolower($username)]);
                })
                ->exists();

            if ($duplicateStaff) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'STAFF_ID_ALREADY_TAKEN',
                    'message' => 'Staff ID or username is already registered in this workspace.',
                ], Response::HTTP_CONFLICT);
            }
        }

        $posPin = $validated['pos_pin'] ?? null;
        if ($this->requiresPosPin($roles) && $method === 'DIRECT_STAFF_ID' && empty($posPin)) {
            return response()->json([
                'status' => 'error',
                'code' => 'POS_PIN_REQUIRED',
                'message' => 'A 6-digit POS PIN is required when provisioning a POS Cashier via Direct Staff ID.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        if ($posPin !== null && $this->pinSecurity->isWeakPin($posPin)) {
            return response()->json([
                'status' => 'error',
                'code' => 'WEAK_PIN_REJECTED',
                'message' => 'Weak 6-digit PINs (such as 123456 or repeated digits) are not allowed.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // Default export permission for Branch Manager & Accountant (PRD 14 §2.2)
        $hasDefaultExport = $roles->contains(static fn (Role $r): bool => in_array($r->base_built_in_code ?: $r->code, ['TENANT_ADMIN', 'CO_ADMIN', 'BRANCH_MANAGER', 'ACCOUNTANT'], true));
        $hasExportPermission = array_key_exists('has_export_permission', $validated)
            ? (bool) $validated['has_export_permission']
            : $hasDefaultExport;

        $member = User::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch?->id,
            'full_name' => trim($validated['full_name']),
            'email' => $email,
            'staff_id' => $staffId,
            'username' => $username,
            'phone_number' => $validated['phone_number'] ?? null,
            'password_hash' => Hash::make($password),
            'pos_pin_hash' => $posPin !== null ? Hash::make($posPin) : null,
            'has_export_permission' => $hasExportPermission,
            'force_change_credentials' => $method === 'DIRECT_STAFF_ID',
            'status' => 'ACTIVE',
        ]);

        DB::table('role_user')->insert(
            $roles->map(static fn (Role $role): array => [
                'tenant_id' => $tenant->id,
                'user_id' => $member->id,
                'role_id' => $role->id,
            ])->all(),
        );

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branch?->id,
            actorId: $actor->id,
            eventType: 'MEMBER_CREATED',
            targetType: 'user',
            targetId: $member->id,
            auditMetadata: [
                'credential_method' => $method,
                'roles' => $roles->pluck('code')->values()->all(),
                'sod_status' => $evaluation['status'],
                'has_export_permission' => $hasExportPermission,
            ],
            ipAddress: $request->ip(),
        );

        $responseBody = [
            'member' => [
                'id' => $member->id,
                'full_name' => $member->full_name,
                'email' => $member->email,
                'staff_id' => $member->staff_id,
                'username' => $member->username,
                'branch_id' => $member->branch_id,
                'roles' => $roles->pluck('code')->values()->all(),
                'has_export_permission' => $member->has_export_permission,
                'status' => $member->status,
            ],
            'sod_evaluation' => $evaluation,
        ];

        if ($method === 'DIRECT_STAFF_ID') {
            $responseBody['credential_slip'] = [
                'tenant_slug' => $tenant->slug,
                'branch_name' => $branch?->name,
                'full_name' => $member->full_name,
                'staff_id' => $member->staff_id,
                'username' => $member->username,
                'initial_password' => $password,
                'initial_pos_pin' => $posPin,
                'generated_at' => now()->toIso8601String(),
            ];
        }

        return response()->json($responseBody, Response::HTTP_CREATED);
    }

    public function update(Request $request, string $memberId): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $tenant = Tenant::findOrFail($actor->tenant_id);

        $member = User::where('tenant_id', $tenant->id)->with('roles')->findOrFail($memberId);

        $validated = $request->validate([
            'full_name' => ['sometimes', 'string', 'min:2', 'max:150'],
            'has_export_permission' => ['sometimes', 'boolean'],
            'role_ids' => ['sometimes', 'array', 'min:1'],
            'role_ids.*' => ['uuid'],
            'role_codes' => ['sometimes', 'array', 'min:1'],
            'role_codes.*' => ['string', 'max:60'],
        ]);

        $evaluation = null;
        if (isset($validated['role_ids']) || isset($validated['role_codes'])) {
            $roles = $this->resolveTenantRoles(
                $tenant->id,
                $validated['role_ids'] ?? [],
                $validated['role_codes'] ?? [],
            );

            if ($roles->isEmpty()) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'AT_LEAST_ONE_ROLE_REQUIRED',
                    'message' => 'Select at least one valid role.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            $evaluation = $this->roleEvaluator->evaluateRoles($roles, $tenant->sod_profile);
            if ($evaluation['has_blocking_conflict']) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'SOD_ROLE_COMBINATION_BLOCKED',
                    'message' => $evaluation['conflicts'][0]['message'] ?? 'Role combination blocked under STRICT SoD profile.',
                    'sod_evaluation' => $evaluation,
                ], Response::HTTP_FORBIDDEN);
            }

            DB::table('role_user')
                ->where('tenant_id', $tenant->id)
                ->where('user_id', $member->id)
                ->delete();

            DB::table('role_user')->insert(
                $roles->map(static fn (Role $role): array => [
                    'tenant_id' => $tenant->id,
                    'user_id' => $member->id,
                    'role_id' => $role->id,
                ])->all(),
            );

            $member->context_version = (int) $member->context_version + 1;
        }

        if (isset($validated['full_name'])) {
            $member->full_name = trim($validated['full_name']);
        }
        if (array_key_exists('has_export_permission', $validated)) {
            $member->has_export_permission = (bool) $validated['has_export_permission'];
        }

        $member->save();
        $member->load('roles');

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $member->branch_id,
            actorId: $actor->id,
            eventType: 'MEMBER_UPDATED',
            targetType: 'user',
            targetId: $member->id,
            auditMetadata: [
                'roles' => $member->roleCodes(),
                'has_export_permission' => $member->has_export_permission,
                'context_version' => $member->context_version,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'member' => [
                'id' => $member->id,
                'full_name' => $member->full_name,
                'roles' => $member->roleCodes(),
                'has_export_permission' => $member->has_export_permission,
                'context_version' => $member->context_version,
            ],
            'sod_evaluation' => $evaluation,
        ]);
    }

    #[RequiresPrimaryRead]
    public function movePreview(Request $request, string $memberId): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $tenant = Tenant::findOrFail($actor->tenant_id);

        $member = User::where('tenant_id', $tenant->id)
            ->with(['roles', 'branch.businessUnit'])
            ->findOrFail($memberId);

        $blockers = $this->detectMoveBlockers($tenant->id, $member->id);

        $pendingSubmissionsCount = DB::table('approval_items')
            ->where('tenant_id', $tenant->id)
            ->where('maker_user_id', $member->id)
            ->whereIn('status', ['PENDING', 'ESCALATED'])
            ->count();

        $isSoleBranchManager = false;
        if ($member->branch_id !== null && $member->hasRole('BRANCH_MANAGER')) {
            $otherManagers = DB::table('role_user')
                ->join('roles', 'roles.id', '=', 'role_user.role_id')
                ->join('users', 'users.id', '=', 'role_user.user_id')
                ->where('role_user.tenant_id', $tenant->id)
                ->where('users.branch_id', $member->branch_id)
                ->where('users.status', 'ACTIVE')
                ->where('users.id', '!=', $member->id)
                ->where('roles.code', 'BRANCH_MANAGER')
                ->count();

            $isSoleBranchManager = $otherManagers === 0;
        }

        return response()->json([
            'member' => [
                'id' => $member->id,
                'full_name' => $member->full_name,
                'origin_branch_id' => $member->branch_id,
                'origin_branch_name' => $member->branch?->name,
                'roles' => $member->roleCodes(),
            ],
            'can_move' => $blockers === [],
            'blockers' => $blockers,
            'reassignment_preview' => [
                'pending_submissions_count' => $pendingSubmissionsCount,
                'reassigned_to' => $isSoleBranchManager ? 'TENANT_ADMIN' : 'ORIGIN_BRANCH_MANAGER',
                'is_sole_branch_manager' => $isSoleBranchManager,
                'session_will_be_revoked' => true,
            ],
        ]);
    }

    public function move(Request $request, string $memberId): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $tenant = Tenant::findOrFail($actor->tenant_id);

        $member = User::where('tenant_id', $tenant->id)
            ->with('roles')
            ->findOrFail($memberId);

        if ($member->isTenantAdmin()) {
            return response()->json([
                'status' => 'error',
                'code' => 'TENANT_ADMIN_CANNOT_BE_MOVED',
                'message' => 'Tenant Admin and Co-Admin accounts operate across all branches and cannot be moved to a single branch.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $validated = $request->validate([
            'destination_branch_id' => ['required', 'uuid'],
            'role_ids' => ['sometimes', 'array', 'min:1'],
            'role_ids.*' => ['uuid'],
            'role_codes' => ['sometimes', 'array', 'min:1'],
            'role_codes.*' => ['string', 'max:60'],
            'online_pin' => ['required', 'string', 'regex:/^\d{6,8}$/'],
        ]);

        // 1. Pre-check Guard (POS Shift & Cover Shift)
        $blockers = $this->detectMoveBlockers($tenant->id, $member->id);
        if ($blockers !== []) {
            $first = $blockers[0];

            return response()->json([
                'status' => 'error',
                'code' => $first['code'],
                'message' => $first['message'],
                'blockers' => $blockers,
            ], Response::HTTP_CONFLICT);
        }

        // 2. Verify Tenant Admin Online PIN
        $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, $validated['online_pin']);
        if (! $pinCheck['ok']) {
            return response()->json([
                'status' => 'error',
                'code' => $pinCheck['code'],
                'message' => $pinCheck['message'],
                'remaining_attempts' => $pinCheck['remaining_attempts'] ?? null,
            ], Response::HTTP_FORBIDDEN);
        }

        // 3. Validate destination branch & new roles
        $destinationBranch = Branch::where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->findOrFail($validated['destination_branch_id']);

        if (isset($validated['role_ids']) || isset($validated['role_codes'])) {
            $roles = $this->resolveTenantRoles(
                $tenant->id,
                $validated['role_ids'] ?? [],
                $validated['role_codes'] ?? [],
            );

            $evaluation = $this->roleEvaluator->evaluateRoles($roles, $tenant->sod_profile);
            if ($evaluation['has_blocking_conflict']) {
                return response()->json([
                    'status' => 'error',
                    'code' => 'SOD_ROLE_COMBINATION_BLOCKED',
                    'message' => $evaluation['conflicts'][0]['message'] ?? 'Role combination blocked under STRICT SoD profile.',
                    'sod_evaluation' => $evaluation,
                ], Response::HTTP_FORBIDDEN);
            }

            DB::table('role_user')
                ->where('tenant_id', $tenant->id)
                ->where('user_id', $member->id)
                ->delete();

            DB::table('role_user')->insert(
                $roles->map(static fn (Role $role): array => [
                    'tenant_id' => $tenant->id,
                    'user_id' => $member->id,
                    'role_id' => $role->id,
                ])->all(),
            );
        }

        $originBranchId = $member->branch_id;
        $member->branch_id = $destinationBranch->id;
        $member->context_version = (int) $member->context_version + 1;
        $member->save();

        // Revoke active sessions & Sanctum tokens (PRD 07 §6.10)
        DB::table('sessions')->where('user_id', $member->id)->delete();
        DB::table('personal_access_tokens')
            ->where('tokenable_id', $member->id)
            ->delete();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $destinationBranch->id,
            actorId: $actor->id,
            eventType: 'MEMBER_BRANCH_MOVED',
            targetType: 'user',
            targetId: $member->id,
            auditMetadata: [
                'origin_branch_id' => $originBranchId,
                'destination_branch_id' => $destinationBranch->id,
                'new_context_version' => $member->context_version,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'moved',
            'member_id' => $member->id,
            'destination_branch_id' => $destinationBranch->id,
            'context_version' => $member->context_version,
        ]);
    }

    public function deactivate(Request $request, string $memberId): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $tenant = Tenant::findOrFail($actor->tenant_id);

        if ($actor->id === $memberId) {
            return response()->json([
                'status' => 'error',
                'code' => 'CANNOT_DEACTIVATE_SELF',
                'message' => 'You cannot deactivate your own active Tenant Admin account.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $member = User::where('tenant_id', $tenant->id)->findOrFail($memberId);

        // Guard 1: Active POS Shift / Cover Shift
        $blockers = $this->detectMoveBlockers($tenant->id, $member->id);
        if ($blockers !== []) {
            $first = $blockers[0];

            return response()->json([
                'status' => 'error',
                'code' => $first['code'],
                'message' => $first['message'],
                'blockers' => $blockers,
            ], Response::HTTP_CONFLICT);
        }

        // Guard 2: Open Employee Shortage Claims (PRD 14 & PRD 00 rc27)
        $openClaimBalance = (float) DB::table('employee_shortage_claims')
            ->where('tenant_id', $tenant->id)
            ->where('employee_user_id', $member->id)
            ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED'])
            ->where('remaining_balance', '>', 0)
            ->sum('remaining_balance');

        if ($openClaimBalance > 0) {
            return response()->json([
                'status' => 'error',
                'code' => 'OPEN_SHORTAGE_CLAIM_EXISTS',
                'message' => 'Cannot deactivate account: employee still has an unsettled cash shortage claim balance. Settle or write off the claim first.',
                'remaining_balance' => number_format($openClaimBalance, 4, '.', ''),
            ], Response::HTTP_CONFLICT);
        }

        $member->status = 'DEACTIVATED';
        $member->context_version = (int) $member->context_version + 1;
        $member->save();

        // Revoke active sessions, tokens, and deputy delegations
        DB::table('sessions')->where('user_id', $member->id)->delete();
        DB::table('personal_access_tokens')->where('tokenable_id', $member->id)->delete();
        DeputyAssignment::where('tenant_id', $tenant->id)
            ->where('deputy_user_id', $member->id)
            ->whereIn('status', ['ACTIVE', 'SCHEDULED'])
            ->update(['status' => 'REVOKED']);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $member->branch_id,
            actorId: $actor->id,
            eventType: 'MEMBER_DEACTIVATED',
            targetType: 'user',
            targetId: $member->id,
            auditMetadata: ['context_version' => $member->context_version],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'deactivated',
            'member_id' => $member->id,
            'context_version' => $member->context_version,
        ]);
    }

    /**
     * @param  list<string>  $roleIds
     * @param  list<string>  $roleCodes
     * @return Collection<int, Role>
     */
    private function resolveTenantRoles(string $tenantId, array $roleIds, array $roleCodes): Collection
    {
        if ($roleIds === [] && $roleCodes === []) {
            return collect();
        }

        return Role::where('tenant_id', $tenantId)
            ->with('permissions')
            ->where(static function ($q) use ($roleIds, $roleCodes): void {
                if ($roleIds !== []) {
                    $q->orWhereIn('id', $roleIds);
                }
                if ($roleCodes !== []) {
                    $q->orWhereIn('code', array_map('strtoupper', $roleCodes));
                }
            })
            ->get();
    }

    /**
     * @return list<array{code: string, message: string}>
     */
    private function detectMoveBlockers(string $tenantId, string $memberId): array
    {
        $blockers = [];

        $openShifts = DB::table('pos_shifts')
            ->where('tenant_id', $tenantId)
            ->where('cashier_user_id', $memberId)
            ->where('status', 'OPEN')
            ->get(['id', 'is_cover_shift']);

        foreach ($openShifts as $shift) {
            if ((bool) $shift->is_cover_shift) {
                $blockers[] = [
                    'code' => 'ACTIVE_COVER_SHIFT_IN_PROGRESS',
                    'message' => 'Cannot move or deactivate user: Active Cover Shift is currently in progress. Close the shift first.',
                ];
            } else {
                $blockers[] = [
                    'code' => 'POS_REGISTER_STILL_OPEN',
                    'message' => 'Cannot move or deactivate user: POS Register is currently open. Run Force Close Shift first.',
                ];
            }
        }

        return $blockers;
    }

    /**
     * @param  Collection<int, Role>  $roles
     */
    private function isDirectStaffIdEligible(Collection $roles): bool
    {
        if ($roles->isEmpty()) {
            return false;
        }

        return $roles->every(static function (Role $role): bool {
            $base = strtoupper((string) ($role->base_built_in_code ?: $role->code));

            return in_array($base, BuiltInRoles::NON_EMAIL_ELIGIBLE_ROLES, true);
        });
    }

    /**
     * @param  Collection<int, Role>  $roles
     */
    private function requiresPosPin(Collection $roles): bool
    {
        return $roles->contains(static function (Role $role): bool {
            $base = strtoupper((string) ($role->base_built_in_code ?: $role->code));

            return in_array($base, ['CASHIER', 'BRANCH_MANAGER'], true);
        });
    }

    private function isValidBranchPassword(string $password): bool
    {
        return strlen($password) >= 8
            && preg_match('/[A-Za-z]/', $password) === 1
            && preg_match('/\d/', $password) === 1;
    }

    private function isStrongAdminPassword(string $password): bool
    {
        return strlen($password) >= 10
            && preg_match('/[A-Z]/', $password) === 1
            && preg_match('/[a-z]/', $password) === 1
            && preg_match('/\d/', $password) === 1
            && preg_match('/[^A-Za-z0-9]/', $password) === 1;
    }
}

