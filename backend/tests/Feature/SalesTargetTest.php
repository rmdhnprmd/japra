<?php

declare(strict_types=1);

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Dashboard\SalesTargetController;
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

function bootstrapSalesTargetTenant(mixed $test, string $email, string $company): array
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

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Unit Utama',
            'unit_type' => 'RETAIL',
        ])
        ->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Pusat',
            'code' => 'HQ-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT'],
        ])
        ->assertStatus(200);

    return [
        'tenant_id' => $tenantId,
        'branch_id' => (string) $step3->json('branch.id'),
    ];
}

it('marks SalesTargetController::index with RequiresPrimaryRead attribute', function (): void {
    $method = new ReflectionMethod(SalesTargetController::class, 'index');
    $attrs = $method->getAttributes(RequiresPrimaryRead::class);

    expect($attrs)->toHaveCount(1);
});

it('atomically upserts sales targets, rejects duplicate or unknown branch_ids, and records SecurityAuditLogger trail', function (): void {
    $ctx = bootstrapSalesTargetTenant($this, 'ta-targets@japra.test', 'PT Target Demo');
    $tenantId = $ctx['tenant_id'];
    $branchId = $ctx['branch_id'];

    // 1. Reject duplicate branch_id entries (distinct validation)
    $dupResp = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/workspace/sales-targets', [
            'year_month' => '2026-12',
            'targets' => [
                ['branch_id' => $branchId, 'target_amount' => 10000000],
                ['branch_id' => $branchId, 'target_amount' => 12000000],
            ],
        ]);
    $dupResp->assertStatus(422)
        ->assertJsonValidationErrors(['targets.0.branch_id', 'targets.1.branch_id']);

    // 2. Reject unknown/cross-tenant branch_id
    $unknownResp = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/workspace/sales-targets', [
            'year_month' => '2026-12',
            'targets' => [
                ['branch_id' => (string) Str::uuid7(), 'target_amount' => 5000000],
            ],
        ]);
    $unknownResp->assertStatus(422);

    // 3. Initial insert via atomic upsert
    $insertResp = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/workspace/sales-targets', [
            'year_month' => '2026-12',
            'targets' => [
                ['branch_id' => $branchId, 'target_amount' => 10000000, 'notes' => 'Q4 Push'],
            ],
        ]);
    $insertResp->assertStatus(200)
        ->assertJsonPath('year_month', '2026-12')
        ->assertJsonPath('updated_count', 1);

    // 4. Subsequent update on same (tenant_id, branch_id, year_month)
    $updateResp = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/workspace/sales-targets', [
            'year_month' => '2026-12',
            'targets' => [
                ['branch_id' => $branchId, 'target_amount' => 15000000, 'notes' => 'Revised Q4'],
            ],
        ]);
    $updateResp->assertStatus(200)
        ->assertJsonPath('updated_count', 1);

    // 5. Read-after-write reflects latest value
    $getResp = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/sales-targets?year_month=2026-12');
    $getResp->assertStatus(200)
        ->assertJsonPath('targets.0.branch_id', $branchId)
        ->assertJsonPath('targets.0.target_amount', 15000000)
        ->assertJsonPath('targets.0.notes', 'Revised Q4');

    // 6. Verify SALES_TARGETS_UPDATED audit logs persisted with before/after amounts
    $readConn = DB::connection('pgsql_write');
    $logs = $readConn->transaction(static function () use ($readConn, $tenantId): array {
        $readConn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

        return $readConn->table('activity_logs')
            ->where('tenant_id', $tenantId)
            ->where('event_type', 'SALES_TARGETS_UPDATED')
            ->orderBy('created_at')
            ->get()
            ->all();
    });

    expect($logs)->toHaveCount(2);

    $firstMeta = json_decode((string) $logs[0]->audit_metadata, true, 512, JSON_THROW_ON_ERROR);
    $secondMeta = json_decode((string) $logs[1]->audit_metadata, true, 512, JSON_THROW_ON_ERROR);

    expect($firstMeta['year_month'])->toBe('2026-12');
    expect($firstMeta['changes'][0]['before_target_amount'])->toBeNull();
    expect($firstMeta['changes'][0]['after_target_amount'])->toEqual(10000000);

    expect($secondMeta['changes'][0]['before_target_amount'])->toEqual(10000000);
    expect($secondMeta['changes'][0]['after_target_amount'])->toEqual(15000000);
});
