<?php

declare(strict_types=1);

namespace App\Actions\Onboarding;

use App\Data\StructuredBlockPayload;
use App\Enums\SecurityErrorCode;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\BuiltInRoles;
use App\Services\Onboarding\OnboardingCatalogService;
use App\Services\Onboarding\OnboardingWizardService;
use App\Services\Security\PinSecurityService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Step 6: Quick Team Invite (Email or non-email Staff ID/PIN) with instant SoD warnings,
 * or Skip & Invite Later (PRD 13 Step 6).
 */
final class InviteOnboardingTeamAction
{
    public function __construct(
        private readonly OnboardingCatalogService $catalog,
        private readonly OnboardingWizardService $wizard,
        private readonly PinSecurityService $pinSecurity,
    ) {}

    /**
     * @param  array<string, mixed>  $validated
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function execute(Tenant $tenant, array $validated): array
    {
        if ((bool) ($validated['skip'] ?? false)) {
            $tenant->update([
                'onboarding_step' => max((int) $tenant->onboarding_step, 7),
            ]);

            return [
                'http_status' => Response::HTTP_OK,
                'body' => [
                    'status' => 'step_saved',
                    'skipped_invites' => true,
                    'sandbox_role_preview_enabled' => $tenant->status === 'TRIAL',
                    'next_step' => 7,
                    'total_steps' => $tenant->totalOnboardingSteps(),
                ],
            ];
        }

        $preparedInvites = [];
        $sodWarnings = [];

        foreach ($validated['invites'] ?? [] as $invite) {
            $roles = array_values(array_unique($invite['roles']));
            $conflicts = $this->catalog->detectRoleConflicts($roles, $tenant->sod_profile);

            foreach ($conflicts as $conflict) {
                if ($conflict['severity'] === 'BLOCK') {
                    return [
                        'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'body' => [
                            'status' => 'error',
                            'code' => 'SOD_ROLE_COMBINATION_BLOCKED',
                            'message' => $conflict['message'],
                            'conflict' => $conflict,
                        ],
                    ];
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
                    return [
                        'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'body' => [
                            'status' => 'error',
                            'code' => 'EMAIL_REQUIRED',
                            'message' => "Work email is required for {$invite['full_name']}.",
                        ],
                    ];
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

                    return [
                        'http_status' => Response::HTTP_CONFLICT,
                        'body' => $payload->toArray(),
                    ];
                }
            } else {
                // Non-email Staff ID is strictly restricted to Cashier & Warehouse Staff (PRD 12 §2.3 & PRD 13 Step 6)
                $disallowedForNoEmail = array_diff($roles, BuiltInRoles::NON_EMAIL_ELIGIBLE_ROLES);
                if ($disallowedForNoEmail !== []) {
                    return [
                        'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'body' => [
                            'status' => 'error',
                            'code' => 'EMAIL_REQUIRED_FOR_APPROVER_ROLE',
                            'message' => 'Managerial and back-office approver roles must use a Work Email address for SLA notifications.',
                        ],
                    ];
                }

                $staffId = strtoupper(trim((string) ($invite['staff_id'] ?? 'STF-'.random_int(100, 999))));
            }

            $preparedInvites[] = [
                'full_name' => trim($invite['full_name']),
                'email' => $email,
                'staff_id' => $staffId,
                'password' => (string) ($invite['password'] ?? Str::random(16)),
                'pos_pin' => ! empty($invite['pos_pin']) ? (string) $invite['pos_pin'] : null,
                'roles' => $roles,
            ];
        }

        $branch = Branch::where('tenant_id', $tenant->id)->orderBy('created_at')->first();

        $createdStaff = DB::transaction(function () use ($tenant, $branch, $preparedInvites): array {
            $roleMap = BuiltInRoles::seedForTenant($tenant->id);
            $created = [];
            $needsDefaultApprovalRules = false;

            foreach ($preparedInvites as $invite) {
                $newUserId = Uuid::v7()->toRfc4122();
                $isAdminRole = in_array('CO_ADMIN', $invite['roles'], true);
                $pinAttrs = $invite['pos_pin'] !== null
                    ? $this->pinSecurity->makePosPinAttributes($invite['pos_pin'])
                    : [];

                $staff = User::create([
                    'id' => $newUserId,
                    'tenant_id' => $tenant->id,
                    'branch_id' => $isAdminRole ? null : $branch?->id,
                    'full_name' => $invite['full_name'],
                    'email' => $invite['email'],
                    'staff_id' => $invite['staff_id'],
                    'username' => $invite['staff_id'] !== null ? strtolower($invite['staff_id']) : null,
                    'password_hash' => Hash::make($invite['password']),
                    'pos_pin_hash' => $pinAttrs['pos_pin_hash'] ?? null,
                    'pos_pin_pbkdf2_hash' => $pinAttrs['pos_pin_pbkdf2_hash'] ?? null,
                    'pos_pin_pbkdf2_salt' => $pinAttrs['pos_pin_pbkdf2_salt'] ?? null,
                    'pos_pin_pbkdf2_iterations' => $pinAttrs['pos_pin_pbkdf2_iterations'] ?? 600000,
                    'pos_pin_rotated_at' => $pinAttrs['pos_pin_rotated_at'] ?? null,
                    'force_change_credentials' => true,
                    'status' => 'ACTIVE',
                ]);

                foreach ($invite['roles'] as $roleCode) {
                    if (isset($roleMap[$roleCode])) {
                        DB::table('role_user')->insert([
                            'tenant_id' => $tenant->id,
                            'user_id' => $newUserId,
                            'role_id' => $roleMap[$roleCode],
                        ]);
                    }
                }

                if ($tenant->is_single_approver_mode && in_array('BRANCH_MANAGER', $invite['roles'], true)) {
                    $needsDefaultApprovalRules = true;
                }

                $created[] = [
                    'id' => $staff->id,
                    'full_name' => $staff->full_name,
                    'email' => $staff->email,
                    'staff_id' => $staff->staff_id,
                    'roles' => $invite['roles'],
                ];
            }

            // If Light 1-Approver tenant invites a Branch Manager, ensure default approval rules exist
            if ($needsDefaultApprovalRules) {
                $this->wizard->upsertDefaultApprovalRules($tenant->id);
            }

            $tenant->update([
                'onboarding_step' => max((int) $tenant->onboarding_step, 7),
            ]);

            return $created;
        });

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'status' => 'step_saved',
                'next_step' => 7,
                'total_steps' => $tenant->totalOnboardingSteps(),
                'created_staff' => $createdStaff,
                'sod_warnings' => $sodWarnings,
            ],
        ];
    }
}

