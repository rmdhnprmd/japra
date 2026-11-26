<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Members;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Security\PasswordPolicy;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\RoleCombinationEvaluator;
use App\Services\Sod\SodRuleEngine;
use App\Services\Workspace\MemberGuardService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * 5-step Tenant Admin Member Registration with SoD evaluation, global 1-email check,
 * and optional Direct Staff ID credential slip generation (PRD 07 §6.10 & PRD 14).
 */
final class CreateMemberAction
{
    public function __construct(
        private readonly MemberGuardService $guards,
        private readonly RoleCombinationEvaluator $roleEvaluator,
        private readonly SodRuleEngine $sodEngine,
        private readonly PinSecurityService $pinSecurity,
        private readonly PasswordPolicy $passwordPolicy,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $validated
     * @return array{ok: true, http_status: int, body: array<string, mixed>}|array{ok: false, http_status: int, body?: array<string, mixed>, block?: StructuredBlockPayload}
     */
    public function execute(Tenant $tenant, User $actor, array $validated, ?string $ipAddress = null): array
    {
        $roles = $this->guards->resolveTenantRoles(
            $tenant->id,
            $validated['role_ids'] ?? [],
            $validated['role_codes'] ?? [],
        );

        if ($roles->isEmpty()) {
            return $this->error('AT_LEAST_ONE_ROLE_REQUIRED', 'Select at least one valid role for this member.');
        }

        $isCoAdmin = $roles->contains(static fn (Role $r): bool => in_array($r->code, ['TENANT_ADMIN', 'CO_ADMIN'], true));

        // Step 1: 1 Akun = 1 Cabang for branch roles
        $branch = null;
        if (! $isCoAdmin) {
            if (empty($validated['branch_id'])) {
                return $this->error(
                    'BRANCH_ASSIGNMENT_REQUIRED',
                    'Branch operational roles must be assigned to exactly one active branch (1 Account = 1 Branch).',
                );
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
                ipAddress: $ipAddress,
            );

            return [
                'ok' => false,
                'http_status' => Response::HTTP_FORBIDDEN,
                'body' => [
                    'status' => 'error',
                    'code' => 'SOD_ROLE_COMBINATION_BLOCKED',
                    'message' => $evaluation['conflicts'][0]['message'] ?? 'This role combination is prohibited under STRICT SoD profile.',
                    'sod_evaluation' => $evaluation,
                ],
            ];
        }

        // Step 4: Validate credentials (Email vs Direct Staff ID)
        $method = $validated['credential_method'];
        $password = (string) $validated['password'];

        if ($isCoAdmin && $method !== 'EMAIL') {
            return $this->error('EMAIL_REQUIRED_FOR_ROLE', 'Co-Tenant Admin accounts require a unique work email address.');
        }

        if ($passwordError = $this->passwordPolicy->validate($password, $isCoAdmin)) {
            return $this->error($passwordError['code'], $passwordError['message']);
        }

        $email = null;
        $staffId = null;
        $username = null;

        if ($method === 'EMAIL') {
            if (empty($validated['email'])) {
                return $this->error('EMAIL_REQUIRED', 'Work email is required for email-based invitations.');
            }

            $email = strtolower(trim((string) $validated['email']));

            // Enforce global 1 Email = 1 Tenant via narrow app_auth_lookup (PRD 14 §3 Step 1)
            $emailExists = DB::connection('pgsql_auth_lookup')
                ->table('users')
                ->select(['id'])
                ->whereRaw('LOWER(email) = ?', [$email])
                ->exists();

            if ($emailExists) {
                return [
                    'ok' => false,
                    'http_status' => Response::HTTP_CONFLICT,
                    'block' => $this->sodEngine->emailGloballyTaken(),
                ];
            }
        } else {
            if (! $this->guards->isDirectStaffIdEligible($roles)) {
                return $this->error(
                    'DIRECT_STAFF_ID_RESTRICTED',
                    'Direct Staff ID login is only permitted for POS Cashier and Warehouse Staff roles.',
                );
            }

            if (empty($validated['staff_id'])) {
                return $this->error('STAFF_ID_REQUIRED', 'Staff ID is required for Direct Staff ID registration.');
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
                return $this->error(
                    'STAFF_ID_ALREADY_TAKEN',
                    'Staff ID or username is already registered in this workspace.',
                    Response::HTTP_CONFLICT,
                );
            }
        }

        $posPin = $validated['pos_pin'] ?? null;
        if ($this->guards->requiresPosPin($roles) && $method === 'DIRECT_STAFF_ID' && empty($posPin)) {
            return $this->error(
                'POS_PIN_REQUIRED',
                'A 6-digit POS PIN is required when provisioning a POS Cashier via Direct Staff ID.',
            );
        }

        if ($posPin !== null && $this->pinSecurity->isWeakPin($posPin)) {
            return $this->error(
                'WEAK_PIN_REJECTED',
                'Weak 6-digit PINs (such as 123456 or repeated digits) are not allowed.',
            );
        }

        // Default export permission for Branch Manager & Accountant (PRD 14 §2.2)
        $hasDefaultExport = $roles->contains(static fn (Role $r): bool => in_array($r->base_built_in_code ?: $r->code, ['TENANT_ADMIN', 'CO_ADMIN', 'BRANCH_MANAGER', 'ACCOUNTANT'], true));
        $hasExportPermission = array_key_exists('has_export_permission', $validated)
            ? (bool) $validated['has_export_permission']
            : $hasDefaultExport;

        $member = DB::transaction(function () use (
            $tenant,
            $actor,
            $branch,
            $validated,
            $email,
            $staffId,
            $username,
            $password,
            $posPin,
            $hasExportPermission,
            $method,
            $roles,
            $evaluation,
            $ipAddress,
        ): User {
            $pinAttrs = $posPin !== null
                ? $this->pinSecurity->makePosPinAttributes((string) $posPin)
                : [];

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
                'pos_pin_hash' => $pinAttrs['pos_pin_hash'] ?? null,
                'pos_pin_pbkdf2_hash' => $pinAttrs['pos_pin_pbkdf2_hash'] ?? null,
                'pos_pin_pbkdf2_salt' => $pinAttrs['pos_pin_pbkdf2_salt'] ?? null,
                'pos_pin_pbkdf2_iterations' => $pinAttrs['pos_pin_pbkdf2_iterations'] ?? 600000,
                'pos_pin_rotated_at' => $pinAttrs['pos_pin_rotated_at'] ?? null,
                'has_export_permission' => $hasExportPermission,
                'force_change_credentials' => $method === 'DIRECT_STAFF_ID',
                'status' => 'ACTIVE',
            ]);

            $this->guards->syncMemberRoles($tenant->id, $member->id, $roles, replaceExisting: false);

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
                ipAddress: $ipAddress,
            );

            return $member;
        });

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

        return [
            'ok' => true,
            'http_status' => Response::HTTP_CREATED,
            'body' => $responseBody,
        ];
    }

    /**
     * @return array{ok: false, http_status: int, body: array<string, mixed>}
     */
    private function error(string $code, string $message, int $httpStatus = Response::HTTP_UNPROCESSABLE_ENTITY): array
    {
        return [
            'ok' => false,
            'http_status' => $httpStatus,
            'body' => [
                'status' => 'error',
                'code' => $code,
                'message' => $message,
            ],
        ];
    }
}

