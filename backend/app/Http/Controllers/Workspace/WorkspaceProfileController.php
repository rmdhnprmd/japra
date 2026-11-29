<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\UpdateLegalNameRequest;
use App\Http\Requests\Workspace\UpdateWorkspaceProfileRequest;
use App\Models\Tenant;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use App\Services\Workspace\CompanyLogoService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Exclusive Tenant Admin management for workspace-level branding and PIN-protected legal name corrections.
 */
class WorkspaceProfileController extends Controller
{
    public function __construct(
        private readonly CompanyLogoService $logoService,
        private readonly PinSecurityService $pinSecurity,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function update(UpdateWorkspaceProfileRequest $request): JsonResponse
    {
        [$user, $tenant] = $this->resolveTenant($request);
        $validated = $request->validated();

        if (isset($validated['display_name'])) {
            $tenant->display_name = trim((string) $validated['display_name']);
        }

        $logoChanged = false;
        if (array_key_exists('logo_data_url', $validated)) {
            [$logoChanged, $errorResponse] = $this->applyLogoUpdate($tenant, $validated['logo_data_url']);
            if ($errorResponse !== null) {
                return $errorResponse;
            }
        }

        DB::transaction(function () use ($tenant, $user, $logoChanged, $request): void {
            $tenant->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: null,
                actorId: $user->id,
                eventType: 'TENANT_PROFILE_UPDATED',
                targetType: 'tenant',
                targetId: $tenant->id,
                auditMetadata: [
                    'display_name' => $tenant->display_name,
                    'logo_updated' => $logoChanged,
                    'has_logo' => $tenant->logo_data_url !== null,
                ],
                ipAddress: $request->ip(),
            );
        });

        return response()->json([
            'tenant' => $this->tenantPayload($tenant),
        ]);
    }

    public function updateLegalName(UpdateLegalNameRequest $request): JsonResponse
    {
        [$user, $tenant] = $this->resolveTenant($request);
        $validated = $request->validated();

        $pinCheck = $this->pinSecurity->verifyOnlinePin($user, (string) $validated['online_pin']);
        if (! $pinCheck['ok']) {
            return response()->json([
                'status' => 'error',
                'code' => $pinCheck['code'],
                'message' => $pinCheck['message'],
                'remaining_attempts' => $pinCheck['remaining_attempts'] ?? null,
            ], Response::HTTP_FORBIDDEN);
        }

        $oldLegalName = (string) $tenant->legal_name;
        $newLegalName = trim((string) $validated['legal_name']);
        $reason = isset($validated['reason']) && trim((string) $validated['reason']) !== ''
            ? trim((string) $validated['reason'])
            : null;

        if ($newLegalName !== $oldLegalName) {
            DB::transaction(function () use ($tenant, $user, $oldLegalName, $newLegalName, $reason, $request): void {
                $tenant->legal_name = $newLegalName;
                $tenant->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: null,
                    actorId: $user->id,
                    eventType: 'TENANT_LEGAL_NAME_UPDATED',
                    targetType: 'tenant',
                    targetId: $tenant->id,
                    auditMetadata: [
                        'old_legal_name' => $oldLegalName,
                        'new_legal_name' => $newLegalName,
                        'reason' => $reason,
                    ],
                    ipAddress: $request->ip(),
                );
            });
        }

        return response()->json([
            'tenant' => $this->tenantPayload($tenant),
        ]);
    }

    /**
     * Apply or clear the tenant logo image, returning a 422 JSON error when normalization fails.
     *
     * @return array{0: bool, 1: ?JsonResponse}
     */
    private function applyLogoUpdate(Tenant $tenant, mixed $rawLogo): array
    {
        $trimmedLogo = $rawLogo !== null ? trim((string) $rawLogo) : '';

        if ($trimmedLogo === '') {
            $changed = $tenant->logo_data_url !== null;
            $tenant->logo_data_url = null;
            $tenant->logo_updated_at = null;

            return [$changed, null];
        }

        if ($trimmedLogo === $tenant->logo_data_url) {
            return [false, null];
        }

        $normalized = $this->logoService->normalizeLogoDataUrl($trimmedLogo);
        if ($normalized === null) {
            return [false, response()->json([
                'status' => 'error',
                'code' => 'INVALID_LOGO_IMAGE',
                'message' => 'Logo must be a valid PNG, JPEG, or WEBP image (max 2 MB, at least 16x16px).',
            ], Response::HTTP_UNPROCESSABLE_ENTITY)];
        }

        $tenant->logo_data_url = $normalized;
        $tenant->logo_updated_at = now();

        return [true, null];
    }

    /**
     * @return array<string, mixed>
     */
    private function tenantPayload(Tenant $tenant): array
    {
        return [
            'id' => $tenant->id,
            'legal_name' => $tenant->legal_name,
            'display_name' => $tenant->display_name,
            'logo_data_url' => $tenant->logo_data_url,
            'logo_updated_at' => $tenant->logo_updated_at?->toIso8601String(),
        ];
    }
}
