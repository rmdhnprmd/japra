<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Actions\Workspace\Members\CreateMemberAction;
use App\Actions\Workspace\Members\DeactivateMemberAction;
use App\Actions\Workspace\Members\MoveMemberAction;
use App\Actions\Workspace\Members\UpdateMemberAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\EvaluateMemberRolesRequest;
use App\Http\Requests\Workspace\MoveMemberRequest;
use App\Http\Requests\Workspace\StoreMemberRequest;
use App\Http\Requests\Workspace\UpdateMemberRequest;
use App\Http\Resources\Workspace\MemberResource;
use App\Models\DeputyAssignment;
use App\Models\User;
use App\Services\Sod\RoleCombinationEvaluator;
use App\Services\Sod\SodRuleEngine;
use App\Services\Workspace\MemberGuardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Exclusive Tenant Admin Member Registration (5-step flow), SoD Role Evaluation,
 * Move User Pre-Check Guard + Reassignment Preview, & Deactivation Guard (PRD 07 §6.10 & PRD 14).
 */
class MemberController extends Controller
{
    public function __construct(
        private readonly RoleCombinationEvaluator $roleEvaluator,
        private readonly SodRuleEngine $sodEngine,
        private readonly MemberGuardService $guards,
        private readonly CreateMemberAction $createMember,
        private readonly UpdateMemberAction $updateMember,
        private readonly MoveMemberAction $moveMember,
        private readonly DeactivateMemberAction $deactivateMember,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);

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
            'members' => $members->map(function (User $member) use ($request, $tenant, $openShiftsByUser, $claimsByUser, $activeDeputies): array {
                return (new MemberResource(
                    resource: $member,
                    sodEvaluation: $this->roleEvaluator->evaluateRoles($member->roles, $tenant->sod_profile),
                    openShiftRow: $openShiftsByUser->get($member->id),
                    openShortageClaimBalance: (string) ($claimsByUser[$member->id] ?? '0.0000'),
                    activeDeputy: $activeDeputies->get($member->id),
                ))->resolve($request);
            })->values()->all(),
        ]);
    }

    public function evaluateRoles(EvaluateMemberRolesRequest $request): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);
        $validated = $request->validated();

        $roles = $this->guards->resolveTenantRoles(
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
            'direct_staff_id_eligible' => $this->guards->isDirectStaffIdEligible($roles),
            'requires_pos_pin' => $this->guards->requiresPosPin($roles),
        ]);
    }

    public function store(StoreMemberRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $result = $this->createMember->execute($tenant, $actor, $request->validated(), $request->ip());

        if (! $result['ok'] && isset($result['block'])) {
            return $this->sodEngine->blockResponse(
                payload: $result['block'],
                httpStatus: $result['http_status'],
                actor: $actor,
                targetType: 'member_invite',
                ipAddress: $request->ip(),
            );
        }

        return response()->json($result['body'], $result['http_status']);
    }

    public function update(UpdateMemberRequest $request, string $memberId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $member = User::where('tenant_id', $tenant->id)->with('roles')->findOrFail($memberId);

        $result = $this->updateMember->execute($tenant, $actor, $member, $request->validated(), $request->ip());

        if (! $result['ok'] && isset($result['block'])) {
            return $this->sodEngine->blockResponse(
                payload: $result['block'],
                httpStatus: $result['http_status'],
                actor: $actor,
                targetType: 'user',
                targetId: $member->id,
                ipAddress: $request->ip(),
            );
        }

        return response()->json($result['body'], $result['ok'] ? 200 : $result['http_status']);
    }

    #[RequiresPrimaryRead]
    public function movePreview(Request $request, string $memberId): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);
        $member = User::where('tenant_id', $tenant->id)
            ->with(['roles', 'branch.businessUnit'])
            ->findOrFail($memberId);

        return response()->json($this->moveMember->preview($tenant, $member));
    }

    public function move(MoveMemberRequest $request, string $memberId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $member = User::where('tenant_id', $tenant->id)->with('roles')->findOrFail($memberId);

        $result = $this->moveMember->execute($tenant, $actor, $member, $request->validated(), $request->ip());

        return response()->json($result['body'], $result['ok'] ? 200 : $result['http_status']);
    }

    public function deactivate(Request $request, string $memberId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $result = $this->deactivateMember->execute($tenant, $actor, $memberId, $request->ip());

        return response()->json($result['body'], $result['ok'] ? 200 : $result['http_status']);
    }
}
