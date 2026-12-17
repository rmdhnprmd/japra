<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\ApprovalRule;
use App\Models\Branch;
use App\Models\BusinessUnit;
use App\Models\Tenant;
use App\Models\User;
use App\Models\WorkCalendar;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Auth\BuiltInRoles;
use App\Services\Onboarding\OnboardingCatalogService;
use App\Services\Onboarding\OnboardingWizardService;
use App\Services\Security\PinSecurityService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\Uid\Uuid;

/**
 * Idempotent seeder for the local QA workspace (`japra-nusantara`) and all 9 QA actor accounts
 * defined in docs/prd/ERP-AUDIT-MASTER.md §1.2–1.3.
 */
class QaWorkspaceSeeder extends Seeder
{
    private const TENANT_SLUG = 'japra-nusantara';

    private const QA_PASSWORD = 'JapraQa#2026!';

    private const QA_PIN = '123456';

    private const TA_TOTP_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

    public function run(
        BuiltInRoles $builtInRoles,
        OnboardingWizardService $wizard,
        OnboardingCatalogService $catalog,
        SystemCoaCatalog $coaCatalog,
        PinSecurityService $pinSecurity,
    ): void {
        $existingTenant = DB::connection('pgsql_super_admin')
            ->table('tenants')
            ->select(['id'])
            ->whereRaw('LOWER(slug) = ?', [self::TENANT_SLUG])
            ->first();

        $tenantId = $existingTenant !== null ? (string) $existingTenant->id : Uuid::v7()->toRfc4122();
        $now = now();

        if ($existingTenant === null) {
            Tenant::on('pgsql_super_admin')->create([
                'id' => $tenantId,
                'legal_name' => 'PT Japra Nusantara Sejahtera',
                'display_name' => 'Japra Nusantara',
                'slug' => self::TENANT_SLUG,
                'entity_type' => 'PT',
                'sod_profile' => 'STRICT',
                'subscription_tier' => 'BUSINESS',
                'selected_plan_intent' => 'BUSINESS',
                'status' => 'ACTIVE',
                'default_timezone' => 'Asia/Jakarta',
                'is_pkp' => true,
                'onboarding_step' => 7,
                'onboarding_completed_at' => $now,
                'subscription_started_at' => $now,
                'current_period_start' => $now,
                'current_period_end' => $now->copy()->addYear(),
            ]);
        }

        $conn = DB::connection('pgsql_write');
        $conn->transaction(static function () use (
            $conn,
            $tenantId,
            $now,
            $wizard,
            $catalog,
            $coaCatalog,
            $pinSecurity,
        ): void {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

            $unit = BusinessUnit::on('pgsql_write')
                ->where('tenant_id', $tenantId)
                ->orderBy('created_at')
                ->first();

            if ($unit === null) {
                $unit = BusinessUnit::on('pgsql_write')->create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenantId,
                    'name' => 'Retail Operations',
                    'unit_type' => 'RETAIL',
                    'status' => 'ACTIVE',
                ]);
            }

            $catalogDefaults = $catalog->catalogForUnitType('RETAIL');
            $activeModules = array_values(array_unique(array_merge(
                $catalogDefaults['core_modules'],
                $catalogDefaults['default_addons'],
                ['PROJECTS', 'ASSET_MAINTENANCE'],
            )));

            $jktBranch = self::upsertBranch(
                tenantId: $tenantId,
                businessUnitId: $unit->id,
                code: 'JKT-01',
                name: 'Cabang Jakarta Pusat',
                activeModules: $activeModules,
            );

            $sloBranch = self::upsertBranch(
                tenantId: $tenantId,
                businessUnitId: $unit->id,
                code: 'SLO-02',
                name: 'Cabang Solo',
                activeModules: $activeModules,
            );

            if (! WorkCalendar::on('pgsql_write')->where('tenant_id', $tenantId)->exists()) {
                WorkCalendar::on('pgsql_write')->create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenantId,
                    'working_days' => '{1,2,3,4,5}',
                    'workday_start' => '08:00:00',
                    'workday_end' => '17:00:00',
                ]);
            }

            $roleMap = BuiltInRoles::seedForTenant($tenantId);

            if (! ApprovalRule::on('pgsql_write')->where('tenant_id', $tenantId)->exists()) {
                $wizard->upsertDefaultApprovalRules($tenantId);
            }

            $coaCatalog->ensureAllSystemAccounts($tenantId);

            $passwordHash = Hash::make(self::QA_PASSWORD);
            $onlinePinHash = Hash::make(self::QA_PIN);

            $accounts = [
                [
                    'role' => 'TENANT_ADMIN',
                    'full_name' => 'QA Tenant Admin',
                    'email' => 'qa.ta@japra.test',
                    'staff_id' => null,
                    'branch_id' => null,
                    'online_pin_hash' => $onlinePinHash,
                    'is_mfa_enabled' => true,
                    'mfa_secret' => self::TA_TOTP_SECRET,
                    'pos_pin' => false,
                ],
                [
                    'role' => 'BRANCH_MANAGER',
                    'full_name' => 'QA Branch Manager JKT',
                    'email' => 'qa.bm@japra.test',
                    'staff_id' => null,
                    'branch_id' => $jktBranch->id,
                    'online_pin_hash' => $onlinePinHash,
                    'is_mfa_enabled' => false,
                    'mfa_secret' => null,
                    'pos_pin' => true,
                ],
                [
                    'role' => 'BRANCH_MANAGER',
                    'full_name' => 'QA Branch Manager Solo',
                    'email' => 'qa.bmb@japra.test',
                    'staff_id' => null,
                    'branch_id' => $sloBranch->id,
                    'online_pin_hash' => $onlinePinHash,
                    'is_mfa_enabled' => false,
                    'mfa_secret' => null,
                    'pos_pin' => true,
                ],
                [
                    'role' => 'SALES_STAFF',
                    'full_name' => 'QA Sales Staff',
                    'email' => 'qa.sls@japra.test',
                    'staff_id' => null,
                    'branch_id' => $jktBranch->id,
                    'online_pin_hash' => null,
                    'is_mfa_enabled' => false,
                    'mfa_secret' => null,
                    'pos_pin' => false,
                ],
                [
                    'role' => 'ACCOUNTANT',
                    'full_name' => 'QA Accountant',
                    'email' => 'qa.acc@japra.test',
                    'staff_id' => null,
                    'branch_id' => $jktBranch->id,
                    'online_pin_hash' => null,
                    'is_mfa_enabled' => false,
                    'mfa_secret' => null,
                    'pos_pin' => false,
                ],
                [
                    'role' => 'HR_PAYROLL',
                    'full_name' => 'QA HR Staff',
                    'email' => 'qa.hr@japra.test',
                    'staff_id' => null,
                    'branch_id' => $jktBranch->id,
                    'online_pin_hash' => null,
                    'is_mfa_enabled' => false,
                    'mfa_secret' => null,
                    'pos_pin' => false,
                ],
                [
                    'role' => 'PURCHASING',
                    'full_name' => 'QA Purchasing Staff',
                    'email' => 'qa.pur@japra.test',
                    'staff_id' => null,
                    'branch_id' => $jktBranch->id,
                    'online_pin_hash' => null,
                    'is_mfa_enabled' => false,
                    'mfa_secret' => null,
                    'pos_pin' => false,
                ],
                [
                    'role' => 'WAREHOUSE_STAFF',
                    'full_name' => 'QA Warehouse Staff',
                    'email' => null,
                    'staff_id' => 'WHS-QA-01',
                    'branch_id' => $jktBranch->id,
                    'online_pin_hash' => null,
                    'is_mfa_enabled' => false,
                    'mfa_secret' => null,
                    'pos_pin' => false,
                ],
                [
                    'role' => 'CASHIER',
                    'full_name' => 'QA POS Cashier',
                    'email' => null,
                    'staff_id' => 'KSR-QA-01',
                    'branch_id' => $jktBranch->id,
                    'online_pin_hash' => null,
                    'is_mfa_enabled' => false,
                    'mfa_secret' => null,
                    'pos_pin' => true,
                ],
            ];

            foreach ($accounts as $account) {
                $userQuery = User::on('pgsql_write')->where('tenant_id', $tenantId);
                if ($account['email'] !== null) {
                    $userQuery->whereRaw('LOWER(email) = ?', [strtolower($account['email'])]);
                } else {
                    $userQuery->whereRaw('LOWER(staff_id) = ?', [strtolower((string) $account['staff_id'])]);
                }

                $user = $userQuery->first();

                $attributes = [
                    'tenant_id' => $tenantId,
                    'branch_id' => $account['branch_id'],
                    'full_name' => $account['full_name'],
                    'email' => $account['email'],
                    'staff_id' => $account['staff_id'],
                    'password_hash' => $passwordHash,
                    'online_pin_hash' => $account['online_pin_hash'],
                    'is_mfa_enabled' => $account['is_mfa_enabled'],
                    'mfa_secret' => $account['mfa_secret'],
                    'email_verified_at' => $now,
                    'force_change_credentials' => false,
                    'status' => 'ACTIVE',
                ];

                if ($account['pos_pin']) {
                    $attributes = array_merge($attributes, $pinSecurity->makePosPinAttributes(self::QA_PIN));
                }

                if ($user === null) {
                    $attributes['id'] = Uuid::v7()->toRfc4122();
                    $user = User::on('pgsql_write')->create($attributes);
                } else {
                    $user->forceFill($attributes)->save();
                }

                $conn->table('role_user')->insertOrIgnore([
                    'tenant_id' => $tenantId,
                    'user_id' => $user->id,
                    'role_id' => $roleMap[$account['role']],
                ]);
            }
        });
    }

    /**
     * @param  list<string>  $activeModules
     */
    private static function upsertBranch(
        string $tenantId,
        string $businessUnitId,
        string $code,
        string $name,
        array $activeModules,
    ): Branch {
        $existing = Branch::on('pgsql_write')
            ->where('tenant_id', $tenantId)
            ->where('code', $code)
            ->first();

        if ($existing !== null) {
            return $existing;
        }

        return Branch::on('pgsql_write')->create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'business_unit_id' => $businessUnitId,
            'code' => $code,
            'name' => $name,
            'timezone' => 'Asia/Jakarta',
            'active_modules' => $activeModules,
            'active_roles' => BuiltInRoles::BRANCH_BUILT_IN_CODES,
            'status' => 'ACTIVE',
        ]);
    }
}
