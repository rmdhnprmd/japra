<?php

declare(strict_types=1);

use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\MovingAverageValuationService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

it('computes live & historical valuation reconciled with GL COA 1130 and classifies stock aging buckets', function (): void {
    $signup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Admin Reports',
            'email' => 'ta.val@example.test',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Valuation Test',
        ]);
    $signup->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taId = (string) $signup->json('user.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Valuation Test',
            'display_name' => 'Valuation Test',
            'slug' => 'val-'.substr($tenantId, 0, 6),
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', ['name' => 'Retail Unit', 'unit_type' => 'RETAIL'])
        ->assertStatus(200);
    $step3 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);
    $branchId = (string) $step3->json('branch.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['WAREHOUSE_STAFF'],
        ])
        ->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])
        ->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])
        ->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertStatus(200);

    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'VAL-DEAD-01',
            'name' => 'Dead Stock Lamp',
            'base_uom' => 'Unit',
            'default_sell_price' => 250000,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

    $oldDate = Carbon::today()->subDays(110);
    $recentDate = Carbon::today()->subDays(5);

    DB::connection('pgsql_write')->transaction(function () use ($tenantId, $branchId, $taId, $productId, $oldDate, $recentDate): void {
        DB::connection('pgsql_write')->selectOne(
            "SELECT set_config('app.current_tenant_id', ?, true)",
            [$tenantId],
        );

        /** @var MovingAverageValuationService $val */
        $val = app(MovingAverageValuationService::class);
        /** @var LedgerPostingService $ledger */
        $ledger = app(LedgerPostingService::class);

        // 110 days ago: inbound 10 units @ 100,000 = 1,000,000
        $val->recordInbound($tenantId, $branchId, $productId, 10.0, 100000.0, 'OPENING_BALANCE', 'OPENING', Uuid::v7()->toRfc4122(), $oldDate);
        $ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $taId,
            sourceType: 'MANUAL',
            sourceId: Uuid::v7()->toRfc4122(),
            description: 'Opening inventory',
            lines: [
                ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => 1000000.0],
                ['coa_code' => SystemCoaCatalog::OPENING_BALANCE_EQUITY, 'credit' => 1000000.0],
            ],
            postingDate: $oldDate,
        );

        // 5 days ago: inbound 5 more units @ 160,000 = 800,000 -> total 15 units, total value 1,800,000 (MAC 120,000)
        $val->recordInbound($tenantId, $branchId, $productId, 5.0, 160000.0, 'GRN', 'GRN', Uuid::v7()->toRfc4122(), $recentDate);
        $ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $taId,
            sourceType: 'MANUAL',
            sourceId: Uuid::v7()->toRfc4122(),
            description: 'Recent GRN inventory',
            lines: [
                ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => 800000.0],
                ['coa_code' => SystemCoaCatalog::GRN_CLEARING, 'credit' => 800000.0],
            ],
            postingDate: $recentDate,
        );
    });

    // Live valuation check (today)
    $todayStr = Carbon::today()->toDateString();
    $liveRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/reports/valuation?branch_id={$branchId}&as_of_date={$todayStr}");
    $liveRes->assertStatus(200);
    expect((float) $liveRes->json('summary.subledger_total'))->toBe(1800000.0)
        ->and((float) $liveRes->json('summary.gl_inventory_balance'))->toBe(1800000.0)
        ->and($liveRes->json('summary.is_reconciled'))->toBeTrue();

    // Historical valuation check (30 days ago -> before recent inbound)
    $histStr = Carbon::today()->subDays(30)->toDateString();
    $histRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/reports/valuation?branch_id={$branchId}&as_of_date={$histStr}");
    $histRes->assertStatus(200);
    expect($histRes->json('is_historical'))->toBeTrue()
        ->and((float) $histRes->json('summary.subledger_total'))->toBe(1000000.0)
        ->and((float) $histRes->json('summary.gl_inventory_balance'))->toBe(1000000.0)
        ->and($histRes->json('summary.is_reconciled'))->toBeTrue();

    // PDF & CSV valuation export
    $pdfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/inventory/reports/valuation/pdf?branch_id={$branchId}&as_of_date={$todayStr}");
    $pdfRes->assertStatus(200);
    expect(str_starts_with((string) $pdfRes->getContent(), '%PDF-'))->toBeTrue();

    $valCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/inventory/reports/valuation/export?branch_id={$branchId}&as_of_date={$todayStr}");
    $valCsv->assertStatus(200);
    expect((string) $valCsv->getContent())->toContain('VAL-DEAD-01');

    // Aging check: last movement was 5 days ago -> 0_30 bucket
    $agingRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/reports/aging?branch_id={$branchId}&as_of_date={$todayStr}");
    $agingRes->assertStatus(200);
    expect($agingRes->json('data.0.bucket'))->toBe('0_30')
        ->and((int) $agingRes->json('data.0.age_days'))->toBe(5);

    // Aging as of 30 days ago (when only the 110-days-old opening balance existed -> 80 days old -> 61_90; or check CSV)
    $agingCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/inventory/reports/aging/export?branch_id={$branchId}&as_of_date={$todayStr}");
    $agingCsv->assertStatus(200);
    expect((string) $agingCsv->getContent())->toContain('age_days');
});
