<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Members;

use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\RoleCombinationEvaluator;
use App\Services\Workspace\MemberGuardService;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

final class UpdateMemberAction
{
    public function __construct(
        private readonly MemberGuardService $guards,
        private readonly RoleCombinationEvaluator $roleEvaluator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $validated
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, http_status: int, body: array<string, mixed>}
     */
    public function execute(Tenant $tenant, User $actor, User $member, array $validated, ?string $ipAddress = null): array
    {
        $roles = null;
        $evaluation = null;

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

        DB::transaction(function () use ($tenant, $actor, $member, $validated, $roles, $ipAddress): void {
            if ($roles !== null) {
                $this->guards->syncMemberRoles($tenant->id, $member->id, $roles);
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
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'body' => [
                'member' => [
                    'id' => $member->id,
                    'full_name' => $member->full_name,
                    'roles' => $member->roleCodes(),
                    'has_export_permission' => $member->has_export_permission,
                    'context_version' => $member->context_version,
                ],
                'sod_evaluation' => $evaluation,
            ],
        ];
    }
}

