<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\StoreDeputyRequest;
use App\Http\Resources\Workspace\DeputyAssignmentResource;
use App\Models\DeputyAssignment;
use App\Models\User;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Exclusive Tenant Admin Deputy Approver delegation (PRD 02 §5.2, PRD 14 §4, PRD 16 §2.3).
 */
class DeputyController extends Controller
{
    public function __construct(
        private readonly PinSecurityService $pinSecurity,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly NotificationDispatcher $notifications,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        $actor = $this->actor($request);

        $assignments = DeputyAssignment::where('tenant_id', $actor->tenant_id)
            ->with(['deputy.branch', 'deputy.roles', 'delegator:id,full_name'])
            ->orderByDesc('created_at')
            ->get();

        return response()->json([
            'deputies' => $assignments->map(
                static fn (DeputyAssignment $assignment): array => (new DeputyAssignmentResource($assignment))->resolve($request),
            )->values()->all(),
        ]);
    }

    public function store(StoreDeputyRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validated();

        $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, $validated['online_pin']);
        if (! $pinCheck['ok']) {
            return response()->json([
                'status' => 'error',
                'code' => $pinCheck['code'],
                'message' => $pinCheck['message'],
                'remaining_attempts' => $pinCheck['remaining_attempts'] ?? null,
            ], Response::HTTP_FORBIDDEN);
        }

        $deputyUser = User::where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->with('roles')
            ->findOrFail($validated['deputy_user_id']);

        if ($deputyUser->id === $actor->id || $deputyUser->isTenantAdmin()) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_DEPUTY_TARGET',
                'message' => 'Deputy Approver must be a trusted branch officer, not a Tenant Admin or Co-Admin.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        if ($deputyUser->isPureCashier()) {
            return response()->json([
                'status' => 'error',
                'code' => 'INVALID_DEPUTY_TARGET',
                'message' => 'A pure POS Cashier cannot be appointed as Deputy Approver.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $startsAt = Carbon::parse($validated['starts_at']);
        $endsAt = Carbon::parse($validated['ends_at']);
        $status = $startsAt->lte(now()) ? 'ACTIVE' : 'SCHEDULED';

        $assignment = DeputyAssignment::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'delegator_admin_id' => $actor->id,
            'deputy_user_id' => $deputyUser->id,
            'starts_at' => $startsAt,
            'ends_at' => $endsAt,
            'grant_payroll_final' => (bool) ($validated['grant_payroll_final'] ?? false),
            'grant_bank_settlement' => (bool) ($validated['grant_bank_settlement'] ?? false),
            'status' => $status,
        ]);

        $deputyUser->increment('context_version');

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $deputyUser->branch_id,
            actorId: $actor->id,
            eventType: 'DEPUTY_ASSIGNED',
            targetType: 'deputy_assignment',
            targetId: $assignment->id,
            auditMetadata: [
                'deputy_user_id' => $deputyUser->id,
                'starts_at' => $startsAt->toIso8601String(),
                'ends_at' => $endsAt->toIso8601String(),
                'grant_payroll_final' => $assignment->grant_payroll_final,
                'grant_bank_settlement' => $assignment->grant_bank_settlement,
            ],
            ipAddress: $request->ip(),
        );

        $this->notifications->notifyUsers($tenant->id, [$deputyUser->id], [
            'category' => 'SECURITY',
            'severity' => 'INFO',
            'title' => 'Penunjukan Deputy Approver',
            'body' => "{$actor->full_name} menunjuk Anda sebagai Deputy Approver sampai {$endsAt->format('d M Y')}.",
            'branch_id' => $deputyUser->branch_id,
            'action_url' => '/approvals',
            'target_type' => 'deputy_assignment',
            'target_id' => $assignment->id,
            'metadata' => [
                'scope' => NotificationDispatcher::SCOPE_PERSONAL,
                'starts_at' => $startsAt->toIso8601String(),
                'ends_at' => $endsAt->toIso8601String(),
                'grant_payroll_final' => $assignment->grant_payroll_final,
                'grant_bank_settlement' => $assignment->grant_bank_settlement,
            ],
        ]);

        return response()->json([
            'deputy_assignment' => [
                'id' => $assignment->id,
                'deputy_user_id' => $deputyUser->id,
                'starts_at' => $assignment->starts_at?->toIso8601String(),
                'ends_at' => $assignment->ends_at?->toIso8601String(),
                'grant_payroll_final' => $assignment->grant_payroll_final,
                'grant_bank_settlement' => $assignment->grant_bank_settlement,
                'status' => $assignment->status,
            ],
        ], Response::HTTP_CREATED);
    }

    public function destroy(Request $request, string $deputyId): JsonResponse
    {
        $actor = $this->actor($request);

        $assignment = DeputyAssignment::where('tenant_id', $actor->tenant_id)
            ->findOrFail($deputyId);

        $assignment->status = 'REVOKED';
        $assignment->save();

        User::where('tenant_id', $actor->tenant_id)
            ->where('id', $assignment->deputy_user_id)
            ->increment('context_version');

        $this->auditLogger->logTenantEvent(
            tenantId: $actor->tenant_id,
            branchId: null,
            actorId: $actor->id,
            eventType: 'DEPUTY_REVOKED',
            targetType: 'deputy_assignment',
            targetId: $assignment->id,
            auditMetadata: ['deputy_user_id' => $assignment->deputy_user_id],
            ipAddress: $request->ip(),
        );

        $this->notifications->notifyUsers($actor->tenant_id, [$assignment->deputy_user_id], [
            'category' => 'SECURITY',
            'severity' => 'WARNING',
            'title' => 'Delegasi Deputy Dicabut',
            'body' => "{$actor->full_name} mencabut penunjukan Deputy Approver Anda.",
            'action_url' => '/dashboard',
            'target_type' => 'deputy_assignment',
            'target_id' => $assignment->id,
            'metadata' => [
                'scope' => NotificationDispatcher::SCOPE_PERSONAL,
            ],
        ]);

        return response()->json([
            'status' => 'revoked',
            'deputy_assignment_id' => $assignment->id,
        ]);
    }
}

