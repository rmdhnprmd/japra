<?php

declare(strict_types=1);

namespace App\Http\Controllers\Platform;

use App\Actions\Platform\ManagePlatformSystemAction;
use App\Http\Controllers\Controller;
use App\Models\PlatformUser;
use App\Services\Security\PasswordPolicy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class PlatformSystemController extends Controller
{
    public function __construct(
        private readonly ManagePlatformSystemAction $systemAction,
        private readonly PasswordPolicy $passwordPolicy,
    ) {}

    public function health(): JsonResponse
    {
        return response()->json($this->systemAction->getServerHealth());
    }

    public function auditLogs(Request $request): JsonResponse
    {
        return response()->json([
            'audit_logs' => $this->systemAction->listAuditLogs(
                action: $request->query('action') !== null ? (string) $request->query('action') : null,
                tenantId: $request->query('tenant_id') !== null ? (string) $request->query('tenant_id') : null,
            ),
        ]);
    }

    public function listHolidays(): JsonResponse
    {
        return response()->json(['holidays' => $this->systemAction->listHolidays()]);
    }

    public function createHoliday(Request $request): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'holiday_date' => ['required', 'date'],
            'name' => ['required', 'string', 'max:150'],
        ]);

        return response()->json([
            'holiday' => $this->systemAction->createHoliday($actor, (string) $validated['holiday_date'], (string) $validated['name'], $request->ip()),
        ], Response::HTTP_CREATED);
    }

    public function deleteHoliday(Request $request, string $holidayId): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        if (! $this->systemAction->deleteHoliday($actor, $holidayId, $request->ip())) {
            return response()->json(['error' => 'HOLIDAY_NOT_FOUND', 'message' => 'System holiday not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['status' => 'DELETED']);
    }

    public function listAdmins(): JsonResponse
    {
        return response()->json(['platform_admins' => $this->systemAction->listPlatformAdmins()]);
    }

    public function createAdmin(Request $request): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'full_name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:255'],
            'password' => ['required', 'string', 'min:12', 'max:128'],
            'platform_role' => ['required', 'string', 'in:SUPER_ADMIN,OPS_BILLING,COMPLIANCE_OFFICER,PLATFORM_SUPPORT,CONTENT_EDITOR'],
            'allowed_ips' => ['sometimes', 'array'],
            'allowed_ips.*' => ['string', 'max:64'],
        ]);

        if ($passwordError = $this->passwordPolicy->validatePlatformPassword((string) $validated['password'])) {
            return response()->json([
                'status' => 'error',
                'code' => $passwordError['code'],
                'error' => $passwordError['code'],
                'message' => $passwordError['message'],
                'errors' => [
                    'password' => [$passwordError['message']],
                ],
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        return response()->json([
            'platform_admin' => $this->systemAction->createPlatformAdmin($actor, $validated, $request->ip()),
        ], Response::HTTP_CREATED);
    }

    public function updateAdmin(Request $request, string $adminId): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'platform_role' => ['sometimes', 'string', 'in:SUPER_ADMIN,OPS_BILLING,COMPLIANCE_OFFICER,PLATFORM_SUPPORT,CONTENT_EDITOR'],
            'status' => ['sometimes', 'string', 'in:ACTIVE,DEACTIVATED'],
            'allowed_ips' => ['sometimes', 'array'],
            'allowed_ips.*' => ['string', 'max:64'],
        ]);

        $updated = $this->systemAction->updatePlatformAdmin($actor, $adminId, $validated, $request->ip());
        if ($updated === null) {
            return response()->json(['error' => 'ADMIN_NOT_FOUND', 'message' => 'Platform admin not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['platform_admin' => $updated]);
    }
}
