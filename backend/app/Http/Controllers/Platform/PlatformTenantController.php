<?php

declare(strict_types=1);

namespace App\Http\Controllers\Platform;

use App\Actions\Platform\ManagePlatformRecoveryAction;
use App\Actions\Platform\ManagePlatformTenantsAction;
use App\Http\Controllers\Controller;
use App\Models\PlatformUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class PlatformTenantController extends Controller
{
    public function __construct(
        private readonly ManagePlatformTenantsAction $tenantsAction,
        private readonly ManagePlatformRecoveryAction $recoveryAction,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return response()->json([
            'tenants' => $this->tenantsAction->listTenants(
                status: $request->query('status') !== null ? (string) $request->query('status') : null,
                search: $request->query('search') !== null ? (string) $request->query('search') : null,
            ),
        ]);
    }

    public function update(Request $request, string $tenantId): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'status' => ['sometimes', 'string', 'in:TRIAL,ACTIVE,GRACE_PERIOD,SUSPENDED_READ_ONLY,HARD_SUSPENDED,ARCHIVED'],
            'subscription_tier' => ['sometimes', 'string', 'in:TRIAL,BASIC,BUSINESS,ENTERPRISE,CUSTOM'],
            'contract_quota_overrides' => ['sometimes', 'array'],
            'purge_scheduled_at' => ['sometimes', 'nullable', 'date'],
        ]);

        $updated = $this->tenantsAction->updateTenant($actor, $tenantId, $validated, $request->ip());
        if ($updated === null) {
            return response()->json(['error' => 'TENANT_NOT_FOUND', 'message' => 'Tenant not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['tenant' => $updated]);
    }

    public function listDemoLeads(Request $request): JsonResponse
    {
        return response()->json([
            'demo_leads' => $this->tenantsAction->listDemoLeads(
                status: $request->query('status') !== null ? (string) $request->query('status') : null,
            ),
        ]);
    }

    public function updateDemoLead(Request $request, string $leadId): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'status' => ['sometimes', 'string', 'in:NEW,CONTACTED,QUALIFIED,SCHEDULED_DEMO,CONVERTED,ARCHIVED'],
            'follow_up_notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'assigned_to' => ['sometimes', 'nullable', 'uuid'],
        ]);

        $updated = $this->tenantsAction->updateDemoLead($actor, $leadId, $validated, $request->ip());
        if ($updated === null) {
            return response()->json(['error' => 'DEMO_LEAD_NOT_FOUND', 'message' => 'Demo lead not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['demo_lead' => $updated]);
    }

    public function listRecoveryRequests(Request $request): JsonResponse
    {
        return response()->json([
            'recovery_requests' => $this->recoveryAction->listRequests(
                status: $request->query('status') !== null ? (string) $request->query('status') : null,
            ),
        ]);
    }

    public function createRecoveryRequest(Request $request): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'tenant_id' => ['required', 'uuid'],
            'request_type' => ['required', 'string', 'in:SINGLE_OWNER_2FA_RESET,COLD_STORAGE_ARCHIVE_DOWNLOAD'],
            'requester_name' => ['required', 'string', 'max:150'],
            'requester_email' => ['required', 'email', 'max:255'],
            'target_user_id' => ['nullable', 'uuid'],
            'verification_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $created = $this->recoveryAction->createRequest($actor, $validated, $request->ip());

        return response()->json(['recovery_request' => $created], Response::HTTP_CREATED);
    }

    public function decideRecoveryRequest(Request $request, string $requestId): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'decision' => ['required', 'string', 'in:APPROVE,REJECT'],
            'ktp_verified' => ['required', 'boolean'],
            'nib_verified' => ['required', 'boolean'],
            'siup_verified' => ['required', 'boolean'],
            'akta_verified' => ['required', 'boolean'],
            'verification_notes' => ['required', 'string', 'min:5', 'max:2000'],
        ]);

        $result = $this->recoveryAction->decideRequest($actor, $requestId, $validated, $request->ip());
        if (! $result['ok']) {
            return response()->json([
                'error' => $result['error'] ?? 'RECOVERY_DECISION_FAILED',
                'message' => $result['message'] ?? 'Unable to decide recovery request.',
            ], $result['status'] ?? Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        return response()->json(['recovery_request' => $result['recovery_request']]);
    }
}
