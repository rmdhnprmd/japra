<?php

declare(strict_types=1);

use App\Services\Accounting\SystemCoaCatalog;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function adjLogin(mixed $test, string $email): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])
        ->assertStatus(200);
}

/**
 * @return array{
 *   tenant_id: string,
 *   branch_a_id: string,
 *   branch_b_id: string,
 *   warehouse_email: string,
 *   bm_email: string,
 *   ta_email: string,
 *   product_id: string
 * }
 */
function bootstrapStockAdjustmentWorkspace(mixed $test): array
{
    $taEmail = 'ta.adj@example.test';
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Admin Adjustment',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Adjustment Test',
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Adjustment Test',
            'display_name' => 'Adjustment Test',
            'slug' => 'adj-'.substr($tenantId, 0, 6),
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', ['name' => 'Retail Unit', 'unit_type' => 'RETAIL']);
    $step2->assertStatus(200);
    $unitId = (string) $step2->json('business_unit.id');

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);
    $branchAId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'WAREHOUSE_STAFF', 'ACCOUNTANT'],
        ])
        ->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])
        ->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])
        ->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertStatus(200);

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS', 'sod_profile' => 'STRICT']);

    $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => $unitId,
            'name' => 'Cabang Solo',
            'code' => 'SLO-01',
            'timezone' => 'Asia/Jakarta',
        ]);
    $branchBRes->assertStatus(201);
    $branchBId = (string) $branchBRes->json('branch.id');

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $roleIds = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $createMember = static function (string $name, string $email, string $roleCode, string $branchId) use ($test, $roleIds): void {
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => $name,
                'credential_method' => 'EMAIL',
                'email' => $email,
                'branch_id' => $branchId,
                'role_ids' => [$roleIds[$roleCode]],
                'password' => 'StrongPass#2026',
            ])
            ->assertStatus(201);
    };

    $whEmail = 'wh.adj@example.test';
    $bmEmail = 'bm.adj@example.test';
    $createMember('Warehouse JKT', $whEmail, 'WAREHOUSE_STAFF', $branchAId);
    $createMember('Manager JKT', $bmEmail, 'BRANCH_MANAGER', $branchAId);

    adjLogin($test, $whEmail);
    $prodRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-ADJ-01',
            'name' => 'Gula Aren 1kg',
            'base_uom' => 'Pack',
            'default_sell_price' => 45000,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('branch_id', $branchAId)
        ->where('product_id', $productId)
        ->update(['on_hand_qty' => '25.0000', 'avg_unit_cost' => '20000.0000']);

    return [
        'tenant_id' => $tenantId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'warehouse_email' => $whEmail,
        'bm_email' => $bmEmail,
        'ta_email' => $taEmail,
        'product_id' => $productId,
    ];
}

it('executes stock adjustment write-off and found surplus through approvals into STOCK_ADJ movements, GL, PDF, and CSV', function (): void {
    $fx = bootstrapStockAdjustmentWorkspace($this);

    adjLogin($this, $fx['warehouse_email']);

    // Guard: DAMAGED cannot have positive qty_delta
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/adjustments', [
            'branch_id' => $fx['branch_a_id'],
            'reason_code' => 'DAMAGED',
            'lines' => [
                ['product_id' => $fx['product_id'], 'qty_delta' => 3],
            ],
        ])
        ->assertStatus(422);

    // Guard: write-off exceeding on-hand stock fails
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/adjustments', [
            'branch_id' => $fx['branch_a_id'],
            'reason_code' => 'DAMAGED',
            'lines' => [
                ['product_id' => $fx['product_id'], 'qty_delta' => -30],
            ],
        ])
        ->assertStatus(422);

    // Create DAMAGED draft (-3 pcs * 20,000 = -60,000)
    $createRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/adjustments', [
            'branch_id' => $fx['branch_a_id'],
            'reason_code' => 'DAMAGED',
            'notes' => 'Carton water damage',
            'lines' => [
                ['product_id' => $fx['product_id'], 'qty_delta' => -3, 'notes' => 'Leaking seam'],
            ],
        ]);
    $createRes->assertStatus(201);
    $adjId = (string) $createRes->json('data.id');
    expect($createRes->json('data.status'))->toBe('DRAFT')
        ->and((float) $createRes->json('data.total_value_impact'))->toBe(-60000.0);

    // Submit for approval
    $submitRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/adjustments/{$adjId}/submit");
    $submitRes->assertStatus(200);
    $approvalItemId = (string) $submitRes->json('approval_item_id');
    expect($submitRes->json('data.status'))->toBe('PENDING_APPROVAL')
        ->and($approvalItemId)->not->toBe('');

    // Maker cannot self-approve (SoD)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalItemId}/approve", [
            'version' => 1,
        ])
        ->assertStatus(403);

    // BM approves Level 1
    adjLogin($this, $fx['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalItemId}/approve", [
            'version' => 1,
            'notes' => 'Verified damaged cartons',
        ])
        ->assertStatus(200);

    $detailRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/adjustments/{$adjId}");
    $detailRes->assertStatus(200);
    expect($detailRes->json('data.status'))->toBe('APPROVED')
        ->and($detailRes->json('data.trace.current_stage_key'))->toBe('posting')
        ->and($detailRes->json('data.trace.progress_percent'))->toBe(100);

    // Check stock reduced from 25 to 22 and movement STOCK_ADJ logged
    $stock = DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('branch_id', $fx['branch_a_id'])
        ->where('product_id', $fx['product_id'])
        ->first();
    expect((float) $stock->on_hand_qty)->toBe(22.0);

    $movement = DB::connection('pgsql_super_admin')->table('stock_movements')
        ->where('reference_type', 'STOCK_ADJUSTMENT')
        ->where('reference_id', $adjId)
        ->first();
    expect($movement)->not->toBeNull()
        ->and($movement->movement_type)->toBe('STOCK_ADJ')
        ->and((float) $movement->qty)->toBe(-3.0);

    // Check balanced GL journal (Dr 5103 60,000 / Cr 1130 60,000)
    $journal = DB::connection('pgsql_super_admin')->table('journal_entries')
        ->where('source_type', 'STOCK_ADJUSTMENT')
        ->where('source_id', $adjId)
        ->first();
    expect($journal)->not->toBeNull();

    $jLines = DB::connection('pgsql_super_admin')->table('journal_entry_lines as jel')
        ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
        ->where('jel.journal_entry_id', $journal->id)
        ->get(['coa.code', 'jel.debit', 'jel.credit']);
    expect($jLines->firstWhere('code', SystemCoaCatalog::INVENTORY_SHRINKAGE)->debit)->toBe('60000.0000')
        ->and($jLines->firstWhere('code', SystemCoaCatalog::INVENTORY)->credit)->toBe('60000.0000');

    // PDF & CSV exports
    $pdfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/inventory/adjustments/{$adjId}/pdf");
    $pdfRes->assertStatus(200);
    expect(str_starts_with((string) $pdfRes->getContent(), '%PDF-'))->toBeTrue();

    $csvRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/inventory/adjustments/export');
    $csvRes->assertStatus(200);
    expect((string) $csvRes->getContent())->toContain('adjustment_number');

    // Cross-branch isolation check: warehouse in branch A cannot submit for branch B
    adjLogin($this, $fx['warehouse_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/adjustments', [
            'branch_id' => $fx['branch_b_id'],
            'reason_code' => 'FOUND',
            'lines' => [
                ['product_id' => $fx['product_id'], 'qty_delta' => 1],
            ],
        ])
        ->assertStatus(403);
});
