<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\RegisterAuditorEmailRequest;
use App\Http\Requests\Workspace\ToggleSingleOwnerOverrideRequest;
use App\Http\Requests\Workspace\UpdateApprovalRuleRequest;
use App\Http\Requests\Workspace\UpdateSodProfileRequest;
use App\Http\Requests\Workspace\VerifyAuditorEmailRequest;
use App\Models\ApprovalRule;
use App\Services\Workspace\AuditorEmailService;
use App\Services\Workspace\SodGovernanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Sprint 2B Controls & SoD Governance API (PRD 06 §6.9 & PRD 16 §2.2, §5.2):
 * - Approval Rules (Manager Limit / Hard Cap / SLA) with tightening auto-escalation & loosening security gates
 * - SoD Profile management (CV STRICT -> LIGHT downgrade with 2FA + PIN + cooling + Auditor Email + reason)
 * - Single-owner override toggle (Light profile + verified Auditor Email + 2FA)
 * - Auditor Email registration, verification, and 72-hour protected rotation
 */
class ControlsController extends Controller
{
    public function __construct(
        private readonly SodGovernanceService $governance,
        private readonly AuditorEmailService $auditorEmail,
    ) {}

    public function overview(Request $request): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);

        return response()->json($this->governance->buildOverview($tenant, $request));
    }

    public function updateApprovalRule(UpdateApprovalRuleRequest $request, string $ruleId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        /** @var ApprovalRule $rule */
        $rule = ApprovalRule::query()
            ->where('tenant_id', $tenant->id)
            ->findOrFail($ruleId);

        return $this->respondResult(
            $this->governance->updateApprovalRule($tenant, $actor, $rule, $request->validated(), $request),
        );
    }

    public function updateSodProfile(UpdateSodProfileRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        return $this->respondResult(
            $this->governance->updateSodProfile($tenant, $actor, $request->validated(), $request->ip()),
        );
    }

    public function toggleSingleOwnerOverride(ToggleSingleOwnerOverrideRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        return $this->respondResult(
            $this->governance->toggleSingleOwnerOverride(
                $tenant,
                $actor,
                (bool) $request->validated()['enabled'],
                $request->ip(),
            ),
        );
    }

    public function registerOrRotateAuditorEmail(RegisterAuditorEmailRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        return $this->respondResult(
            $this->auditorEmail->registerOrRotate($tenant, $actor, $request->validated(), $request->ip()),
        );
    }

    public function verifyAuditorEmail(VerifyAuditorEmailRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        return $this->respondResult(
            $this->auditorEmail->verify($tenant, $actor, (string) $request->validated()['code'], $request->ip()),
        );
    }

    public function cancelAuditorRotation(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        return $this->respondResult(
            $this->auditorEmail->cancelRotation($tenant, $actor, $request->ip()),
        );
    }

    /**
     * @param  array{ok: bool, http_status?: int, body?: array<string, mixed>, response?: JsonResponse}  $result
     */
    private function respondResult(array $result): JsonResponse
    {
        if (isset($result['response'])) {
            return $result['response'];
        }

        return response()->json($result['body'] ?? [], $result['http_status'] ?? 200);
    }
}
