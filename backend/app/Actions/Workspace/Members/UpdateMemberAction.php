<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Members;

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
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, http_status: int, block?: \App\Data\StructuredBlockPayload, body: array<string, mixed>}
     */
    public function execute(Tenant $tenant, User $actor, User $member, array $validated, ?string $ipAddress = null): array
    {
        $roles = null;
        $evaluation = null;
        $newEmail = null;
        $emailChanged = false;
        $previousEmail = $member->email !== null ? strtolower(trim((string) $member->email)) : null;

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

        DB::transaction(function () use ($tenant, $actor, $member, $validated, $roles, $emailChanged, $newEmail, $previousEmail, $ipAddress): void {
            if ($roles !== null) {
                $this->guards->syncMemberRoles($tenant->id, $member->id, $roles);
                $member->context_version = (int) $member->context_version + 1;
            }

            if (isset($validated['full_name'])) {
                $member->full_name = trim($validated['full_name']);
            }
            if ($emailChanged && $newEmail !== null) {
                $member->email = $newEmail;
                $member->email_verified_at = null;
                $member->context_version = (int) $member->context_version + 1;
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
                    'roles' => $member->roleCodes(),
                    'has_export_permission' => $member->has_export_permission,
                    'context_version' => $member->context_version,
                ],
                'sod_evaluation' => $evaluation,
            ],
        ];
    }
}

