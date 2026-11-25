<?php

declare(strict_types=1);

namespace App\Http\Controllers\Onboarding;

use App\Actions\Onboarding\PurgeSampleDataAction;
use App\Attributes\RequiresPrimaryRead;
use App\Data\StructuredBlockPayload;
use App\Enums\SecurityErrorCode;
use App\Http\Controllers\Controller;
use App\Models\ApprovalRule;
use App\Models\Branch;
use App\Models\BusinessUnit;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\BuiltInRoles;
use App\Services\Onboarding\OnboardingCatalogService;
use App\Services\Onboarding\SampleDataSeederService;
use App\Services\SecurityAuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * 7-Step (Strict / Multi-Approver) and 6-Step (Light 1-Approver, auto-skipping Step 5)
 * Tenant Onboarding Wizard Controller (PRD 13).
 */
class OnboardingController extends Controller
{
    public function __construct(
        private readonly OnboardingCatalogService $catalog,
        private readonly SampleDataSeederService $sampleSeeder,
        private readonly PurgeSampleDataAction $purgeSampleAction,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    #[RequiresPrimaryRead]
    public function state(Request $request): JsonResponse
    {
        if ($forbidden = $this->ensureTenantAdmin($request)) {
            return $forbidden;
        }

        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);
        $unit = BusinessUnit::where('tenant_id', $tenant->id)->orderBy('created_at')->first();
        $branch = Branch::where('tenant_id', $tenant->id)->orderBy('created_at')->first();
        $approvalRules = ApprovalRule::where('tenant_id', $tenant->id)->orderBy('transaction_type')->get();
        $invitedUsers = User::where('tenant_id', $tenant->id)
            ->where('id', '!=', $user->id)
            ->with('roles')
            ->get()
            ->map(static fn (User $staff): array => [
                'id' => $staff->id,
                'full_name' => $staff->full_name,
                'email' => $staff->email,
                'staff_id' => $staff->staff_id,
                'username' => $staff->username,
                'roles' => $staff->roleCodes(),
                'status' => $staff->status,
            ])
            ->values();

        return response()->json([
            'onboarding_step' => $tenant->onboarding_step,
            'total_steps' => $tenant->totalOnboardingSteps(),
            'is_single_approver_mode' => $tenant->is_single_approver_mode,
            'completed' => $tenant->onboarding_completed_at !== null,
            'onboarding_completed_at' => $tenant->onboarding_completed_at?->toIso8601String(),
            'tenant' => [
                'id' => $tenant->id,
                'legal_name' => $tenant->legal_name,
                'display_name' => $tenant->display_name,
                'slug' => $tenant->slug,
                'entity_type' => $tenant->entity_type,
                'sod_profile' => $tenant->sod_profile,
                'status' => $tenant->status,
                'subscription_tier' => $tenant->subscription_tier,
                'selected_plan_intent' => $tenant->selected_plan_intent,
                'default_timezone' => $tenant->default_timezone,
                'auditor_email' => $tenant->auditor_email,
                'auditor_email_status' => $tenant->auditor_email_status,
                'has_online_pin' => ! empty($user->online_pin_hash),
                'has_sample_data' => $tenant->has_sample_data,
            ],
            'business_unit' => $unit ? [
                'id' => $unit->id,
                'name' => $unit->name,
                'unit_type' => $unit->unit_type,
                'catalog' => $this->catalog->catalogForUnitType($unit->unit_type),
            ] : null,
            'branch' => $branch ? [
                'id' => $branch->id,
                'code' => $branch->code,
                'name' => $branch->name,
                'address' => $branch->address,
                'phone_number' => $branch->phone_number,
                'timezone' => $branch->timezone,
                'active_modules' => $branch->active_modules ?? [],
                'active_roles' => $branch->active_roles ?? [],
            ] : null,
            'approval_rules' => $approvalRules->map(static fn (ApprovalRule $rule): array => [
                'transaction_type' => $rule->transaction_type,
                'manager_limit' => $rule->manager_limit,
                'hard_cap' => $rule->hard_cap,
                'branch_sla_business_days' => $rule->branch_sla_business_days,
                'ta_sla_business_days' => $rule->ta_sla_business_days,
            ])->values(),
            'invited_staff' => $invitedUsers,
            'presets' => OnboardingCatalogService::MANAGER_LIMIT_PRESETS,
        ]);
    }

    /**
     * Step 1: Legal Entity, SoD Profile (PT locked STRICT; UMKM supports 1-Approver Fast Setup),
     * Workspace Slug, Online PIN (>= 6 digits), & Optional Auditor Email / NPWP (PRD 13 Step 1).
     */
    public function step1(Request $request): JsonResponse
    {
        if ($forbidden = $this->ensureTenantAdmin($request)) {
            return $forbidden;
        }

        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);

        $validated = $request->validate([
            'entity_type' => ['required', 'string', 'in:UMKM,CV,PT'],
            'sod_profile' => ['nullable', 'string', 'in:STRICT,LIGHT'],
            'is_single_approver_mode' => ['sometimes', 'boolean'],
            'legal_name' => ['required', 'string', 'min:2', 'max:200'],
            'display_name' => ['required', 'string', 'min:2', 'max:200'],
            'slug' => ['required', 'string', 'min:3', 'max:80', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/'],
            'default_timezone' => ['required', 'string', 'in:Asia/Jakarta,Asia/Makassar,Asia/Jayapura'],
            'online_pin' => ['required', 'string', 'regex:/^\d{6,8}$/'],
            'auditor_email' => ['nullable', 'email', 'max:255'],
            'npwp' => ['nullable', 'string', 'max:30'],
        ]);

        // Auditor Email MUST differ from Tenant Admin email (PRD 13 Step 1)
        if (! empty($validated['auditor_email']) && strtolower(trim($validated['auditor_email'])) === strtolower((string) $user->email)) {
            return response()->json([
                'status' => 'error',
                'code' => 'AUDITOR_EMAIL_MUST_DIFFER',
                'message' => 'Secondary Oversight / Auditor Email must be different from the Tenant Admin work email.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // Check workspace slug uniqueness across global directory via app_auth_lookup
        $normalizedSlug = strtolower(trim($validated['slug']));
        $slugTaken = DB::connection('pgsql_auth_lookup')
            ->table('tenants')
            ->select(['id'])
            ->whereRaw('LOWER(slug) = ?', [$normalizedSlug])
            ->where('id', '!=', $tenant->id)
            ->first() !== null;

        if ($slugTaken) {
            return response()->json([
                'status' => 'error',
                'code' => 'WORKSPACE_SLUG_TAKEN',
                'message' => 'This workspace code / slug is already in use. Please choose another.',
            ], Response::HTTP_CONFLICT);
        }

        // Enforce Entity -> SoD Profile governance (PRD 13 Step 1)
        $entityType = $validated['entity_type'];
        $sodProfile = match ($entityType) {
            'PT' => 'STRICT', // Permanently locked to STRICT
            'CV' => $validated['sod_profile'] ?? 'STRICT',
            default => $validated['sod_profile'] ?? 'LIGHT',
        };

        $isSingleApproverMode = $entityType === 'UMKM'
            && $sodProfile === 'LIGHT'
            && (bool) ($validated['is_single_approver_mode'] ?? false);

        $taxVaultId = $tenant->tax_id_vault_ref;
        if (! empty($validated['npwp'])) {
            $taxVaultId = Uuid::v7()->toRfc4122();
            $encrypted = Crypt::encryptString(trim($validated['npwp']));
            DB::table('tax_compliance_vault')->insert([
                'id' => $taxVaultId,
                'tenant_id' => $tenant->id,
                'entity_type' => 'TENANT',
                'entity_id' => $tenant->id,
                'pseudonym_id' => hash('sha256', $tenant->id.':'.trim($validated['npwp'])),
                'encrypted_tax_payload' => $encrypted,
                'kms_key_id' => 'local-app-key-v1',
                'retention_until' => now()->addYears(10)->toDateString(),
            ]);
        }

        $auditorEmail = ! empty($validated['auditor_email']) ? strtolower(trim($validated['auditor_email'])) : null;

        $tenant->update([
            'entity_type' => $entityType,
            'sod_profile' => $sodProfile,
            'is_single_approver_mode' => $isSingleApproverMode,
            'legal_name' => trim($validated['legal_name']),
            'display_name' => trim($validated['display_name']),
            'slug' => $normalizedSlug,
            'default_timezone' => $validated['default_timezone'],
            'tax_id_vault_ref' => $taxVaultId,
            'auditor_email' => $auditorEmail,
            'auditor_email_status' => $auditorEmail !== null ? 'PENDING_VERIFICATION' : 'UNREGISTERED',
            'onboarding_step' => max((int) $tenant->onboarding_step, 2),
        ]);

        DB::table('users')
            ->where('id', $user->id)
            ->update([
                'online_pin_hash' => Hash::make($validated['online_pin']),
                'updated_at' => now(),
            ]);

        return response()->json([
            'status' => 'step_saved',
            'next_step' => 2,
            'total_steps' => $tenant->totalOnboardingSteps(),
            'entity_type' => $tenant->entity_type,
            'sod_profile' => $tenant->sod_profile,
            'is_single_approver_mode' => $tenant->is_single_approver_mode,
        ]);
    }

    /**
     * Step 2: Business Unit & Canonical Industry Type (RETAIL, SERVICES, MANUFACTURING, AGENCY).
     */
    public function step2(Request $request): JsonResponse
    {
        if ($forbidden = $this->ensureTenantAdmin($request)) {
            return $forbidden;
        }

        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);

        $validated = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:150'],
            'unit_type' => ['required', 'string', 'in:RETAIL,SERVICES,MANUFACTURING,AGENCY'],
        ]);

        $unit = BusinessUnit::where('tenant_id', $tenant->id)->orderBy('created_at')->first();
        if ($unit === null) {
            $unit = BusinessUnit::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'name' => trim($validated['name']),
                'unit_type' => $validated['unit_type'],
                'status' => 'ACTIVE',
            ]);
        } else {
            $unit->update([
                'name' => trim($validated['name']),
                'unit_type' => $validated['unit_type'],
            ]);
        }

        $tenant->update([
            'onboarding_step' => max((int) $tenant->onboarding_step, 3),
        ]);

        return response()->json([
            'status' => 'step_saved',
            'next_step' => 3,
            'total_steps' => $tenant->totalOnboardingSteps(),
            'business_unit' => [
                'id' => $unit->id,
                'name' => $unit->name,
                'unit_type' => $unit->unit_type,
            ],
            'recommended_catalog' => $this->catalog->catalogForUnitType($unit->unit_type),
        ]);
    }

    /**
     * Step 3: First Branch, Timezone (WIB/WITA/WIT), & Optional Sample Data Toggle (PRD 13 Step 3).
     */
    public function step3(Request $request): JsonResponse
    {
        if ($forbidden = $this->ensureTenantAdmin($request)) {
            return $forbidden;
        }

        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);
        $unit = BusinessUnit::where('tenant_id', $tenant->id)->orderBy('created_at')->first();

        if ($unit === null) {
            return response()->json([
                'status' => 'error',
                'code' => 'BUSINESS_UNIT_REQUIRED',
                'message' => 'Please complete Step 2 (Business Unit) before creating the first branch.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:150'],
            'code' => ['required', 'string', 'min:2', 'max:32'],
            'address' => ['nullable', 'string', 'max:500'],
            'phone_number' => ['nullable', 'string', 'max:40'],
            'timezone' => ['required', 'string', 'in:Asia/Jakarta,Asia/Makassar,Asia/Jayapura'],
            'load_sample_data' => ['sometimes', 'boolean'],
        ]);

        $catalogDefaults = $this->catalog->catalogForUnitType($unit->unit_type);
        $branch = Branch::where('tenant_id', $tenant->id)->orderBy('created_at')->first();

        if ($branch === null) {
            $branch = Branch::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'business_unit_id' => $unit->id,
                'code' => strtoupper(trim($validated['code'])),
                'name' => trim($validated['name']),
                'address' => $validated['address'] ?? null,
                'phone_number' => $validated['phone_number'] ?? null,
                'timezone' => $validated['timezone'],
                'active_modules' => array_values(array_merge($catalogDefaults['core_modules'], $catalogDefaults['default_addons'])),
                'active_roles' => $catalogDefaults['default_roles'],
                'status' => 'ACTIVE',
            ]);
        } else {
            $branch->update([
                'code' => strtoupper(trim($validated['code'])),
                'name' => trim($validated['name']),
                'address' => $validated['address'] ?? null,
                'phone_number' => $validated['phone_number'] ?? null,
                'timezone' => $validated['timezone'],
            ]);
        }

        $seededSummary = null;
        if ((bool) ($validated['load_sample_data'] ?? false) && $tenant->status === 'TRIAL') {
            $seededSummary = $this->sampleSeeder->seed($tenant, $unit, $branch, $user);
        }

        $tenant->update([
            'onboarding_step' => max((int) $tenant->onboarding_step, 4),
        ]);

        return response()->json([
            'status' => 'step_saved',
            'next_step' => 4,
            'total_steps' => $tenant->totalOnboardingSteps(),
            'branch' => [
                'id' => $branch->id,
                'code' => $branch->code,
                'name' => $branch->name,
                'timezone' => $branch->timezone,
            ],
            'sample_data_seeded' => $seededSummary,
            'has_sample_data' => $tenant->fresh()->has_sample_data,
        ]);
    }

    /**
     * Step 4: Confirm Active Modules & Branch Roles.
     * On Light 1-Approver mode, auto-populates default 10M/50M approval rules and auto-skips Step 5 -> Step 6 (PRD 13 §2).
     */
    public function step4(Request $request): JsonResponse
    {
        if ($forbidden = $this->ensureTenantAdmin($request)) {
            return $forbidden;
        }

        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);
        $unit = BusinessUnit::where('tenant_id', $tenant->id)->orderBy('created_at')->first();
        $branch = Branch::where('tenant_id', $tenant->id)->orderBy('created_at')->first();

        if ($unit === null || $branch === null) {
            return response()->json([
                'status' => 'error',
                'code' => 'BRANCH_REQUIRED',
                'message' => 'Please complete Steps 2 and 3 before confirming modules.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $validated = $request->validate([
            'enabled_addons' => ['sometimes', 'array'],
            'enabled_addons.*' => ['string', 'max:60'],
            'active_roles' => ['sometimes', 'array'],
            'active_roles.*' => ['string', 'max:60'],
        ]);

        $defaults = $this->catalog->catalogForUnitType($unit->unit_type);
        $addons = $validated['enabled_addons'] ?? $defaults['default_addons'];
        $activeModules = array_values(array_unique(array_merge($defaults['core_modules'], $addons)));
        $activeRoles = $validated['active_roles'] ?? $defaults['default_roles'];

        $branch->update([
            'active_modules' => $activeModules,
            'active_roles' => array_values(array_unique($activeRoles)),
        ]);

        $autoSkippedStep5 = false;
        $nextStep = 5;

        // PRD 13 §2 & Step 5: Light 1-Approver auto-skips Step 5 and prepopulates Rp 10M / Rp 50M
        if ($tenant->is_single_approver_mode) {
            $this->upsertApprovalRules($tenant->id, '10000000.0000', '50000000.0000', 1, 1);
            $autoSkippedStep5 = true;
            $nextStep = 6;
        }

        $tenant->update([
            'onboarding_step' => max((int) $tenant->onboarding_step, $nextStep),
        ]);

        return response()->json([
            'status' => 'step_saved',
            'next_step' => $nextStep,
            'auto_skipped_step_5' => $autoSkippedStep5,
            'total_steps' => $tenant->totalOnboardingSteps(),
            'active_modules' => $activeModules,
            'active_roles' => $branch->active_roles,
        ]);
    }

    /**
     * Step 5: Manager Limits & Approval SLA (enforces Hard Cap = 5 x Manager Limit, PRD 13 Step 5).
     */
    public function step5(Request $request): JsonResponse
    {
        if ($forbidden = $this->ensureTenantAdmin($request)) {
            return $forbidden;
        }

        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);

        $validated = $request->validate([
            'preset' => ['required', 'string', 'in:CONSERVATIVE,MODERATE,FLEXIBLE,CONFIGURE_LATER'],
            'branch_sla_business_days' => ['sometimes', 'integer', 'min:1', 'max:5'],
            'ta_sla_business_days' => ['sometimes', 'integer', 'min:1', 'max:5'],
            'overrides' => ['sometimes', 'array'],
            'overrides.*.transaction_type' => ['required_with:overrides', 'string', 'in:PURCHASE_ORDER,SUPPLIER_BILL,B2B_SALES,POS_VOID,STOCK_ADJUSTMENT'],
            'overrides.*.manager_limit' => ['required_with:overrides', 'numeric', 'min:500000', 'max:1000000000'],
        ]);

        $presetConfig = OnboardingCatalogService::MANAGER_LIMIT_PRESETS[$validated['preset']];
        $branchSla = (int) ($validated['branch_sla_business_days'] ?? 1);
        $taSla = (int) ($validated['ta_sla_business_days'] ?? 1);

        $overrideMap = [];
        foreach ($validated['overrides'] ?? [] as $ov) {
            $limitStr = number_format((float) $ov['manager_limit'], 4, '.', '');
            $overrideMap[$ov['transaction_type']] = [
                'manager_limit' => $limitStr,
                'hard_cap' => $this->catalog->computeHardCap($limitStr),
            ];
        }

        $savedRules = [];
        foreach (OnboardingCatalogService::APPROVAL_TRANSACTION_TYPES as $txType) {
            $limit = $overrideMap[$txType]['manager_limit'] ?? $presetConfig['manager_limit'];
            $hardCap = $overrideMap[$txType]['hard_cap'] ?? $presetConfig['hard_cap'];

            ApprovalRule::updateOrCreate(
                ['tenant_id' => $tenant->id, 'transaction_type' => $txType],
                [
                    'manager_limit' => $limit,
                    'hard_cap' => $hardCap,
                    'branch_sla_business_days' => $branchSla,
                    'ta_sla_business_days' => $taSla,
                ],
            );

            $savedRules[] = [
                'transaction_type' => $txType,
                'manager_limit' => $limit,
                'hard_cap' => $hardCap,
                'branch_sla_business_days' => $branchSla,
                'ta_sla_business_days' => $taSla,
            ];
        }

        $tenant->update([
            'onboarding_step' => max((int) $tenant->onboarding_step, 6),
        ]);

        return response()->json([
            'status' => 'step_saved',
            'next_step' => 6,
            'total_steps' => $tenant->totalOnboardingSteps(),
            'preset' => $validated['preset'],
            'approval_rules' => $savedRules,
        ]);
    }

    /**
     * Step 6: Quick Team Invite (Email or non-email Staff ID/PIN) with instant SoD warnings, or Skip & Invite Later.
     */
    public function step6(Request $request): JsonResponse
    {
        if ($forbidden = $this->ensureTenantAdmin($request)) {
            return $forbidden;
        }

        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);
        $branch = Branch::where('tenant_id', $tenant->id)->orderBy('created_at')->first();

        $validated = $request->validate([
            'skip' => ['sometimes', 'boolean'],
            'invites' => ['sometimes', 'array', 'max:20'],
            'invites.*.full_name' => ['required_with:invites', 'string', 'min:2', 'max:150'],
            'invites.*.auth_mode' => ['required_with:invites', 'string', 'in:email,staff_id'],
            'invites.*.email' => ['nullable', 'email', 'max:255'],
            'invites.*.staff_id' => ['nullable', 'string', 'max:60'],
            'invites.*.password' => ['nullable', 'string', 'min:8', 'max:128'],
            'invites.*.pos_pin' => ['nullable', 'string', 'regex:/^\d{6}$/'],
            'invites.*.roles' => ['required_with:invites', 'array', 'min:1'],
            'invites.*.roles.*' => ['string', 'in:CO_ADMIN,BRANCH_MANAGER,ACCOUNTANT,PURCHASING,WAREHOUSE_STAFF,HR_PAYROLL,SALES_STAFF,PROJECT_STAFF,CASHIER'],
        ]);

        if ((bool) ($validated['skip'] ?? false)) {
            $tenant->update([
                'onboarding_step' => max((int) $tenant->onboarding_step, 7),
            ]);

            return response()->json([
                'status' => 'step_saved',
                'skipped_invites' => true,
                'sandbox_role_preview_enabled' => $tenant->status === 'TRIAL',
                'next_step' => 7,
                'total_steps' => $tenant->totalOnboardingSteps(),
            ]);
        }

        $roleMap = BuiltInRoles::seedForTenant($tenant->id);
        $createdStaff = [];
        $sodWarnings = [];

        foreach ($validated['invites'] ?? [] as $invite) {
            $roles = array_values(array_unique($invite['roles']));
            $conflicts = $this->catalog->detectRoleConflicts($roles, $tenant->sod_profile);

            foreach ($conflicts as $conflict) {
                if ($conflict['severity'] === 'BLOCK') {
                    return response()->json([
                        'status' => 'error',
                        'code' => 'SOD_ROLE_COMBINATION_BLOCKED',
                        'message' => $conflict['message'],
                        'conflict' => $conflict,
                    ], Response::HTTP_UNPROCESSABLE_ENTITY);
                }
                $sodWarnings[] = [
                    'staff_name' => $invite['full_name'],
                    ...$conflict,
                ];
            }

            $authMode = $invite['auth_mode'];
            $email = null;
            $staffId = null;

            if ($authMode === 'email') {
                if (empty($invite['email'])) {
                    return response()->json([
                        'status' => 'error',
                        'code' => 'EMAIL_REQUIRED',
                        'message' => "Work email is required for {$invite['full_name']}.",
                    ], Response::HTTP_UNPROCESSABLE_ENTITY);
                }

                $email = strtolower(trim($invite['email']));
                $emailExists = DB::connection('pgsql_auth_lookup')
                    ->table('users')
                    ->select(['id'])
                    ->whereRaw('LOWER(email) = ?', [$email])
                    ->first() !== null;

                if ($emailExists) {
                    $payload = new StructuredBlockPayload(
                        ruleCode: SecurityErrorCode::EMAIL_ALREADY_REGISTERED_GLOBALLY,
                        responseCategory: 'BLOCK',
                        i18nKey: 'auth.error.email_already_registered_globally',
                        userMessage: "Email {$email} is already registered on another active workspace (1 Email = 1 Tenant).",
                        nextStepActor: 'TENANT_ADMIN',
                    );

                    return response()->json($payload->toArray(), Response::HTTP_CONFLICT);
                }
            } else {
                // Non-email Staff ID is strictly restricted to Cashier & Warehouse Staff (PRD 12 §2.3 & PRD 13 Step 6)
                $disallowedForNoEmail = array_diff($roles, BuiltInRoles::NON_EMAIL_ELIGIBLE_ROLES);
                if ($disallowedForNoEmail !== []) {
                    return response()->json([
                        'status' => 'error',
                        'code' => 'EMAIL_REQUIRED_FOR_APPROVER_ROLE',
                        'message' => 'Managerial and back-office approver roles must use a Work Email address for SLA notifications.',
                    ], Response::HTTP_UNPROCESSABLE_ENTITY);
                }

                $staffId = strtoupper(trim((string) ($invite['staff_id'] ?? 'STF-'.random_int(100, 999))));
            }

            $newUserId = Uuid::v7()->toRfc4122();
            $isAdminRole = in_array('CO_ADMIN', $roles, true);

            $staff = User::create([
                'id' => $newUserId,
                'tenant_id' => $tenant->id,
                'branch_id' => $isAdminRole ? null : $branch?->id,
                'full_name' => trim($invite['full_name']),
                'email' => $email,
                'staff_id' => $staffId,
                'username' => $staffId !== null ? strtolower($staffId) : null,
                'password_hash' => Hash::make((string) ($invite['password'] ?? Str::random(16))),
                'pos_pin_hash' => ! empty($invite['pos_pin']) ? Hash::make($invite['pos_pin']) : null,
                'force_change_credentials' => true,
                'status' => 'ACTIVE',
            ]);

            foreach ($roles as $roleCode) {
                if (isset($roleMap[$roleCode])) {
                    DB::table('role_user')->insert([
                        'tenant_id' => $tenant->id,
                        'user_id' => $newUserId,
                        'role_id' => $roleMap[$roleCode],
                    ]);
                }
            }

            // If Light 1-Approver tenant invites a Branch Manager, ensure default approval rules exist
            if ($tenant->is_single_approver_mode && in_array('BRANCH_MANAGER', $roles, true)) {
                $this->upsertApprovalRules($tenant->id, '10000000.0000', '50000000.0000', 1, 1);
            }

            $createdStaff[] = [
                'id' => $staff->id,
                'full_name' => $staff->full_name,
                'email' => $staff->email,
                'staff_id' => $staff->staff_id,
                'roles' => $roles,
            ];
        }

        $tenant->update([
            'onboarding_step' => max((int) $tenant->onboarding_step, 7),
        ]);

        return response()->json([
            'status' => 'step_saved',
            'next_step' => 7,
            'total_steps' => $tenant->totalOnboardingSteps(),
            'created_staff' => $createdStaff,
            'sod_warnings' => $sodWarnings,
        ]);
    }

    /**
     * Step 7: Review Summary & Launch JapraERP Workspace (PRD 13 Step 7).
     */
    public function launch(Request $request): JsonResponse
    {
        if ($forbidden = $this->ensureTenantAdmin($request)) {
            return $forbidden;
        }

        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);
        $branch = Branch::where('tenant_id', $tenant->id)->orderBy('created_at')->first();

        if ($branch === null) {
            return response()->json([
                'status' => 'error',
                'code' => 'ONBOARDING_INCOMPLETE',
                'message' => 'At least one business unit and branch must be configured before launching.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // Ensure default approval rules exist even if Step 5 was bypassed via direct launch
        if (! ApprovalRule::where('tenant_id', $tenant->id)->exists()) {
            $this->upsertApprovalRules($tenant->id, '10000000.0000', '50000000.0000', 1, 1);
        }

        $completedAt = now();
        $tenant->update([
            'onboarding_step' => 7,
            'onboarding_completed_at' => $completedAt,
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branch->id,
            actorId: $user->id,
            eventType: 'ONBOARDING_COMPLETED',
            targetType: 'tenant',
            targetId: $tenant->id,
            auditMetadata: [
                'entity_type' => $tenant->entity_type,
                'sod_profile' => $tenant->sod_profile,
                'is_single_approver_mode' => $tenant->is_single_approver_mode,
                'has_sample_data' => $tenant->has_sample_data,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'status' => 'workspace_launched',
            'onboarding_completed_at' => $completedAt->toIso8601String(),
            'destination_path' => '/dashboard',
        ]);
    }

    /**
     * DELETE /api/onboarding/sample-data — One-click purge of is_sample_data = true rows during Trial
     * via app_compliance_worker (PRD 13 Step 3, Tech 04 §6, Tech 11 §2.1).
     */
    public function purgeSampleData(Request $request): JsonResponse
    {
        if ($forbidden = $this->ensureTenantAdmin($request)) {
            return $forbidden;
        }

        /** @var User $user */
        $user = $request->user();
        $tenant = Tenant::findOrFail($user->tenant_id);

        $result = $this->purgeSampleAction->execute($tenant);

        return response()->json($result['body'], $result['http_status']);
    }

    private function ensureTenantAdmin(Request $request): ?JsonResponse
    {
        $user = $request->user();
        if (! $user instanceof User) {
            return response()->json(['error' => 'UNAUTHENTICATED'], Response::HTTP_UNAUTHORIZED);
        }

        $user->loadMissing('roles');
        if (! $user->isTenantAdmin()) {
            return response()->json([
                'status' => 'error',
                'code' => 'TENANT_ADMIN_REQUIRED',
                'message' => 'Only Tenant Admin may configure workspace onboarding.',
            ], Response::HTTP_FORBIDDEN);
        }

        return null;
    }

    private function upsertApprovalRules(
        string $tenantId,
        string $managerLimit,
        string $hardCap,
        int $branchSla,
        int $taSla,
    ): void {
        foreach (OnboardingCatalogService::APPROVAL_TRANSACTION_TYPES as $txType) {
            ApprovalRule::updateOrCreate(
                ['tenant_id' => $tenantId, 'transaction_type' => $txType],
                [
                    'manager_limit' => $managerLimit,
                    'hard_cap' => $hardCap,
                    'branch_sla_business_days' => $branchSla,
                    'ta_sla_business_days' => $taSla,
                ],
            );
        }
    }
}
