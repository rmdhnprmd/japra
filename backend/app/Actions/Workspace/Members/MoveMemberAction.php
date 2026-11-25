<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Members;

use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\RoleCombinationEvaluator;
use App\Services\Workspace\MemberGuardService;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Move User Pre-Check Guard, Reassignment Preview, and Atomic Branch Transfer (PRD 07 §6.10).
 */
final class MoveMemberAction
{
    public function __construct(
        private readonly MemberGuardService $guards,
        private readonly RoleCombinationEvaluator $roleEvaluator,
        private readonly PinSecurityService $pinSecurity,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function preview(Tenant $tenant, User $member): array
    {
        $blockers = $this->guards->detectMoveBlockers($tenant->id, $member->id);

        $pendingSubmissionsCount = DB::table('approval_items')
            ->where('tenant_id', $tenant->id)
            ->where('maker_user_id', $member->id)
            ->whereIn('status', ['PENDING', 'ESCALATED'])
            ->count();

        $isSoleBranchManager = $member->branch_id !== null
            && $member->hasRole('BRANCH_MANAGER')
            && ! $this->approvalWorkflow->hasIndependentBranchManager($tenant->id, $member->branch_id, $member->id);

        return [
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
        ];
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, http_status: int, body: array<string, mixed>}
     */
    public function execute(Tenant $tenant, User $actor, User $member, array $validated, ?string $ipAddress = null): array
    {
        if ($member->isTenantAdmin()) {
            return [
                'ok' => false,
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'status' => 'error',
                    'code' => 'TENANT_ADMIN_CANNOT_BE_MOVED',
                    'message' => 'Tenant Admin and Co-Admin accounts operate across all branches and cannot be moved to a single branch.',
                ],
            ];
        }

        // 1. Pre-check Guard (POS Shift & Cover Shift)
        $blockers = $this->guards->detectMoveBlockers($tenant->id, $member->id);
        if ($blockers !== []) {
            $first = $blockers[0];

            return [
                'ok' => false,
                'http_status' => Response::HTTP_CONFLICT,
                'body' => [
                    'status' => 'error',
                    'code' => $first['code'],
                    'message' => $first['message'],
                    'blockers' => $blockers,
                ],
            ];
        }

        // 2. Verify Tenant Admin Online PIN
        $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, $validated['online_pin']);
        if (! $pinCheck['ok']) {
            return [
                'ok' => false,
                'http_status' => Response::HTTP_FORBIDDEN,
                'body' => [
                    'status' => 'error',
                    'code' => $pinCheck['code'],
                    'message' => $pinCheck['message'],
                    'remaining_attempts' => $pinCheck['remaining_attempts'] ?? null,
                ],
            ];
        }

        // 3. Validate destination branch & new roles
        $destinationBranch = Branch::where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->findOrFail($validated['destination_branch_id']);

        $newRoles = null;
        if (isset($validated['role_ids']) || isset($validated['role_codes'])) {
            $newRoles = $this->guards->resolveTenantRoles(
                $tenant->id,
                $validated['role_ids'] ?? [],
                $validated['role_codes'] ?? [],
            );

            $evaluation = $this->roleEvaluator->evaluateRoles($newRoles, $tenant->sod_profile);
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

        $originBranchId = $member->branch_id;

        DB::transaction(function () use ($tenant, $actor, $member, $destinationBranch, $newRoles, $originBranchId, $ipAddress): void {
            if ($newRoles !== null) {
                $this->guards->syncMemberRoles($tenant->id, $member->id, $newRoles);
            }

            $member->branch_id = $destinationBranch->id;
            $member->context_version = (int) $member->context_version + 1;
            $member->save();

            $this->guards->revokeMemberSessions($member->id);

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
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'body' => [
                'status' => 'moved',
                'member_id' => $member->id,
                'destination_branch_id' => $destinationBranch->id,
                'context_version' => $member->context_version,
            ],
        ];
    }
}

