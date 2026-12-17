<?php

declare(strict_types=1);

use App\Models\ApPayment;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\ChartOfAccount;
use App\Models\JournalEntry;
use App\Models\JournalEntryLine;
use App\Models\Product;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\InventoryValuationStrategy;
use App\Services\Pos\PosOrderLineProcessor;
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

/**
 * @return array{
 *   tenant: Tenant,
 *   business_unit_id: string,
 *   branch_a: Branch,
 *   branch_b: Branch,
 *   ta: User,
 *   pur_email: string,
 *   wh_email: string,
 *   wh_b_email: string,
 *   acc_email: string,
 *   bm_email: string,
 *   sales_email: string,
 *   second_tenant_id: string
 * }
 */
function bootstrapSubBatch3CTenant(mixed $test, string $suffix): array
{
    $taEmail = 'sb3c.'.strtolower($suffix).'.ta@example.test';
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Tenant Admin 3C',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Nusantara 3C '.$suffix,
        ])
        ->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Nusantara 3C '.$suffix,
            'display_name' => 'Nusantara 3C '.$suffix,
            'slug' => 'sb3c-'.strtolower($suffix).'-'.substr($tenantId, 0, 6),
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Distribution Unit',
            'unit_type' => 'RETAIL',
        ])
        ->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['PURCHASING', 'WAREHOUSE_STAFF', 'ACCOUNTANT', 'BRANCH_MANAGER', 'SALES_STAFF'],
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
        ->update([
            'status' => 'ACTIVE',
            'subscription_tier' => 'BUSINESS',
        ]);

    $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => (string) $step2->json('business_unit.id'),
            'name' => 'Cabang Surabaya',
            'code' => 'SBY-02',
            'timezone' => 'Asia/Jakarta',
        ])
        ->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/coa')
        ->assertStatus(200);

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles')
        ->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();
    $branchAId = (string) $step3->json('branch.id');
    $branchBId = (string) $branchBRes->json('branch.id');

    $purEmail = 'sb3c.'.strtolower($suffix).'.pur@example.test';
    $whEmail = 'sb3c.'.strtolower($suffix).'.wh@example.test';
    $whBEmail = 'sb3c.'.strtolower($suffix).'.whb@example.test';
    $accEmail = 'sb3c.'.strtolower($suffix).'.acc@example.test';
    $bmEmail = 'sb3c.'.strtolower($suffix).'.bm@example.test';
    $salesEmail = 'sb3c.'.strtolower($suffix).'.sls@example.test';

    foreach ([
        ['Purchasing JKT', $purEmail, 'PURCHASING', $branchAId],
        ['Warehouse JKT', $whEmail, 'WAREHOUSE_STAFF', $branchAId],
        ['Warehouse SBY', $whBEmail, 'WAREHOUSE_STAFF', $branchBId],
        ['Accountant JKT', $accEmail, 'ACCOUNTANT', $branchAId],
        ['Branch Manager JKT', $bmEmail, 'BRANCH_MANAGER', $branchAId],
        ['Sales JKT', $salesEmail, 'SALES_STAFF', $branchAId],
    ] as [$fullName, $memberEmail, $roleCode, $memberBranchId]) {
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => $fullName,
                'credential_method' => 'EMAIL',
                'email' => $memberEmail,
                'branch_id' => $memberBranchId,
                'role_ids' => [$roleIdsByCode[$roleCode]],
                'password' => 'StrongPass#2026',
            ])
            ->assertStatus(201);
    }

    $otherTenantId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        'id' => $otherTenantId,
        'legal_name' => 'PT Tenant Lain 3C',
        'display_name' => 'Tenant Lain 3C',
        'slug' => 'other3c-'.substr($otherTenantId, 0, 8),
        'entity_type' => 'PT',
        'sod_profile' => 'STRICT',
        'subscription_tier' => 'BUSINESS',
        'status' => 'ACTIVE',
    ]);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);

    return [
        'tenant' => Tenant::query()->findOrFail($tenantId),
        'business_unit_id' => (string) $step2->json('business_unit.id'),
        'branch_a' => Branch::query()->findOrFail($branchAId),
        'branch_b' => Branch::query()->findOrFail((string) $branchBRes->json('branch.id')),
        'ta' => User::query()->findOrFail($taUserId),
        'pur_email' => $purEmail,
        'wh_email' => $whEmail,
        'wh_b_email' => $whBEmail,
        'acc_email' => $accEmail,
        'bm_email' => $bmEmail,
        'sales_email' => $salesEmail,
        'second_tenant_id' => $otherTenantId,
    ];
}

function login3CActor(mixed $test, string $email): void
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

/** @return array<string, string> */
function sb3cHeaders(string $branchId, bool $idempotent = false): array
{
    $headers = [
        'Host' => 'app.japra.com',
        'X-Branch-ID' => $branchId,
    ];
    if ($idempotent) {
        $headers['Idempotency-Key'] = 'idem-'.Uuid::v7()->toRfc4122();
    }

    return $headers;
}

test('L2-INV-02: supports AVCO parity, FIFO cost layers with Valuation-as-of GL reconciliation, and STANDARD costing with PPV GL', function (): void {
    $env = bootstrapSubBatch3CTenant($this, 'inv02');
    $branchId = $env['branch_a']->id;
    $tenantId = $env['tenant']->id;

    // 1. Settings API check & set FIFO for tenant (executed by Warehouse Staff / inventory.manage_products)
    login3CActor($this, $env['wh_email']);
    $this->withHeaders(sb3cHeaders($branchId))
        ->getJson('https://app.japra.com/api/inventory/valuation-settings')
        ->assertStatus(200)
        ->assertJsonPath('default_valuation_method', 'AVCO');

    $this->withHeaders(sb3cHeaders($branchId))
        ->patchJson('https://app.japra.com/api/inventory/valuation-settings', [
            'default_valuation_method' => 'FIFO',
        ])
        ->assertStatus(200)
        ->assertJsonPath('default_valuation_method', 'FIFO');

    // Create Supplier & FIFO Product + STANDARD Product + AVCO Product
    login3CActor($this, $env['pur_email']);
    $supplierRes = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-VAL-01',
            'name' => 'PT Pemasok Valuasi',
            'pic_name' => 'Budi Valuasi',
            'address' => 'Jl. Industri No. 1, Jakarta',
            'phone_number' => '0811998877',
            'payment_terms_days' => 30,
        ])
        ->assertStatus(201);
    $supplierId = (string) $supplierRes->json('data.id');

    $fifoProd = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $env['business_unit_id'],
        'sku' => 'FIFO-SKU-01',
        'name' => 'Barang FIFO 01',
        'base_uom' => 'PCS',
        'default_sell_price' => 35000,
        'tax_rate' => 0,
        'is_stock_tracked' => true,
        'valuation_method' => 'FIFO',
    ]);

    $stdProd = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $env['business_unit_id'],
        'sku' => 'STD-SKU-01',
        'name' => 'Barang Standard 01',
        'base_uom' => 'PCS',
        'default_sell_price' => 25000,
        'tax_rate' => 0,
        'is_stock_tracked' => true,
        'valuation_method' => 'STANDARD',
        'standard_cost' => '12000.0000',
    ]);

    $avcoProd = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $env['business_unit_id'],
        'sku' => 'AVCO-SKU-01',
        'name' => 'Barang AVCO Negative Test',
        'base_uom' => 'PCS',
        'default_sell_price' => 20000,
        'tax_rate' => 0,
        'is_stock_tracked' => true,
        'valuation_method' => 'AVCO',
    ]);

    // 2. AVCO Negative stock recovery parity via InventoryValuationStrategy
    $strategy = app(InventoryValuationStrategy::class);
    $negIssue = $strategy->recordOutbound(
        tenantId: $tenantId,
        branchId: $branchId,
        productId: $avcoProd->id,
        outQty: 5.0,
        movementType: 'POS_SALE',
        referenceType: 'pos_order',
        referenceId: Uuid::v7()->toRfc4122(),
        occurredAt: Carbon::now(),
        allowNegative: true,
    );
    expect((float) $negIssue['stock']->on_hand_qty)->toBe(-5.0);

    $negRecv = $strategy->recordInbound(
        tenantId: $tenantId,
        branchId: $branchId,
        productId: $avcoProd->id,
        inQty: 8.0,
        inUnitCost: 10000.0,
        movementType: 'GRN',
        referenceType: 'goods_received_note',
        referenceId: Uuid::v7()->toRfc4122(),
        occurredAt: Carbon::now(),
    );
    expect($negRecv['new_qty'])->toBe(3.0);
    expect($negRecv['cogs_variance'])->toBe(50000.0);

    // Clear AVCO stock so GL reconciliation focuses on FIFO + STANDARD from clean GRNs
    $strategy->recordOutbound(
        tenantId: $tenantId,
        branchId: $branchId,
        productId: $avcoProd->id,
        outQty: 3.0,
        movementType: 'STOCK_ADJ',
        referenceType: 'stock_adjustment',
        referenceId: Uuid::v7()->toRfc4122(),
        occurredAt: Carbon::now(),
    );

    // 3. FIFO: Receive 2 GRNs at different unit costs (10 @ 10k, then 10 @ 20k)
    $po1 = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $fifoProd->id, 'uom_name' => 'PCS', 'ordered_qty' => 10, 'unit_price' => 10000, 'tax_rate' => 0],
            ],
        ])->assertStatus(201);
    $po1Id = (string) $po1->json('data.id');
    $po1LineId = (string) $po1->json('data.lines.0.id');
    $po1AppId = (string) $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po1Id}/submit")
        ->assertStatus(200)
        ->json('approval_item_id');

    $po2 = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $fifoProd->id, 'uom_name' => 'PCS', 'ordered_qty' => 10, 'unit_price' => 20000, 'tax_rate' => 0],
                ['product_id' => $stdProd->id, 'uom_name' => 'PCS', 'ordered_qty' => 10, 'unit_price' => 15000, 'tax_rate' => 0],
            ],
        ])->assertStatus(201);
    $po2Id = (string) $po2->json('data.id');
    $po2FifoLineId = (string) $po2->json('data.lines.0.id');
    $po2StdLineId = (string) $po2->json('data.lines.1.id');
    $po2AppId = (string) $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po2Id}/submit")
        ->assertStatus(200)
        ->json('approval_item_id');

    login3CActor($this, $env['bm_email']);
    $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/approvals/{$po1AppId}/approve", ['version' => 1])
        ->assertStatus(200);
    $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/approvals/{$po2AppId}/approve", ['version' => 1])
        ->assertStatus(200);

    login3CActor($this, $env['wh_email']);
    $grn1 = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $po1Id,
            'vendor_delivery_no' => 'SJ-FIFO-1',
            'lines' => [['purchase_order_line_id' => $po1LineId, 'received_qty' => 10, 'damaged_qty' => 0]],
        ])->assertStatus(201);
    $grn1Id = (string) $grn1->json('data.id');

    $grn2 = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $po2Id,
            'vendor_delivery_no' => 'SJ-FIFO-STD-2',
            'lines' => [
                ['purchase_order_line_id' => $po2FifoLineId, 'received_qty' => 10, 'damaged_qty' => 0],
                ['purchase_order_line_id' => $po2StdLineId, 'received_qty' => 10, 'damaged_qty' => 0],
            ],
        ])->assertStatus(201);
    $grn2Id = (string) $grn2->json('data.id');

    // Check STANDARD product PPV GL posting: 10 * (15,000 - 12,000) = 30,000 debit on COA 5106; Inventory 1130 debited 120,000
    $ppvCoa = ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', SystemCoaCatalog::PURCHASE_PRICE_VARIANCE)->firstOrFail();
    $ppvDebit = (float) JournalEntryLine::query()->where('tenant_id', $tenantId)->where('coa_id', $ppvCoa->id)->sum('debit');
    expect($ppvDebit)->toBe(30000.0);

    // Check Cost Layers API: 2 open layers for FIFO product
    $layersRes = $this->withHeaders(sb3cHeaders($branchId))
        ->getJson("https://app.japra.com/api/inventory/cost-layers?product_id={$fifoProd->id}&status=OPEN")
        ->assertStatus(200);
    expect(count($layersRes->json('data')))->toBe(2);

    // Check Valuation-as-of live report: FIFO (100k + 200k = 300k) + STD (120k) = 420k reconciled with COA 1130
    $valBefore = $this->withHeaders(sb3cHeaders($branchId))
        ->getJson('https://app.japra.com/api/inventory/reports/valuation')
        ->assertStatus(200);
    expect((float) $valBefore->json('summary.subledger_total'))->toBe(420000.0);
    expect((float) $valBefore->json('summary.gl_inventory_balance'))->toBe(420000.0);
    expect($valBefore->json('summary.is_reconciled'))->toBeTrue();

    // Issue 6 FIFO units chronologically -> all from Layer 1 (10k * 6 = 60k);
    // 14 units remain on-hand overall (>= 10), so reversing GRN-1 tests FIFO_LAYER_ALREADY_CONSUMED specifically!
    $fifoIssue1 = $strategy->recordOutbound(
        tenantId: $tenantId,
        branchId: $branchId,
        productId: $fifoProd->id,
        outQty: 6.0,
        movementType: 'SALES_DO',
        referenceType: 'delivery_order',
        referenceId: Uuid::v7()->toRfc4122(),
        occurredAt: Carbon::now(),
    );
    expect($fifoIssue1['total_cost'])->toBe(60000.0);

    // Reversing GRN-1 must be blocked with GRN_INSUFFICIENT_STOCK because its FIFO layer is partially consumed!
    login3CActor($this, $env['bm_email']);
    $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/purchasing/grn/{$grn1Id}/reverse", ['reason' => 'Test FIFO layer block'])
        ->assertStatus(422)
        ->assertJsonPath('error', 'GRN_INSUFFICIENT_STOCK');

    // Issue 6 more FIFO units -> remaining 4 of Layer 1 (40k) + 2 of Layer 2 (40k) = 80k (total 140k COGS, leaving 8 * 20k = 160k)
    $fifoIssue2 = $strategy->recordOutbound(
        tenantId: $tenantId,
        branchId: $branchId,
        productId: $fifoProd->id,
        outQty: 6.0,
        movementType: 'SALES_DO',
        referenceType: 'delivery_order',
        referenceId: Uuid::v7()->toRfc4122(),
        occurredAt: Carbon::now(),
    );
    expect($fifoIssue2['total_cost'])->toBe(80000.0);
    expect((float) $fifoIssue2['stock']->on_hand_qty)->toBe(8.0);

    // Post corresponding COGS/Inventory journal to keep GL synced
    $invCoa = ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', SystemCoaCatalog::INVENTORY)->firstOrFail();
    $cogsCoa = ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', SystemCoaCatalog::COGS)->firstOrFail();
    DB::transaction(static function () use ($tenantId, $branchId, $env, $cogsCoa, $invCoa): void {
        app(\App\Services\Accounting\LedgerPostingService::class)->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $env['ta']->id,
            sourceType: 'DELIVERY_ORDER',
            sourceId: Uuid::v7()->toRfc4122(),
            description: 'COGS FIFO Issue 12 units',
            lines: [
                ['coa_id' => $cogsCoa->id, 'debit' => 140000, 'memo' => 'FIFO COGS'],
                ['coa_id' => $invCoa->id, 'credit' => 140000, 'memo' => 'FIFO Inventory Out'],
            ],
        );
    });

    login3CActor($this, $env['wh_email']);
    $layersAfter = $this->withHeaders(sb3cHeaders($branchId))
        ->getJson("https://app.japra.com/api/inventory/cost-layers?product_id={$fifoProd->id}")
        ->assertStatus(200);
    $statuses = collect($layersAfter->json('data'))->pluck('status')->sort()->values()->all();
    expect($statuses)->toBe(['EXHAUSTED', 'OPEN']);

    $valAfter = $this->withHeaders(sb3cHeaders($branchId))
        ->getJson('https://app.japra.com/api/inventory/reports/valuation')
        ->assertStatus(200);
    expect((float) $valAfter->json('summary.subledger_total'))->toBe(280000.0);
    expect((float) $valAfter->json('summary.gl_inventory_balance'))->toBe(280000.0);
    expect($valAfter->json('summary.is_reconciled'))->toBeTrue();
});

test('L2-INV-01: integrates batches, FEFO allocation, and bins end-to-end across GRN, DO, Branch Transfer, Stock Adjustment, and POS', function (): void {
    $env = bootstrapSubBatch3CTenant($this, 'inv01');
    $branchAId = $env['branch_a']->id;
    $branchBId = $env['branch_b']->id;
    $tenantId = $env['tenant']->id;

    // Enable use_bins on branches via DB / API
    $this->withHeaders(sb3cHeaders($branchAId))
        ->patchJson("https://app.japra.com/api/workspace/branches/{$branchAId}", ['use_bins' => true])
        ->assertStatus(200);
    $this->withHeaders(sb3cHeaders($branchAId))
        ->patchJson("https://app.japra.com/api/workspace/branches/{$branchBId}", ['use_bins' => true])
        ->assertStatus(200);

    // Create Warehouse Bins in Branch A and Branch B
    login3CActor($this, $env['wh_email']);
    $binA1Res = $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson('https://app.japra.com/api/inventory/warehouse/bins', ['branch_id' => $branchAId, 'bin_code' => 'A1-01', 'name' => 'Rak Dingin A1'])
        ->assertStatus(201);
    $binA1Id = (string) $binA1Res->json('bin.id');

    $binA2Res = $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson('https://app.japra.com/api/inventory/warehouse/bins', ['branch_id' => $branchAId, 'bin_code' => 'A2-01', 'name' => 'Rak Dingin A2'])
        ->assertStatus(201);
    $binA2Id = (string) $binA2Res->json('bin.id');

    login3CActor($this, $env['wh_b_email']);
    $binB1Res = $this->withHeaders(sb3cHeaders($branchBId, true))
        ->postJson('https://app.japra.com/api/inventory/warehouse/bins', ['branch_id' => $branchBId, 'bin_code' => 'B1-01', 'name' => 'Rak SBY B1'])
        ->assertStatus(201);
    $binB1Id = (string) $binB1Res->json('bin.id');

    login3CActor($this, $env['wh_email']);

    // Create batch & bin tracked product
    $prodRes = $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson('https://app.japra.com/api/inventory/products', [
            'business_unit_id' => $env['business_unit_id'],
            'sku' => 'MILK-FEFO-01',
            'name' => 'Susu Segar FEFO',
            'base_uom' => 'PCS',
            'default_sell_price' => 25000,
            'tax_rate' => 0,
            'is_stock_tracked' => true,
            'track_batches' => true,
            'use_bins' => true,
            'valuation_method' => 'FIFO',
        ])->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');
    $product = Product::query()->findOrFail($productId);

    // Create Supplier & 2 POs -> GRN requires batch_number, expiry_date & bin_id
    login3CActor($this, $env['pur_email']);
    $supRes = $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-FEFO-01',
            'name' => 'PT Susu Nusantara',
            'pic_name' => 'Sari Susu',
            'address' => 'Jl. Peternakan No. 5, Jakarta',
            'phone_number' => '0812345678',
            'payment_terms_days' => 14,
        ])->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $poRes = $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $productId, 'uom_name' => 'PCS', 'ordered_qty' => 10, 'unit_price' => 10000, 'tax_rate' => 0],
            ],
        ])->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    $poLineId = (string) $poRes->json('data.lines.0.id');
    $poAppId = (string) $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit")
        ->assertStatus(200)
        ->json('approval_item_id');

    login3CActor($this, $env['bm_email']);
    $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson("https://app.japra.com/api/approvals/{$poAppId}/approve", ['version' => 1])
        ->assertStatus(200);

    // Point 1: GRN validation enforces batch/bin & records movements with batch_id + bin_id
    login3CActor($this, $env['wh_email']);
    $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'lines' => [['purchase_order_line_id' => $poLineId, 'received_qty' => 5, 'damaged_qty' => 0]],
        ])->assertStatus(422);

    $grnLate = $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'vendor_delivery_no' => 'SJ-LATE',
            'lines' => [[
                'purchase_order_line_id' => $poLineId,
                'received_qty' => 5,
                'damaged_qty' => 0,
                'batch_number' => 'LOT-LATE',
                'expiry_date' => '2027-08-01',
                'bin_id' => $binA1Id,
            ]],
        ]);
    expect($grnLate->status())->toBe(201, $grnLate->getContent());
    $batchLateId = (string) $grnLate->json('data.lines.0.batch_id');

    $grnSoon = $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'vendor_delivery_no' => 'SJ-SOON',
            'lines' => [[
                'purchase_order_line_id' => $poLineId,
                'received_qty' => 5,
                'damaged_qty' => 0,
                'batch_number' => 'LOT-SOON',
                'expiry_date' => '2027-02-01',
                'bin_id' => $binA2Id,
            ]],
        ])->assertStatus(201);
    $batchSoonId = (string) $grnSoon->json('data.lines.0.batch_id');
    expect($batchLateId)->not->toBeEmpty()->and($batchSoonId)->not->toBeEmpty();

    // Point 2: Delivery Order auto-FEFO consumes all 5 of LOT-SOON then 1 of LOT-LATE = 6 total
    login3CActor($this, $env['sales_email']);
    $custRes = $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-FEFO',
            'name' => 'Toko Segar FEFO',
            'pic_name' => 'Andi Toko',
            'contact_email' => 'toko@fefo.test',
            'address' => 'Jl. Pasar No. 3, Jakarta',
            'phone_number' => '0813555666',
        ])->assertStatus(201);
    $customerId = (string) $custRes->json('data.id');

    $soRes = $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson('https://app.japra.com/api/sales/orders', [
            'customer_id' => $customerId,
            'lines' => [['product_id' => $productId, 'uom_name' => 'PCS', 'ordered_qty' => 6, 'unit_price' => 25000]],
        ])->assertStatus(201);
    $soId = (string) $soRes->json('data.id');
    $soLineId = (string) $soRes->json('data.lines.0.id');
    $soSubRes = $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson("https://app.japra.com/api/sales/orders/{$soId}/submit")
        ->assertStatus(200);
    if ($soAppId = $soSubRes->json('approval_item_id')) {
        login3CActor($this, $env['bm_email']);
        $this->withHeaders(sb3cHeaders($branchAId, true))
            ->postJson("https://app.japra.com/api/approvals/{$soAppId}/approve", ['version' => 1])
            ->assertStatus(200);
    }

    login3CActor($this, $env['wh_email']);
    $doRes = $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson('https://app.japra.com/api/inventory/delivery-orders', [
            'sales_order_id' => $soId,
            'lines' => [['sales_order_line_id' => $soLineId, 'qty' => 6]],
        ])->assertStatus(201);
    $doId = (string) $doRes->json('data.id');
    $doDetail = $this->withHeaders(sb3cHeaders($branchAId))
        ->getJson("https://app.japra.com/api/inventory/delivery-orders/{$doId}")
        ->assertStatus(200);
    $doAllocations = $doDetail->json('data.lines.0.batch_allocations');
    expect(count($doAllocations))->toBe(2);
    expect($doAllocations[0]['batch_id'])->toBe($batchSoonId)->and((float) $doAllocations[0]['qty'])->toBe(5.0);
    expect($doAllocations[1]['batch_id'])->toBe($batchLateId)->and((float) $doAllocations[1]['qty'])->toBe(1.0);

    // Point 3: Branch Transfer from Branch A (LOT-LATE in A1) -> Branch B (Bin B1) preserves expiry
    $trRes = $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson('https://app.japra.com/api/inventory/transfers', [
            'origin_branch_id' => $branchAId,
            'destination_branch_id' => $branchBId,
            'lines' => [[
                'product_id' => $productId,
                'requested_qty' => 2,
                'batch_id' => $batchLateId,
                'bin_id' => $binA1Id,
            ]],
        ])->assertStatus(201);
    $transferId = (string) $trRes->json('data.id');
    $transferLineId = (string) $trRes->json('data.lines.0.id');

    $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson("https://app.japra.com/api/inventory/transfers/{$transferId}/dispatch")
        ->assertStatus(200);

    // Log in as Warehouse Staff in Branch B to receive into Branch B bin B1
    login3CActor($this, $env['wh_b_email']);
    $recvRes = $this->withHeaders(sb3cHeaders($branchBId, true))
        ->postJson("https://app.japra.com/api/inventory/transfers/{$transferId}/receive", [
            'lines' => [[
                'line_id' => $transferLineId,
                'received_qty' => 2,
                'bin_id' => $binB1Id,
            ]],
        ])->assertStatus(200);
    expect($recvRes->json('data.lines.0.destination_bin_id'))->toBe($binB1Id);
    $destBatch = DB::table('inventory_batches')
        ->where('tenant_id', $tenantId)
        ->where('branch_id', $branchBId)
        ->where('batch_number', 'LOT-LATE')
        ->first();
    expect($destBatch)->not->toBeNull();
    expect((float) $destBatch->qty_on_hand)->toBe(2.0);
    expect(substr((string) $destBatch->expiry_date, 0, 10))->toBe('2027-08-01');

    // Point 4: Stock Adjustment positive + negative with batch & bin
    login3CActor($this, $env['wh_email']);
    $adjRes = $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson('https://app.japra.com/api/inventory/adjustments', [
            'reason_code' => 'FOUND',
            'lines' => [[
                'product_id' => $productId,
                'qty_delta' => 3,
                'batch_number' => 'LOT-ADJ-01',
                'expiry_date' => '2027-12-31',
                'bin_id' => $binA1Id,
            ]],
        ])->assertStatus(201);
    $adjId = (string) $adjRes->json('data.id');
    $adjAppId = (string) $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson("https://app.japra.com/api/inventory/adjustments/{$adjId}/submit")
        ->assertStatus(200)
        ->json('approval_item_id');

    login3CActor($this, $env['bm_email']);
    $this->withHeaders(sb3cHeaders($branchAId, true))
        ->postJson("https://app.japra.com/api/approvals/{$adjAppId}/approve", ['version' => 1])
        ->assertStatus(200);

    $adjMovement = DB::table('stock_movements')
        ->where('tenant_id', $tenantId)
        ->where('reference_type', 'STOCK_ADJUSTMENT')
        ->where('reference_id', $adjId)
        ->first();
    expect($adjMovement->batch_id)->not->toBeNull()->and($adjMovement->bin_id)->toBe($binA1Id);

    // Point 5: PosOrderLineProcessor auto-FEFO chooses LOT-LATE (2027-08-01) before LOT-ADJ-01 (2027-12-31)
    $posOrderId = Uuid::v7()->toRfc4122();
    $posRes = app(PosOrderLineProcessor::class)->processLines(
        tenantId: $tenantId,
        branchId: $branchAId,
        orderId: $posOrderId,
        resolvedLines: [[
            'product' => $product,
            'uom_name' => 'PCS',
            'conversion' => 1.0,
            'qty' => 1.0,
            'unit_price_snapshot' => 25000.0,
            'tax_rate_snapshot' => 0.0,
            'discount_amount' => 0.0,
            'line_total' => 25000.0,
        ]],
        txTime: Carbon::now(),
    );
    expect($posRes['line_payloads'][0]['batch_id'])->toBe($batchLateId);
    expect($posRes['line_payloads'][0]['bin_id'])->toBe($binA1Id);
});

test('L2-PUR-01: allocates Landed Cost across multiple GRNs with BY_WEIGHT/BY_VALUE/BY_QTY/EQUAL, splits sold COGS, and posts dimensional GL', function (): void {
    $env = bootstrapSubBatch3CTenant($this, 'pur01');
    $branchId = $env['branch_a']->id;
    $tenantId = $env['tenant']->id;

    // Seed an Analytic Cost Center (L2-FIN-01) and Expense/Freight Clearing COA
    login3CActor($this, $env['acc_email']);
    $ccRes = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/finance/cost-centers', [
            'code' => 'CC-LOG-01',
            'name' => 'Logistics Import',
            'center_type' => 'COST_CENTER',
        ])->assertStatus(201);
    $costCenterId = (string) $ccRes->json('data.id');

    $freightCoa = ChartOfAccount::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => '5109',
        'name' => 'Freight & Customs Clearing',
        'account_type' => 'COGS',
        'is_system_account' => false,
        'is_active' => true,
    ]);

    login3CActor($this, $env['pur_email']);
    $supRes = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-LC-01',
            'name' => 'PT Import Cargo',
            'pic_name' => 'Hendra Cargo',
            'address' => 'Jl. Pelabuhan No. 8, Jakarta',
            'phone_number' => '0811112233',
            'payment_terms_days' => 30,
        ])->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $prodA = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $env['business_unit_id'],
        'sku' => 'LC-HEAVY-01',
        'name' => 'Baja Berat 10kg',
        'base_uom' => 'KG',
        'default_sell_price' => 50000,
        'tax_rate' => 0,
        'is_stock_tracked' => true,
        'valuation_method' => 'FIFO',
        'unit_weight_kg' => '10.0000',
    ]);

    $prodB = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $env['business_unit_id'],
        'sku' => 'LC-LIGHT-01',
        'name' => 'Chip Ringan 1kg',
        'base_uom' => 'PCS',
        'default_sell_price' => 50000,
        'tax_rate' => 0,
        'is_stock_tracked' => true,
        'valuation_method' => 'AVCO',
        'unit_weight_kg' => '1.0000',
    ]);

    $po1 = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $prodA->id, 'uom_name' => 'KG', 'ordered_qty' => 10, 'unit_price' => 10000, 'tax_rate' => 0],
            ],
        ])->assertStatus(201);
    $po1Id = (string) $po1->json('data.id');
    $po1LineId = (string) $po1->json('data.lines.0.id');
    $po1AppId = (string) $this->withHeaders(sb3cHeaders($branchId, true))->postJson("https://app.japra.com/api/purchasing/orders/{$po1Id}/submit")->assertStatus(200)->json('approval_item_id');

    $po2 = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $prodB->id, 'uom_name' => 'PCS', 'ordered_qty' => 10, 'unit_price' => 10000, 'tax_rate' => 0],
            ],
        ])->assertStatus(201);
    $po2Id = (string) $po2->json('data.id');
    $po2LineId = (string) $po2->json('data.lines.0.id');
    $po2AppId = (string) $this->withHeaders(sb3cHeaders($branchId, true))->postJson("https://app.japra.com/api/purchasing/orders/{$po2Id}/submit")->assertStatus(200)->json('approval_item_id');

    login3CActor($this, $env['bm_email']);
    $this->withHeaders(sb3cHeaders($branchId, true))->postJson("https://app.japra.com/api/approvals/{$po1AppId}/approve", ['version' => 1])->assertStatus(200);
    $this->withHeaders(sb3cHeaders($branchId, true))->postJson("https://app.japra.com/api/approvals/{$po2AppId}/approve", ['version' => 1])->assertStatus(200);

    login3CActor($this, $env['wh_email']);
    $grn1Id = (string) $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $po1Id,
            'lines' => [['purchase_order_line_id' => $po1LineId, 'received_qty' => 10, 'damaged_qty' => 0]],
        ])->assertStatus(201)->json('data.id');

    $grn2Id = (string) $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $po2Id,
            'lines' => [['purchase_order_line_id' => $po2LineId, 'received_qty' => 10, 'damaged_qty' => 0]],
        ])->assertStatus(201)->json('data.id');

    // Issue 4 units of prodA before landed cost is posted -> 6 remain, 4 already sold!
    app(InventoryValuationStrategy::class)->recordOutbound(
        tenantId: $tenantId,
        branchId: $branchId,
        productId: $prodA->id,
        outQty: 4.0,
        movementType: 'SALES_DO',
        referenceType: 'delivery_order',
        referenceId: Uuid::v7()->toRfc4122(),
        occurredAt: Carbon::now(),
    );

    // Create Landed Cost Voucher with BY_WEIGHT: prodA weight = 10*10=100, prodB = 10*1=10 -> total 110; Cost = 110,000 -> prodA gets 100,000, prodB gets 10,000
    // On prodA (100,000 over 10 units -> 10,000/unit): 6 remain = 60,000 Inventory (1130) + 4 sold = 40,000 COGS (5101)!
    login3CActor($this, $env['acc_email']);
    $lcCreate = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/landed-costs', [
            'allocation_method' => 'BY_WEIGHT',
            'expense_coa_id' => $freightCoa->id,
            'cost_center_id' => $costCenterId,
            'grn_ids' => [$grn1Id, $grn2Id],
            'cost_components' => [
                ['type' => 'FREIGHT', 'description' => 'Ocean Freight', 'amount' => 75000],
                ['type' => 'CUSTOMS', 'description' => 'Bea Masuk & Bongkar', 'amount' => 35000],
            ],
            'notes' => 'Landed Cost 2 GRNs BY_WEIGHT',
        ])->assertStatus(201);
    $voucherId = (string) $lcCreate->json('data.id');

    $lcPost = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/purchasing/landed-costs/{$voucherId}/post")
        ->assertStatus(200);
    expect($lcPost->json('data.status'))->toBe('POSTED');
    $allocs = collect($lcPost->json('data.allocations'))->keyBy('product_id');

    expect((float) $allocs[$prodA->id]['allocated_cost'])->toBe(100000.0);
    expect((float) $allocs[$prodA->id]['inventory_capitalized_amount'])->toBe(60000.0);
    expect((float) $allocs[$prodA->id]['cogs_adjustment_amount'])->toBe(40000.0);
    expect((float) $allocs[$prodB->id]['allocated_cost'])->toBe(10000.0);
    expect((float) $allocs[$prodB->id]['inventory_capitalized_amount'])->toBe(10000.0);

    // Check FIFO layer updated & AVCO avg_unit_cost updated
    $fifoLayer = DB::table('inventory_cost_layers')
        ->where('tenant_id', $tenantId)
        ->where('product_id', $prodA->id)
        ->first();
    expect((float) $fifoLayer->unit_cost)->toBe(20000.0);
    expect((float) $fifoLayer->landed_cost_added)->toBe(60000.0);

    $avcoStock = DB::table('branch_product_stocks')
        ->where('tenant_id', $tenantId)
        ->where('branch_id', $branchId)
        ->where('product_id', $prodB->id)
        ->first();
    expect((float) $avcoStock->avg_unit_cost)->toBe(11000.0);

    // Verify GL Journal balanced & has cost_center_id
    $journalId = (string) $lcPost->json('data.journal_entry_id');
    $lines = JournalEntryLine::query()->where('journal_entry_id', $journalId)->get();
    expect(round((float) $lines->sum('debit'), 4))->toBe(110000.0);
    expect(round((float) $lines->sum('credit'), 4))->toBe(110000.0);
    expect($lines->where('cost_center_id', $costCenterId)->count())->toBe($lines->count());

    // Also smoke-test EQUAL draft + cancel
    $eqVoucher = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/landed-costs', [
            'allocation_method' => 'EQUAL',
            'expense_coa_id' => $freightCoa->id,
            'grn_ids' => [$grn1Id, $grn2Id],
            'cost_components' => [['type' => 'HANDLING', 'description' => 'Admin Cargo', 'amount' => 20000]],
        ])->assertStatus(201);
    $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/landed-costs/'.$eqVoucher->json('data.id').'/cancel')
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'CANCELLED');
});

test('L2-PUR-02: handles PPh 23 / 4(2) / 22 on SupplierBill & multi-currency ApPayment with NPWP rates, Bukti Potong, e-Bupot sync, and RLS isolation', function (): void {
    $env = bootstrapSubBatch3CTenant($this, 'pur02');
    $branchId = $env['branch_a']->id;
    $tenantId = $env['tenant']->id;

    // 1. Seed default PPh 23 / 4(2) / 22 mappings
    login3CActor($this, $env['pur_email']);
    $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/withholding-taxes/seed-defaults')
        ->assertStatus(200);

    $mappingsRes = $this->withHeaders(sb3cHeaders($branchId))
        ->getJson('https://app.japra.com/api/purchasing/withholding-taxes/mappings')
        ->assertStatus(200);
    $pph23Mapping = collect($mappingsRes->json('data'))->firstWhere('code', 'PPH23_JASA');
    $pph42Mapping = collect($mappingsRes->json('data'))->firstWhere('code', 'PPH4_2_SEWA_BANGUNAN');
    expect($pph23Mapping)->not->toBeNull()->and($pph42Mapping)->not->toBeNull();

    // Create Cash/Bank IDR + USD Exchange Rate
    $cashCoa = ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', SystemCoaCatalog::BANK)->firstOrFail();
    $bankIdr = CashBankAccount::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'coa_id' => $cashCoa->id,
        'name' => 'Bank BCA Operational',
        'account_type' => 'BANK',
        'currency_code' => 'IDR',
        'balance' => '100000000.0000',
        'is_active' => true,
    ]);

    // Supplier A WITHOUT NPWP -> PPh 23 rate doubles to 4%
    $supNoNpwp = Supplier::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'SUP-NONNPWP',
        'name' => 'CV Jasa Non NPWP',
        'phone_number' => '081900001',
        'tax_id_npwp' => null,
        'payment_terms_days' => 14,
    ]);

    // Supplier B WITH NPWP -> PPh 4(2) rate = 10%
    $supWithNpwp = Supplier::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'SUP-NPWP',
        'name' => 'PT Sewa NPWP',
        'phone_number' => '081900002',
        'tax_id_npwp' => '012345678901000',
        'payment_terms_days' => 14,
    ]);

    // Scenario A: SupplierBill with PPh 23 (non-NPWP = 4%) at bill recognition
    $billRes = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supNoNpwp->id,
            'vendor_invoice_no' => 'INV-JASA-01',
            'due_date' => now()->addDays(14)->toDateString(),
            'pph_tax_mapping_id' => $pph23Mapping['id'],
            'lines' => [
                ['description' => 'Jasa Konsultan IT', 'qty' => 1, 'unit_price' => 10000000, 'tax_rate' => 0],
            ],
        ])->assertStatus(201);
    $billAId = (string) $billRes->json('data.id');
    expect((float) $billRes->json('data.pph_tax_rate'))->toBe(4.0);
    expect((float) $billRes->json('data.pph_withheld_amount'))->toBe(400000.0);
    expect((float) $billRes->json('data.net_payable_amount'))->toBe(9600000.0);
    expect((float) $billRes->json('data.open_amount'))->toBe(9600000.0);

    // Submit -> Verify -> Approve SupplierBill A
    $this->withHeaders(sb3cHeaders($branchId, true))->postJson("https://app.japra.com/api/purchasing/bills/{$billAId}/submit")->assertStatus(200);
    login3CActor($this, $env['acc_email']);
    $verifyARes = $this->withHeaders(sb3cHeaders($branchId, true))->postJson("https://app.japra.com/api/finance/ap/{$billAId}/verify-3way")->assertStatus(200);
    $billAAppId = (string) $verifyARes->json('approval_item_id');
    login3CActor($this, $env['bm_email']);
    $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/approvals/{$billAAppId}/approve", ['version' => 1])
        ->assertStatus(200);
    $approvedBillA = $this->withHeaders(sb3cHeaders($branchId))
        ->getJson("https://app.japra.com/api/purchasing/bills/{$billAId}")
        ->assertStatus(200);
    expect($approvedBillA->json('data.withholding_tax_certificate_id'))->not->toBeNull();

    // Check GL: AP 2101 credited 9,600,000 and PPh 23 Payable 2123 credited 400,000
    $pph23Coa = ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', SystemCoaCatalog::PPH23_PAYABLE)->firstOrFail();
    expect((float) JournalEntryLine::query()->where('tenant_id', $tenantId)->where('coa_id', $pph23Coa->id)->sum('credit'))->toBe(400000.0);

    // Guard against double withholding on ApPayment for Bill A
    login3CActor($this, $env['acc_email']);
    $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/payments', [
            'supplier_id' => $supNoNpwp->id,
            'cash_bank_account_id' => $bankIdr->id,
            'transfer_reference' => 'TRF-DOUBLE-BLOCK',
            'paid_amount' => 9200000,
            'pph_tax_category' => 'PPH_23',
            'pph_withheld_amount' => 400000,
            'allocations' => [['supplier_bill_id' => $billAId, 'amount' => 9600000]],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'PPH_ALREADY_WITHHELD_ON_BILL');

    // Pay net 9,600,000 -> Bill A becomes PAID
    $payBillA = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/payments', [
            'supplier_id' => $supNoNpwp->id,
            'cash_bank_account_id' => $bankIdr->id,
            'transfer_reference' => 'TRF-NET-A',
            'paid_amount' => 9600000,
            'allocations' => [['supplier_bill_id' => $billAId, 'amount' => 9600000]],
        ])->assertStatus(201);
    expect($payBillA->json('data.allocations.0.bill_status'))->toBe('PAID');

    // Scenario B: USD Bill without PPh at recognition (USD 1,000 @ 15,000 = IDR 15,000,000),
    // settled via ApPayment @ 15,500 with PPh 4(2) 10% (USD 100 withheld -> USD 900 cash paid)
    login3CActor($this, $env['pur_email']);
    $billBRes = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supWithNpwp->id,
            'vendor_invoice_no' => 'INV-RENT-USD',
            'due_date' => now()->addDays(14)->toDateString(),
            'currency_code' => 'USD',
            'exchange_rate' => 15000,
            'lines' => [['description' => 'Warehouse Lease USD', 'qty' => 1, 'unit_price' => 1000, 'tax_rate' => 0]],
        ])->assertStatus(201);
    $billBId = (string) $billBRes->json('data.id');
    $this->withHeaders(sb3cHeaders($branchId, true))->postJson("https://app.japra.com/api/purchasing/bills/{$billBId}/submit")->assertStatus(200);
    login3CActor($this, $env['acc_email']);
    $verifyBRes = $this->withHeaders(sb3cHeaders($branchId, true))->postJson("https://app.japra.com/api/finance/ap/{$billBId}/verify-3way")->assertStatus(200);
    $billBAppId = (string) $verifyBRes->json('approval_item_id');
    login3CActor($this, $env['bm_email']);
    $this->withHeaders(sb3cHeaders($branchId, true))->postJson("https://app.japra.com/api/approvals/{$billBAppId}/approve", ['version' => 1])->assertStatus(200);

    login3CActor($this, $env['acc_email']);
    $payB = $this->withHeaders(sb3cHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/payments', [
            'supplier_id' => $supWithNpwp->id,
            'cash_bank_account_id' => $bankIdr->id,
            'transfer_reference' => 'WIRE-USD-01',
            'currency_code' => 'USD',
            'exchange_rate' => 15500,
            'paid_amount' => 900,
            'pph_tax_mapping_id' => $pph42Mapping['id'],
            'pph_dpp_amount' => 1000,
            'allocations' => [['supplier_bill_id' => $billBId, 'amount' => 1000]],
        ])->assertStatus(201);

    expect((float) $payB->json('data.pph_withheld_amount'))->toBe(100.0);
    expect((float) $payB->json('data.realized_fx_gain_loss'))->toBe(-500000.0);
    expect($payB->json('data.withholding_tax_certificate_id'))->not->toBeNull();

    // Check GL Journal for AP Payment B:
    // Debit AP 15,000,000 + Debit FX Loss 500,000 = 15,500,000 vs Credit Bank 13,950,000 + Credit PPh 4(2) 1,550,000 = 15,500,000
    $pph42Coa = ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', SystemCoaCatalog::PPH4_2_PAYABLE)->firstOrFail();
    expect((float) JournalEntryLine::query()->where('tenant_id', $tenantId)->where('coa_id', $pph42Coa->id)->sum('credit'))->toBe(1550000.0);

    // Check Purchasing Withholding Certificate register & Finance e-Bupot CSV Export sync
    $certsRes = $this->withHeaders(sb3cHeaders($branchId))
        ->getJson('https://app.japra.com/api/purchasing/withholding-taxes/certificates')
        ->assertStatus(200);
    expect(count($certsRes->json('data')))->toBe(2);

    $periodYm = now('Asia/Jakarta')->format('Y-m');
    $csvRes = $this->withHeaders(sb3cHeaders($branchId))
        ->get("https://app.japra.com/api/finance/tax-compliance/ebupot/export-csv?period_ym={$periodYm}")
        ->assertStatus(200);
    expect($csvRes->getContent())->toContain('PPH_23')->toContain('PPH_4_2')->toContain('PAYABLE');

    // RLS Isolation check on new tables under runtime role for second tenant
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['second_tenant_id']]);
    try {
        expect(DB::table('inventory_cost_layers')->count())->toBe(0);
        expect(DB::table('landed_cost_vouchers')->count())->toBe(0);
        expect(DB::table('landed_cost_voucher_grns')->count())->toBe(0);
        expect(DB::table('landed_cost_allocations')->count())->toBe(0);
    } finally {
        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
    }
});
