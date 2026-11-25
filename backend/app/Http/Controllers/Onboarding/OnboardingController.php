<?php

declare(strict_types=1);

namespace App\Http\Controllers\Onboarding;

use App\Actions\Onboarding\InviteOnboardingTeamAction;
use App\Actions\Onboarding\LaunchWorkspaceAction;
use App\Actions\Onboarding\PurgeSampleDataAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Onboarding\OnboardingStep1Request;
use App\Http\Requests\Onboarding\OnboardingStep2Request;
use App\Http\Requests\Onboarding\OnboardingStep3Request;
use App\Http\Requests\Onboarding\OnboardingStep4Request;
use App\Http\Requests\Onboarding\OnboardingStep5Request;
use App\Http\Requests\Onboarding\OnboardingStep6Request;
use App\Services\Onboarding\OnboardingStateBuilder;
use App\Services\Onboarding\OnboardingWizardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * 7-Step (Strict / Multi-Approver) and 6-Step (Light 1-Approver, auto-skipping Step 5)
 * Tenant Onboarding Wizard Controller (PRD 13).
 */
class OnboardingController extends Controller
{
    public function __construct(
        private readonly OnboardingStateBuilder $stateBuilder,
        private readonly OnboardingWizardService $wizard,
        private readonly InviteOnboardingTeamAction $inviteTeamAction,
        private readonly LaunchWorkspaceAction $launchAction,
        private readonly PurgeSampleDataAction $purgeSampleAction,
    ) {}

    #[RequiresPrimaryRead]
    public function state(Request $request): JsonResponse
    {
        [$user, $tenant] = $this->resolveTenant($request);

        return response()->json($this->stateBuilder->build($tenant, $user));
    }

    /**
     * Step 1: Legal Entity, SoD Profile (PT locked STRICT; UMKM supports 1-Approver Fast Setup),
     * Workspace Slug, Online PIN (>= 6 digits), & Optional Auditor Email / NPWP (PRD 13 Step 1).
     */
    public function step1(OnboardingStep1Request $request): JsonResponse
    {
        [$user, $tenant] = $this->resolveTenant($request);
        $result = $this->wizard->saveCompanyProfile($tenant, $user, $request->validated());

        return response()->json($result['body'], $result['http_status']);
    }

    /**
     * Step 2: Business Unit & Canonical Industry Type (RETAIL, SERVICES, MANUFACTURING, AGENCY).
     */
    public function step2(OnboardingStep2Request $request): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);
        $result = $this->wizard->saveBusinessUnit($tenant, $request->validated());

        return response()->json($result['body'], $result['http_status']);
    }

    /**
     * Step 3: First Branch, Timezone (WIB/WITA/WIT), & Optional Sample Data Toggle (PRD 13 Step 3).
     */
    public function step3(OnboardingStep3Request $request): JsonResponse
    {
        [$user, $tenant] = $this->resolveTenant($request);
        $result = $this->wizard->saveFirstBranch($tenant, $user, $request->validated());

        return response()->json($result['body'], $result['http_status']);
    }

    /**
     * Step 4: Confirm Active Modules & Branch Roles.
     * On Light 1-Approver mode, auto-populates default 10M/50M approval rules and auto-skips Step 5 -> Step 6 (PRD 13 §2).
     */
    public function step4(OnboardingStep4Request $request): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);
        $result = $this->wizard->saveModulesAndRoles($tenant, $request->validated());

        return response()->json($result['body'], $result['http_status']);
    }

    /**
     * Step 5: Manager Limits & Approval SLA (enforces Hard Cap = 5 x Manager Limit, PRD 13 Step 5).
     */
    public function step5(OnboardingStep5Request $request): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);
        $result = $this->wizard->saveApprovalRules($tenant, $request->validated());

        return response()->json($result['body'], $result['http_status']);
    }

    /**
     * Step 6: Quick Team Invite (Email or non-email Staff ID/PIN) with instant SoD warnings, or Skip & Invite Later.
     */
    public function step6(OnboardingStep6Request $request): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);
        $result = $this->inviteTeamAction->execute($tenant, $request->validated());

        return response()->json($result['body'], $result['http_status']);
    }

    /**
     * Step 7: Review Summary & Launch JapraERP Workspace (PRD 13 Step 7).
     */
    public function launch(Request $request): JsonResponse
    {
        [$user, $tenant] = $this->resolveTenant($request);
        $result = $this->launchAction->execute($tenant, $user, $request->ip());

        return response()->json($result['body'], $result['http_status']);
    }

    /**
     * DELETE /api/onboarding/sample-data — One-click purge of is_sample_data = true rows during Trial
     * via app_compliance_worker (PRD 13 Step 3, Tech 04 §6, Tech 11 §2.1).
     */
    public function purgeSampleData(Request $request): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);
        $result = $this->purgeSampleAction->execute($tenant);

        return response()->json($result['body'], $result['http_status']);
    }
}
