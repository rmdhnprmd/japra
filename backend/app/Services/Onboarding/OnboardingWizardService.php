<?php

declare(strict_types=1);

namespace App\Services\Onboarding;

use App\Models\ApprovalRule;
use App\Models\Branch;
use App\Models\BusinessUnit;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles sequential configuration steps 1-5 of the Tenant Onboarding Wizard
 * plus shared default ApprovalRule provisioning (PRD 13).
 */
final class OnboardingWizardService
{
    public function __construct(
        private readonly OnboardingCatalogService $catalog,
        private readonly SampleDataSeederService $sampleSeeder,
    ) {}

    /**
     * Step 1: Legal Entity, SoD Profile (PT locked STRICT; UMKM supports 1-Approver Fast Setup),
     * Workspace Slug, Online PIN (>= 6 digits), & Optional Auditor Email / NPWP (PRD 13 Step 1).
     *
     * @param  array<string, mixed>  $validated
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function saveCompanyProfile(Tenant $tenant, User $user, array $validated): array
    {
        // Auditor Email MUST differ from Tenant Admin email (PRD 13 Step 1)
        if (! empty($validated['auditor_email']) && strtolower(trim($validated['auditor_email'])) === strtolower((string) $user->email)) {
            return $this->error(
                'AUDITOR_EMAIL_MUST_DIFFER',
                'Secondary Oversight / Auditor Email must be different from the Tenant Admin work email.',
            );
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
            return $this->error(
                'WORKSPACE_SLUG_TAKEN',
                'This workspace code / slug is already in use. Please choose another.',
                Response::HTTP_CONFLICT,
            );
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

        $auditorEmail = ! empty($validated['auditor_email']) ? strtolower(trim($validated['auditor_email'])) : null;

        DB::transaction(function () use (
            $tenant,
            $user,
            $validated,
            $entityType,
            $sodProfile,
            $isSingleApproverMode,
            $normalizedSlug,
            $auditorEmail,
        ): void {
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
        });

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'status' => 'step_saved',
                'next_step' => 2,
                'total_steps' => $tenant->totalOnboardingSteps(),
                'entity_type' => $tenant->entity_type,
                'sod_profile' => $tenant->sod_profile,
                'is_single_approver_mode' => $tenant->is_single_approver_mode,
            ],
        ];
    }

    /**
     * Step 2: Business Unit & Canonical Industry Type (RETAIL, SERVICES, MANUFACTURING, AGENCY).
     *
     * @param  array<string, mixed>  $validated
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function saveBusinessUnit(Tenant $tenant, array $validated): array
    {
        $unit = DB::transaction(function () use ($tenant, $validated): BusinessUnit {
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

            return $unit;
        });

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'status' => 'step_saved',
                'next_step' => 3,
                'total_steps' => $tenant->totalOnboardingSteps(),
                'business_unit' => [
                    'id' => $unit->id,
                    'name' => $unit->name,
                    'unit_type' => $unit->unit_type,
                ],
                'recommended_catalog' => $this->catalog->catalogForUnitType($unit->unit_type),
            ],
        ];
    }

    /**
     * Step 3: First Branch, Timezone (WIB/WITA/WIT), & Optional Sample Data Toggle (PRD 13 Step 3).
     *
     * @param  array<string, mixed>  $validated
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function saveFirstBranch(Tenant $tenant, User $user, array $validated): array
    {
        $unit = BusinessUnit::where('tenant_id', $tenant->id)->orderBy('created_at')->first();
        if ($unit === null) {
            return $this->error(
                'BUSINESS_UNIT_REQUIRED',
                'Please complete Step 2 (Business Unit) before creating the first branch.',
            );
        }

        $catalogDefaults = $this->catalog->catalogForUnitType($unit->unit_type);

        [$branch, $seededSummary] = DB::transaction(function () use ($tenant, $unit, $user, $validated, $catalogDefaults): array {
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

            return [$branch, $seededSummary];
        });

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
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
            ],
        ];
    }

    /**
     * Step 4: Confirm Active Modules & Branch Roles.
     * On Light 1-Approver mode, auto-populates default 10M/50M approval rules and auto-skips Step 5 -> Step 6 (PRD 13 §2).
     *
     * @param  array<string, mixed>  $validated
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function saveModulesAndRoles(Tenant $tenant, array $validated): array
    {
        $unit = BusinessUnit::where('tenant_id', $tenant->id)->orderBy('created_at')->first();
        $branch = Branch::where('tenant_id', $tenant->id)->orderBy('created_at')->first();

        if ($unit === null || $branch === null) {
            return $this->error(
                'BRANCH_REQUIRED',
                'Please complete Steps 2 and 3 before confirming modules.',
            );
        }

        $defaults = $this->catalog->catalogForUnitType($unit->unit_type);
        $addons = $validated['enabled_addons'] ?? $defaults['default_addons'];
        $activeModules = array_values(array_unique(array_merge($defaults['core_modules'], $addons)));
        $activeRoles = array_values(array_unique($validated['active_roles'] ?? $defaults['default_roles']));

        $autoSkippedStep5 = false;
        $nextStep = 5;

        DB::transaction(function () use ($tenant, $branch, $activeModules, $activeRoles, &$autoSkippedStep5, &$nextStep): void {
            $branch->update([
                'active_modules' => $activeModules,
                'active_roles' => $activeRoles,
            ]);

            // PRD 13 §2 & Step 5: Light 1-Approver auto-skips Step 5 and prepopulates Rp 10M / Rp 50M
            if ($tenant->is_single_approver_mode) {
                $this->upsertDefaultApprovalRules($tenant->id);
                $autoSkippedStep5 = true;
                $nextStep = 6;
            }

            $tenant->update([
                'onboarding_step' => max((int) $tenant->onboarding_step, $nextStep),
            ]);
        });

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'status' => 'step_saved',
                'next_step' => $nextStep,
                'auto_skipped_step_5' => $autoSkippedStep5,
                'total_steps' => $tenant->totalOnboardingSteps(),
                'active_modules' => $activeModules,
                'active_roles' => $branch->active_roles,
            ],
        ];
    }

    /**
     * Step 5: Manager Limits & Approval SLA (enforces Hard Cap = 5 x Manager Limit, PRD 13 Step 5).
     *
     * @param  array<string, mixed>  $validated
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function saveApprovalRules(Tenant $tenant, array $validated): array
    {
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

        $savedRules = DB::transaction(function () use ($tenant, $presetConfig, $overrideMap, $branchSla, $taSla): array {
            $rules = [];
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

                $rules[] = [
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

            return $rules;
        });

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'status' => 'step_saved',
                'next_step' => 6,
                'total_steps' => $tenant->totalOnboardingSteps(),
                'preset' => $validated['preset'],
                'approval_rules' => $savedRules,
            ],
        ];
    }

    public function upsertDefaultApprovalRules(
        string $tenantId,
        string $managerLimit = '10000000.0000',
        string $hardCap = '50000000.0000',
        int $branchSla = 1,
        int $taSla = 1,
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

    /**
     * @return array{http_status: int, body: array<string, mixed>}
     */
    private function error(string $code, string $message, int $httpStatus = Response::HTTP_UNPROCESSABLE_ENTITY): array
    {
        return [
            'http_status' => $httpStatus,
            'body' => [
                'status' => 'error',
                'code' => $code,
                'message' => $message,
            ],
        ];
    }
}

