<?php

declare(strict_types=1);

use App\Models\Tenant;
use App\Models\User;
use App\Services\Dashboard\OperationalStaffDashboardBuilder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

afterEach(function (): void {
    Carbon::setTestNow();
});

function bootstrapScopeTenant(mixed $test, string $email, string $company): array
{
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Admin '.$company,
            'email' => $email,
            'password' => 'StrongPass#2026',
            'company_name' => $company,
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $userId = (string) $signup->json('user.id');
    $slug = strtolower(preg_replace('/[^a-z0-9]+/i', '-', $company).'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'CV',
            'sod_profile' => 'STRICT',
            'legal_name' => $company,
            'display_name' => $company,
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Unit Utama',
            'unit_type' => 'RETAIL',
        ]);
    $step2->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'SALES', 'PURCHASING', 'FINANCE'],
            'active_roles' => ['BRANCH_MANAGER', 'SALES_STAFF', 'ACCOUNTANT'],
        ])
        ->assertStatus(200);

    return [
        'tenant_id' => $tenantId,
        'user_id' => $userId,
        'business_unit_id' => (string) $step2->json('business_unit.id'),
        'branch_a_id' => (string) $step3->json('branch.id'),
    ];
}

it('returns 422 on malformed or unknown branch_id for Tenant Admin and scopes executive KPIs by branch_id', function (): void {
    $ctx = bootstrapScopeTenant($this, 'ta-scope@japra.test', 'PT Scope Demo');
    $tenantId = $ctx['tenant_id'];
    $userId = $ctx['user_id'];
    $branchA = $ctx['branch_a_id'];
    $branchB = (string) Str::uuid7();
    $supplierId = (string) Str::uuid7();
    $customerId = (string) Str::uuid7();

    // 1. B-07: Malformed UUID returns 422 instead of 500 SQLSTATE[22P02]
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/dashboard/summary?branch_id=not-a-uuid')
        ->assertStatus(422)
        ->assertJsonValidationErrors(['branch_id']);

    // 2. B-07: Unknown / cross-tenant UUID returns 422 instead of silent zeroed 200
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/dashboard/summary?branch_id='.(string) Str::uuid7())
        ->assertStatus(422)
        ->assertJsonValidationErrors(['branch_id']);

    // 3. Seed second branch + branch-specific KPI records across Branch A and Branch B
    $conn = DB::connection('pgsql_write');
    $conn->transaction(static function () use ($conn, $tenantId, $userId, $ctx, $branchA, $branchB, $supplierId, $customerId): void {
        $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

        $conn->table('branches')->insert([
            'id' => $branchB,
            'tenant_id' => $tenantId,
            'business_unit_id' => $ctx['business_unit_id'],
            'code' => 'SBY-02',
            'name' => 'Cabang Surabaya',
            'timezone' => 'Asia/Jakarta',
            'status' => 'ACTIVE',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $conn->table('suppliers')->insert([
            'id' => $supplierId,
            'tenant_id' => $tenantId,
            'code' => 'SUP-01',
            'name' => 'PT Pemasok',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $conn->table('customers')->insert([
            'id' => $customerId,
            'tenant_id' => $tenantId,
            'code' => 'CUS-01',
            'name' => 'PT Pelanggan',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $conn->table('supplier_bills')->insert([
            [
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchA,
                'supplier_id' => $supplierId,
                'bill_number' => 'BILL-A-1',
                'status' => 'APPROVED',
                'total_amount' => 1000000,
                'paid_amount' => 250000,
                'due_date' => '2026-12-20',
                'created_by' => $userId,
                'created_at' => now(),
            ],
            [
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchB,
                'supplier_id' => $supplierId,
                'bill_number' => 'BILL-B-1',
                'status' => 'APPROVED',
                'total_amount' => 4000000,
                'paid_amount' => 0,
                'due_date' => '2026-12-20',
                'created_by' => $userId,
                'created_at' => now(),
            ],
        ]);

        $conn->table('sales_invoices')->insert([
            [
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchA,
                'customer_id' => $customerId,
                'invoice_number' => 'INV-A-1',
                'status' => 'ISSUED',
                'total_amount' => 1500000,
                'paid_amount' => 500000,
                'due_date' => '2026-12-20',
                'created_by' => $userId,
                'created_at' => now(),
            ],
            [
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchB,
                'customer_id' => $customerId,
                'invoice_number' => 'INV-B-1',
                'status' => 'ISSUED',
                'total_amount' => 3000000,
                'paid_amount' => 0,
                'due_date' => '2026-12-20',
                'created_by' => $userId,
                'created_at' => now(),
            ],
        ]);

        $conn->table('employee_shortage_claims')->insert([
            [
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchA,
                'employee_user_id' => $userId,
                'source_type' => 'SHIFT_VARIANCE',
                'source_reference_id' => (string) Str::uuid7(),
                'total_claim_amount' => 50000,
                'deducted_amount' => 0,
                'remaining_balance' => 50000,
                'status' => 'OPEN',
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchB,
                'employee_user_id' => $userId,
                'source_type' => 'SHIFT_VARIANCE',
                'source_reference_id' => (string) Str::uuid7(),
                'total_claim_amount' => 100000,
                'deducted_amount' => 0,
                'remaining_balance' => 100000,
                'status' => 'OPEN',
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchB,
                'employee_user_id' => $userId,
                'source_type' => 'SHIFT_VARIANCE',
                'source_reference_id' => (string) Str::uuid7(),
                'total_claim_amount' => 75000,
                'deducted_amount' => 0,
                'remaining_balance' => 75000,
                'status' => 'OPEN',
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);

        $conn->table('employees')->insert([
            [
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchA,
                'employee_code' => 'EMP-A1',
                'full_name' => 'Staff A1',
                'status' => 'ACTIVE',
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchB,
                'employee_code' => 'EMP-B1',
                'full_name' => 'Staff B1',
                'status' => 'ACTIVE',
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchB,
                'employee_code' => 'EMP-B2',
                'full_name' => 'Staff B2',
                'status' => 'ACTIVE',
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);
    });

    // 4. Unfiltered executive summary returns consolidated totals across Branch A + B
    $allResp = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/dashboard/summary');
    $allResp->assertStatus(200)
        ->assertJsonPath('kpis.open_ap_balance', 4750000)
        ->assertJsonPath('kpis.open_ar_balance', 4000000)
        ->assertJsonPath('kpis.open_shortage_claims_count', 3)
        ->assertJsonPath('kpis.active_employees_count', 3);

    // 5. B-08: Filtered executive summary returns strictly Branch A KPIs
    $branchAResp = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/dashboard/summary?branch_id='.$branchA);
    $branchAResp->assertStatus(200)
        ->assertJsonPath('kpis.open_ap_balance', 750000)
        ->assertJsonPath('kpis.open_ar_balance', 1000000)
        ->assertJsonPath('kpis.open_shortage_claims_count', 1)
        ->assertJsonPath('kpis.active_employees_count', 1);
});

it('evaluates operational staff quotation and AP due date windows using branch timezone instead of UTC', function (): void {
    $ctx = bootstrapScopeTenant($this, 'tz-scope@japra.test', 'PT Timezone Demo');
    $tenantId = $ctx['tenant_id'];
    $userId = $ctx['user_id'];
    $branchA = $ctx['branch_a_id'];
    $customerId = (string) Str::uuid7();
    $supplierId = (string) Str::uuid7();

    // Freeze time at 2026-12-05 18:30 UTC == 2026-12-06 01:30 WIB (Asia/Jakarta)
    Carbon::setTestNow(Carbon::parse('2026-12-05 18:30:00', 'UTC'));

    $conn = DB::connection('pgsql_write');
    $conn->transaction(static function () use ($conn, $tenantId, $userId, $branchA, $customerId, $supplierId): void {
        $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

        $conn->table('customers')->insert([
            'id' => $customerId,
            'tenant_id' => $tenantId,
            'code' => 'CUS-TZ',
            'name' => 'PT Pelanggan TZ',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $conn->table('suppliers')->insert([
            'id' => $supplierId,
            'tenant_id' => $tenantId,
            'code' => 'SUP-TZ',
            'name' => 'PT Pemasok TZ',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Quotation valid_until 2026-12-05 is yesterday in WIB (should NOT match [2026-12-06..2026-12-09])
        // Quotation valid_until 2026-12-09 is +3 days in WIB (SHOULD match; would be missed in UTC!)
        $conn->table('sales_quotations')->insert([
            [
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchA,
                'customer_id' => $customerId,
                'quotation_number' => 'QT-PAST-WIB',
                'status' => 'SENT',
                'valid_until' => '2026-12-05',
                'total_amount' => 100000,
                'created_by' => $userId,
                'created_at' => now(),
            ],
            [
                'id' => (string) Str::uuid7(),
                'tenant_id' => $tenantId,
                'branch_id' => $branchA,
                'customer_id' => $customerId,
                'quotation_number' => 'QT-PLUS3-WIB',
                'status' => 'SENT',
                'valid_until' => '2026-12-09',
                'total_amount' => 200000,
                'created_by' => $userId,
                'created_at' => now(),
            ],
        ]);

        // Bill due_date 2026-12-13 is +7 days in WIB (SHOULD match <= 2026-12-13; would be missed in UTC <= 2026-12-12!)
        $conn->table('supplier_bills')->insert([
            'id' => (string) Str::uuid7(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchA,
            'supplier_id' => $supplierId,
            'bill_number' => 'BILL-PLUS7-WIB',
            'status' => 'APPROVED',
            'total_amount' => 500000,
            'paid_amount' => 0,
            'due_date' => '2026-12-13',
            'created_by' => $userId,
            'created_at' => now(),
        ]);
    });

    $builder = app(OperationalStaffDashboardBuilder::class);

    $payload = $conn->transaction(static function () use ($conn, $builder, $tenantId, $userId, $branchA): array {
        $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);
        DB::setDefaultConnection('pgsql_write');

        $tenant = Tenant::query()->findOrFail($tenantId);
        $actor = User::query()->findOrFail($userId);
        $actor->branch_id = $branchA;
        $actor->setRelation('roles', collect([
            (object) ['code' => 'SALES_STAFF'],
            (object) ['code' => 'ACCOUNTANT'],
        ]));

        return $builder->build($tenant, $actor, [
            'ta_escalations' => 0,
            'ta_overdue' => 0,
            'branch_pending' => 0,
            'my_submissions' => 0,
        ]);
    });

    $tasksByTitle = collect($payload['tasks'])->keyBy('title');

    expect($tasksByTitle->get('Quotations Expiring in 3 Days')['count'])->toBe(1);
    expect($tasksByTitle->get('Bills to Verify or Due in 7 Days')['count'])->toBe(1);
});
