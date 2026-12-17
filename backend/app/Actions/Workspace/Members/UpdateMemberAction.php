<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Members;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\RoleCombinationEvaluator;
use App\Services\Sod\SodRuleEngine;
use App\Services\Workspace\MemberGuardService;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

final class UpdateMemberAction
{
    public function __construct(
        private readonly MemberGuardService $guards,
        private readonly RoleCombinationEvaluator $roleEvaluator,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $validated
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, http_status: int, block?: StructuredBlockPayload, body: array<string, mixed>}
     */
    public function execute(Tenant $tenant, User $actor, User $member, array $validated, ?string $ipAddress = null): array
    {
        $roles = null;
        $evaluation = null;
        $newEmail = null;
        $emailChanged = false;
        $previousEmail = $member->email !== null ? strtolower(trim((string) $member->email)) : null;
        $phoneChanged = false;
        $previousPhone = $member->phone_number;
        $newPhone = null;

        if (array_key_exists('email', $validated)) {
            if ($member->status === 'DEACTIVATED') {
                return [
                    'ok' => false,
                    'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'body' => [
                        'status' => 'error',
                        'code' => 'MEMBER_DEACTIVATED',
                        'message' => 'Cannot change the email of a deactivated account.',
                    ],
                ];
            }

            if ($member->hasRole('TENANT_ADMIN') && ! $actor->hasRole('TENANT_ADMIN')) {
                return [
                    'ok' => false,
                    'http_status' => Response::HTTP_FORBIDDEN,
                    'body' => [
                        'status' => 'error',
                        'code' => 'TENANT_ADMIN_REQUIRED',
                        'message' => 'Only the primary Tenant Admin can update a Tenant Admin email address.',
                    ],
                ];
            }

            $newEmail = strtolower(trim((string) $validated['email']));
            if ($newEmail !== $previousEmail) {
                $emailExists = DB::connection('pgsql_auth_lookup')
                    ->table('users')
                    ->select(['id'])
                    ->whereRaw('LOWER(email) = ?', [$newEmail])
                    ->where('id', '!=', $member->id)
                    ->exists();

                if ($emailExists) {
                    return [
                        'ok' => false,
                        'http_status' => Response::HTTP_CONFLICT,
                        'block' => $this->sodEngine->emailGloballyTaken(),
                        'body' => $this->sodEngine->emailGloballyTaken()->toArray(),
                    ];
                }

                $emailChanged = true;
            }
        }

        if (array_key_exists('phone_number', $validated)) {
            if ($member->status === 'DEACTIVATED') {
                return [
                    'ok' => false,
                    'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'body' => [
                        'status' => 'error',
                        'code' => 'MEMBER_DEACTIVATED',
                        'message' => 'Cannot update contact details of a deactivated account.',
                    ],
                ];
            }

            if ($member->hasRole('TENANT_ADMIN') && ! $actor->hasRole('TENANT_ADMIN')) {
                return [
                    'ok' => false,
                    'http_status' => Response::HTTP_FORBIDDEN,
                    'body' => [
                        'status' => 'error',
                        'code' => 'TENANT_ADMIN_REQUIRED',
                        'message' => "Only the primary Tenant Admin can update a Tenant Admin's contact details.",
                    ],
                ];
            }

            $newPhone = is_string($validated['phone_number']) ? trim($validated['phone_number']) : null;
            if ($newPhone === '') {
                $newPhone = null;
            }
            if ($newPhone !== $previousPhone) {
                $phoneChanged = true;
            }
        }

        if (isset($validated['role_ids']) || isset($validated['role_codes'])) {
            $roles = $this->guards->resolveTenantRoles(
                $tenant->id,
                $validated['role_ids'] ?? [],
                $validated['role_codes'] ?? [],
            );

            if ($roles->isEmpty()) {
                return [
                    'ok' => false,
                    'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'body' => [
                        'status' => 'error',
                        'code' => 'AT_LEAST_ONE_ROLE_REQUIRED',
                        'message' => 'Select at least one valid role.',
                    ],
                ];
            }

            $evaluation = $this->roleEvaluator->evaluateRoles($roles, $tenant->sod_profile);
            if ($evaluation['has_blocking_conflict']) {
                return [
                    'ok' => false,
                    'http_status' => Response::HTTP_FORBIDDEN,
                    'body' => [
                        'status' => 'error',
                        'code' => 'SOD_ROLE_COMBINATION_BLOCKED',
                        'message' => $evaluation['conflicts'][0]['message'] ?? 'Role combination blocked under STRICT SoD profile.',
                        'sod_evaluation' => $evaluation,
                    ],
                ];
            }
        }

        // 1 Account = 1 Branch: demoting a branchless Co-Admin to branch operational roles
        // must assign exactly one active branch, otherwise the member ends up as a non-TA user
        // without any branch scope.
        $assignBranch = null;
        if ($roles !== null && $member->branch_id === null) {
            $resultIsAdmin = $roles->contains(static fn (Role $r): bool => in_array($r->code, ['TENANT_ADMIN', 'CO_ADMIN'], true));
            if (! $resultIsAdmin) {
                $assignBranch = empty($validated['branch_id'])
                    ? null
                    : Branch::where('tenant_id', $tenant->id)->where('status', 'ACTIVE')->find($validated['branch_id']);

                if (! $assignBranch instanceof Branch) {
                    return [
                        'ok' => false,
                        'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'body' => [
                            'status' => 'error',
                            'code' => 'BRANCH_ASSIGNMENT_REQUIRED',
                            'message' => 'Branch operational roles must be assigned to exactly one active branch (1 Account = 1 Branch).',
                        ],
                    ];
                }
            }
        }

        DB::transaction(function () use ($tenant, $actor, $member, $validated, $roles, $emailChanged, $newEmail, $previousEmail, $phoneChanged, $newPhone, $previousPhone, $ipAddress, $assignBranch): void {
            if ($roles !== null) {
                $this->guards->syncMemberRoles($tenant->id, $member->id, $roles);
                $member->context_version = (int) $member->context_version + 1;
            }
            if ($assignBranch instanceof Branch) {
                $member->branch_id = $assignBranch->id;
            }

            if (isset($validated['full_name'])) {
                $member->full_name = trim($validated['full_name']);
            }
            if ($emailChanged && $newEmail !== null) {
                $member->email = $newEmail;
                $member->email_verified_at = null;
                $member->context_version = (int) $member->context_version + 1;
            }
            if ($phoneChanged) {
                $member->phone_number = $newPhone;
            }
            if (array_key_exists('has_export_permission', $validated)) {
                $member->has_export_permission = (bool) $validated['has_export_permission'];
            }

            $member->save();
            $member->load('roles');

            if ($emailChanged && $member->id !== $actor->id) {
                $this->guards->revokeMemberSessions($member->id);
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $member->branch_id,
                actorId: $actor->id,
                eventType: $emailChanged ? 'MEMBER_EMAIL_UPDATED' : 'MEMBER_UPDATED',
                targetType: 'user',
                targetId: $member->id,
                auditMetadata: [
                    'roles' => $member->roleCodes(),
                    'has_export_permission' => $member->has_export_permission,
                    'context_version' => $member->context_version,
                    'previous_email' => $emailChanged ? $previousEmail : null,
                    'email' => $emailChanged ? $member->email : null,
                    'previous_phone_number' => $phoneChanged ? $previousPhone : null,
                    'phone_number' => $phoneChanged ? $member->phone_number : null,
                    'sessions_revoked' => $emailChanged && $member->id !== $actor->id,
                ],
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'body' => [
                'member' => [
                    'id' => $member->id,
                    'full_name' => $member->full_name,
                    'email' => $member->email,
                    'phone_number' => $member->phone_number,
                    'roles' => $member->roleCodes(),
                    'has_export_permission' => $member->has_export_permission,
                    'context_version' => $member->context_version,
                ],
                'sod_evaluation' => $evaluation,
            ],
        ];
    }
}
