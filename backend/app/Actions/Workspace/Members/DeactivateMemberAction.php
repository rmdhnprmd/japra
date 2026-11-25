<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Members;

use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Workspace\MemberGuardService;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Member Deactivation with open shift & employee shortage claim guards (PRD 14 & PRD 00 rc27).
 */
final class DeactivateMemberAction
{
    public function __construct(
        private readonly MemberGuardService $guards,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, http_status: int, body: array<string, mixed>}
     */
    public function execute(Tenant $tenant, User $actor, string $memberId, ?string $ipAddress = null): array
    {
        if ($actor->id === $memberId) {
            return [
                'ok' => false,
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'status' => 'error',
                    'code' => 'CANNOT_DEACTIVATE_SELF',
                    'message' => 'You cannot deactivate your own active Tenant Admin account.',
                ],
            ];
        }

        $member = User::where('tenant_id', $tenant->id)->findOrFail($memberId);

        // Guard 1: Active POS Shift / Cover Shift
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

        // Guard 2: Open Employee Shortage Claims (PRD 14 & PRD 00 rc27)
        $openClaimBalance = $this->guards->openShortageClaimBalance($tenant->id, $member->id);
        if ($openClaimBalance > 0) {
            return [
                'ok' => false,
                'http_status' => Response::HTTP_CONFLICT,
                'body' => [
                    'status' => 'error',
                    'code' => 'OPEN_SHORTAGE_CLAIM_EXISTS',
                    'message' => 'Cannot deactivate account: employee still has an unsettled cash shortage claim balance. Settle or write off the claim first.',
                    'remaining_balance' => number_format($openClaimBalance, 4, '.', ''),
                ],
            ];
        }

        DB::transaction(function () use ($tenant, $actor, $member, $ipAddress): void {
            $member->status = 'DEACTIVATED';
            $member->context_version = (int) $member->context_version + 1;
            $member->save();

            // Revoke active sessions, tokens, and deputy delegations
            $this->guards->revokeMemberSessions($member->id);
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
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'body' => [
                'status' => 'deactivated',
                'member_id' => $member->id,
                'context_version' => $member->context_version,
            ],
        ];
    }
}

