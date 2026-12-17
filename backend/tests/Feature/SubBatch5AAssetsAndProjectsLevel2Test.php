<?php

declare(strict_types=1);

use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Auth\TotpService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped yet.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

/**
 * Bootstraps an ACTIVE BUSINESS STRICT tenant with Purchasing, Projects, and Asset modules enabled
 * plus PURCHASING, WAREHOUSE_STAFF, ACCOUNTANT, PROJECT_STAFF, BRANCH_MANAGER users.
 *
 * @return array<string, string>
 */
function bootstrapSubBatch5AWorkspace(mixed $test, string $prefix = 'sb5a'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Tenant Admin '.$prefix,
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT '.$prefix.' Nusantara',
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = strtolower($prefix.'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT '.$prefix.' Nusantara',
            'display_name' => $prefix.' Nusantara',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Operasional Utama',
            'unit_type' => 'SERVICES',
        ]);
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
    $branchId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['PROJECTS', 'ASSET_MAINTENANCE'],
            'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'WAREHOUSE_STAFF', 'ACCOUNTANT', 'PROJECT_STAFF'],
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
            'auditor_email' => 'auditor@external.test',
            'auditor_email_status' => 'VERIFIED',
        ]);

    $totp = app(TotpService::class);
    $taMfaSecret = $totp->generateSecret();
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $taUserId)
        ->update([
            'is_mfa_enabled' => true,
            'mfa_secret' => $taMfaSecret,
        ]);

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $createMember = function (string $name, string $email, string $roleCode) use ($test, $roleIdsByCode, $branchId): string {
        $res = $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => $name,
                'credential_method' => 'EMAIL',
                'email' => $email,
                'branch_id' => $branchId,
                'role_ids' => [$roleIdsByCode[$roleCode]],
                'password' => 'StrongPass#2026',
            ]);
        $res->assertStatus(201);

        return (string) $res->json('member.id');
    };

    $purEmail = "{$prefix}.pur@example.test";
    $whEmail = "{$prefix}.wh@example.test";
    $bmEmail = "{$prefix}.bm@example.test";
    $accEmail = "{$prefix}.acc@example.test";
    $staffEmail = "{$prefix}.staff@example.test";

    $purId = $createMember('Purchasing A', $purEmail, 'PURCHASING');
    $whId = $createMember('Warehouse A', $whEmail, 'WAREHOUSE_STAFF');
    $bmId = $createMember('Branch Manager A', $bmEmail, 'BRANCH_MANAGER');
    $accId = $createMember('Accountant A', $accEmail, 'ACCOUNTANT');
    $staffId = $createMember('Project Staff A', $staffEmail, 'PROJECT_STAFF');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/coa?branch_id={$branchId}")
        ->assertStatus(200);

    return compact(
        'tenantId',
        'unitId',
        'branchId',
        'taUserId',
        'taMfaSecret',
        'taEmail',
        'purId',
        'purEmail',
        'whId',
        'whEmail',
        'bmId',
        'bmEmail',
        'accId',
        'accEmail',
        'staffId',
        'staffEmail',
    );
}

function loginSubBatch5AUser(mixed $test, string $email, ?string $mfaSecret = null): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    $res = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ]);
    $res->assertStatus(200);

    if ($res->json('status') === 'mfa_required' && $mfaSecret !== null) {
        $totp = app(TotpService::class);
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/mfa/verify', [
                'code' => $totp->generateCode($mfaSecret),
            ])
            ->assertStatus(200);
    }
}

it('supports Dual-Book PSAK 16 vs UU PPh Pasal 11 fiscal schedules, Declining Balance & Units-of-Production, RLS, and SPT Badan CSV export (L2-AST-01)', function (): void {
    $env = bootstrapSubBatch5AWorkspace($this, 'ast5a');
    $otherTenant = bootstrapSubBatch5AWorkspace($this, 'ast5b');

    loginSubBatch5AUser($this, $env['whEmail']);

    // 1. Reject FISCAL_DECLINING_BALANCE for Bangunan Permanen per UU PPh Pasal 11
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets', [
        'branch_id' => $env['branchId'],
        'name' => 'Gudang Permanen',
        'category' => 'FACILITY',
        'acquisition_date' => '2026-01-01',
        'acquisition_cost' => 100000000,
        'useful_life_months' => 240,
        'depreciation_method' => 'STRAIGHT_LINE',
        'fiscal_group' => 'BANGUNAN_PERMANEN',
        'fiscal_depreciation_method' => 'FISCAL_DECLINING_BALANCE',
    ])->assertStatus(422)
        ->assertJsonPath('error', 'FISCAL_DECLINING_NOT_ALLOWED_FOR_BUILDING');

    // 2. Register Asset A: Commercial STRAIGHT_LINE 60 months vs Fiscal KEL_1 DECLINING_BALANCE (4 yrs, 50%)
    // Also inject formula-injection payload in name to test CSV sanitization!
    $assetARes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets', [
        'branch_id' => $env['branchId'],
        'name' => '=CMD|Laptop Server KEL1',
        'category' => 'IT_HARDWARE',
        'acquisition_date' => '2026-01-01',
        'in_service_date' => '2026-01-01',
        'acquisition_cost' => 12000000,
        'salvage_value' => 0,
        'useful_life_months' => 60,
        'depreciation_method' => 'STRAIGHT_LINE',
        'fiscal_group' => 'KEL_1',
        'fiscal_depreciation_method' => 'FISCAL_DECLINING_BALANCE',
        'activate_immediately' => true,
        'funding_coa_code' => '1102',
    ]);
    $assetARes->assertStatus(201)
        ->assertJsonPath('asset.depreciation_method', 'STRAIGHT_LINE')
        ->assertJsonPath('asset.fiscal_group', 'KEL_1')
        ->assertJsonPath('asset.fiscal_depreciation_method', 'FISCAL_DECLINING_BALANCE')
        ->assertJsonPath('asset.fiscal_useful_life_years', 4);

    $assetAId = (string) $assetARes->json('asset.id');

    // Verify UU PPh Pasal 11 Declining Balance math for 4-year KEL_1 acquired Jan 2026:
    // Year 1 (2026): 12,000,000 * 50% = 6,000,000 (closing NBV 6,000,000)
    // Year 2 (2027):  6,000,000 * 50% = 3,000,000 (closing NBV 3,000,000)
    // Year 3 (2028):  3,000,000 * 50% = 1,500,000 (closing NBV 1,500,000)
    // Year 4 (2029): final year -> full remaining NBV depreciated = 1,500,000 (closing NBV 0)
    $dualBookRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/assets/{$assetAId}/dual-book");
    $dualBookRes->assertStatus(200);
    $rows = $dualBookRes->json('rows');
    expect($rows)->toHaveCount(5) // 4 fiscal years (2026-2029) + 5th commercial year (2030)
        ->and((float) $rows[0]['fiscal_depreciation_amount'])->toBe(6000000.0)
        ->and((float) $rows[1]['fiscal_depreciation_amount'])->toBe(3000000.0)
        ->and((float) $rows[2]['fiscal_depreciation_amount'])->toBe(1500000.0)
        ->and((float) $rows[3]['fiscal_depreciation_amount'])->toBe(1500000.0)
        ->and((float) $rows[3]['closing_fiscal_nbv'])->toBe(0.0)
        ->and((float) $dualBookRes->json('summary.total_fiscal_depreciation'))->toBe(12000000.0)
        ->and((float) $dualBookRes->json('summary.total_commercial_projected'))->toBe(12000000.0);

    // 3. Register Asset B (Commercial DECLINING_BALANCE) & Asset C (Commercial UNITS_OF_PRODUCTION)
    $assetBRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets', [
        'branch_id' => $env['branchId'],
        'name' => 'Mesin CNC Presisi',
        'category' => 'MACHINERY',
        'acquisition_date' => '2026-01-01',
        'in_service_date' => '2026-01-01',
        'acquisition_cost' => 24000000,
        'salvage_value' => 0,
        'useful_life_months' => 48,
        'depreciation_method' => 'DECLINING_BALANCE',
        'fiscal_group' => 'KEL_2',
        'fiscal_depreciation_method' => 'FISCAL_STRAIGHT_LINE',
        'activate_immediately' => true,
        'funding_coa_code' => '1102',
    ]);
    $assetBRes->assertStatus(201);

    $assetCRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets', [
        'branch_id' => $env['branchId'],
        'name' => 'Generator Produksi 500kVA',
        'category' => 'MACHINERY',
        'acquisition_date' => '2026-01-01',
        'in_service_date' => '2026-01-01',
        'acquisition_cost' => 10000000,
        'salvage_value' => 0,
        'useful_life_months' => 60,
        'depreciation_method' => 'UNITS_OF_PRODUCTION',
        'total_units' => 1000,
        'activate_immediately' => true,
        'funding_coa_code' => '1102',
    ]);
    $assetCRes->assertStatus(201);
    $assetCId = (string) $assetCRes->json('asset.id');

    // 4. Accountant runs monthly depreciation with UoP units_by_asset for 2026-02
    // Asset A (SL): 12M / 60 = 200,000
    // Asset B (DDB): 24M * (2/48) = 1,000,000
    // Asset C (UoP): (10M / 1000) * 150 units = 1,500,000
    // Total = 2,700,000
    loginSubBatch5AUser($this, $env['accEmail']);
    $runRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets/depreciation/runs', [
        'branch_id' => $env['branchId'],
        'period_year_month' => '2026-02',
        'posting_date' => '2026-02-28',
        'verify_immediately' => true,
        'units_by_asset' => [
            $assetCId => 150,
        ],
    ]);
    $runRes->assertStatus(201)
        ->assertJsonPath('run.status', 'VERIFIED_POSTED')
        ->assertJsonPath('run.asset_count', 3)
        ->assertJsonPath('run.total_depreciation_amount', 2700000);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/assets/{$assetCId}")
        ->assertStatus(200)
        ->assertJsonPath('asset.units_produced_total', 150)
        ->assertJsonPath('asset.net_book_value', 8500000);

    // 5. Fiscal reconciliation report & CSV export (formula-injection safe)
    $reconRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/assets/fiscal/reconciliation?fiscal_year=2026');
    $reconRes->assertStatus(200)
        ->assertJsonPath('fiscal_year', 2026)
        ->assertJsonPath('summary.asset_count', 2);

    $csvRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/assets/fiscal/reconciliation/export?fiscal_year=2026');
    $csvRes->assertStatus(200);
    $csvBody = (string) $csvRes->getContent();
    expect($csvBody)->toContain("'=CMD|Laptop Server KEL1")
        ->and($csvBody)->toContain('REKAPITULASI KOREKSI FISKAL PENYUSUTAN');

    // 6. Verify PostgreSQL FORCE ROW LEVEL SECURITY on asset_fiscal_schedules
    $otherTenantCount = RlsAndSodTestHarness::runAsRole(
        'pgsql_write',
        $otherTenant['tenantId'],
        static fn ($conn): int => (int) $conn->table('asset_fiscal_schedules')->count(),
    );
    expect($otherTenantCount)->toBe(0);
});

it('auto-capitalizes ASSET_CAPEX lines from PO/GRN and SupplierBill into FixedAsset without duplicate GL posting (L2-AST-02)', function (): void {
    $env = bootstrapSubBatch5AWorkspace($this, 'capex5a');

    // Seed supplier & product
    loginSubBatch5AUser($this, $env['purEmail']);
    $supRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/purchasing/suppliers', [
        'code' => 'SUP-CAPEX-01',
        'name' => 'PT Vendor Mesin Industri',
        'pic_name' => 'Budi Santoso',
        'address' => 'Jl. Industri Raya No. 1, Cikarang',
        'payment_terms_days' => 30,
    ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    loginSubBatch5AUser($this, $env['whEmail']);
    $prodRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/inventory/products', [
        'sku' => 'CAPEX-FORKLIFT-01',
        'name' => 'Forklift Listrik 2.5 Ton',
        'base_uom' => 'Unit',
        'default_sell_price' => 150000000,
        'is_stock_tracked' => false,
    ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    // 1. Create PO with ASSET_CAPEX line (100,000,000 + 11% VAT = 111,000,000)
    loginSubBatch5AUser($this, $env['purEmail']);
    $poRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/purchasing/orders', [
        'branch_id' => $env['branchId'],
        'supplier_id' => $supplierId,
        'lines' => [
            [
                'product_id' => $productId,
                'line_category' => 'ASSET_CAPEX',
                'is_asset_capex' => true,
                'capex_asset_coa_code' => '1501',
                'ordered_qty' => 1,
                'unit_price' => 100000000,
                'tax_rate' => 0.11,
            ],
        ],
    ]);
    $poRes->assertStatus(201)
        ->assertJsonPath('data.lines.0.is_asset_capex', true)
        ->assertJsonPath('data.lines.0.line_category', 'ASSET_CAPEX');
    $poId = (string) $poRes->json('data.id');
    $poLineId = (string) $poRes->json('data.lines.0.id');

    $submitPo = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit");
    $submitPo->assertStatus(200);
    $poApprovalId = (string) $submitPo->json('approval_item_id');

    loginSubBatch5AUser($this, $env['taEmail'], $env['taMfaSecret']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/approvals/{$poApprovalId}/approve", [
        'version' => 1,
        'online_pin' => '739154',
    ])->assertStatus(200);

    // 2. Record GRN for CapEx PO -> MUST NOT increase inventory stock or debit 1130 Inventory!
    loginSubBatch5AUser($this, $env['whEmail']);
    $grnRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/purchasing/grn', [
        'purchase_order_id' => $poId,
        'vendor_delivery_no' => 'SJ-CAPEX-01',
        'lines' => [
            [
                'purchase_order_line_id' => $poLineId,
                'received_qty' => 1,
                'damaged_qty' => 0,
            ],
        ],
    ]);
    $grnRes->assertStatus(201);

    $stockOnHand = (float) DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $env['tenantId'])
        ->where('product_id', $productId)
        ->value('on_hand_qty');
    $movementRowsCount = DB::connection('pgsql_super_admin')->table('stock_movements')
        ->where('tenant_id', $env['tenantId'])
        ->where('product_id', $productId)
        ->count();
    expect($stockOnHand)->toBe(0.0)
        ->and($movementRowsCount)->toBe(0);

    // 3. Create & submit SupplierBill linked to PO (inherits ASSET_CAPEX)
    loginSubBatch5AUser($this, $env['purEmail']);
    $billRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/purchasing/bills', [
        'branch_id' => $env['branchId'],
        'supplier_id' => $supplierId,
        'purchase_order_id' => $poId,
        'due_date' => '2026-12-31',
        'is_vat_creditable' => true,
        'lines' => [
            [
                'purchase_order_line_id' => $poLineId,
                'product_id' => $productId,
                'description' => 'Forklift Listrik 2.5 Ton (CapEx)',
                'qty' => 1,
                'unit_price' => 100000000,
                'tax_rate' => 0.11,
            ],
        ],
    ]);
    $billRes->assertStatus(201)
        ->assertJsonPath('data.lines.0.is_asset_capex', true);
    $billId = (string) $billRes->json('data.id');
    $billLineId = (string) $billRes->json('data.lines.0.id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/purchasing/bills/{$billId}/submit")
        ->assertStatus(200);

    // 4. Accountant verifies 3-Way Match -> Branch Manager approves bill -> auto-creates FixedAsset draft
    loginSubBatch5AUser($this, $env['accEmail']);
    $verifyRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/finance/ap/{$billId}/verify-3way");
    $verifyRes->assertStatus(200);
    $billApprovalId = (string) $verifyRes->json('approval_item_id');

    loginSubBatch5AUser($this, $env['taEmail'], $env['taMfaSecret']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/approvals/{$billApprovalId}/approve", [
        'version' => 1,
        'online_pin' => '739154',
    ])->assertStatus(200);

    // Verify FixedAsset draft was auto-created and linked to supplier_bill_id + supplier_bill_line_id
    $billDetail = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/bills/{$billId}")
        ->assertStatus(200);
    expect($billDetail->json('data.capitalized_assets_count'))->toBe(1);
    $assetId = (string) $billDetail->json('data.capitalized_assets.0.id');

    loginSubBatch5AUser($this, $env['whEmail']);
    $assetDetail = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/assets/{$assetId}")
        ->assertStatus(200)
        ->assertJsonPath('asset.status', 'ASSET_REGISTERED')
        ->assertJsonPath('asset.supplier_bill_id', $billId)
        ->assertJsonPath('asset.supplier_bill_line_id', $billLineId)
        ->assertJsonPath('asset.acquisition_cost', 100000000);

    // 5. Idempotency check: 1-click capitalize endpoint creates 0 duplicates
    $capAgain = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/purchasing/bills/{$billId}/capitalize-assets");
    $capAgain->assertStatus(200)
        ->assertJsonPath('created_count', 0)
        ->assertJsonPath('existing_count', 1);

    // 6. Activate FixedAsset IN_SERVICE & verify NO duplicate ASSET_ACQUISITION GL entry was posted!
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/{$assetId}/activate", [
        'in_service_date' => '2026-12-17',
    ])->assertStatus(200)
        ->assertJsonPath('asset.status', 'IN_SERVICE');

    $duplicateAcqJournals = DB::connection('pgsql_super_admin')->table('journal_entries')
        ->where('tenant_id', $env['tenantId'])
        ->where('source_type', 'ASSET_ACQUISITION')
        ->count();
    expect($duplicateAcqJournals)->toBe(0);

    // Verify 1501 Fixed Asset GL net debit is exactly 100,000,000 (not 200,000,000!)
    $fixedAssetGlBalance = (float) DB::connection('pgsql_super_admin')->table('journal_entry_lines as jel')
        ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
        ->where('jel.tenant_id', $env['tenantId'])
        ->where('coa.code', SystemCoaCatalog::FIXED_ASSET)
        ->selectRaw('COALESCE(SUM(jel.debit - jel.credit), 0) AS bal')
        ->value('bal');
    expect($fixedAssetGlBalance)->toBe(100000000.0);
});

it('aggregates Project Monetary Cost Budget, Internal Labor Cost, PO/SupplierBill/ManualJournal direct costs, and Project P&L Margin (L2-PRJ-01)', function (): void {
    $env = bootstrapSubBatch5AWorkspace($this, 'prj5a');
    $otherTenant = bootstrapSubBatch5AWorkspace($this, 'prj5b');

    loginSubBatch5AUser($this, $env['bmEmail']);

    // Create customer & supplier
    $custRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/sales/customers', [
        'code' => 'CUST-PRJ-01',
        'name' => 'PT Klien Strategis',
        'pic_name' => 'Dewi Lestari',
        'contact_email' => 'klien@strategis.test',
        'phone_number' => '081234567890',
    ]);
    $custRes->assertStatus(201);
    $customerId = (string) $custRes->json('data.id');

    loginSubBatch5AUser($this, $env['purEmail']);
    $supRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/purchasing/suppliers', [
        'code' => 'SUP-PRJ-01',
        'name' => 'PT Subkon Digital',
        'pic_name' => 'Andi Wijaya',
        'address' => 'Jl. Sudirman No. 10, Jakarta',
        'payment_terms_days' => 30,
    ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    loginSubBatch5AUser($this, $env['whEmail']);
    $prodRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/inventory/products', [
        'sku' => 'PRJ-SVC-01',
        'name' => 'Jasa Lisensi Server Proyek',
        'base_uom' => 'Unit',
        'default_sell_price' => 5000000,
        'is_stock_tracked' => false,
    ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    // 1. Create Project with cost_budget_amount = 15,000,000, contract_value = 30,000,000, member cost_rate_per_hour = 150,000
    loginSubBatch5AUser($this, $env['bmEmail']);
    $prjRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/projects', [
        'branch_id' => $env['branchId'],
        'customer_id' => $customerId,
        'name' => 'Implementasi Cloud ERP 2026',
        'budget_hours' => 100,
        'cost_budget_amount' => 15000000,
        'contract_value' => 30000000,
        'default_hourly_rate' => 500000,
        'members' => [
            [
                'user_id' => $env['staffId'],
                'role_label' => 'SENIOR_CONSULTANT',
                'hourly_billing_rate' => 500000,
                'cost_rate_per_hour' => 150000,
            ],
        ],
        'milestones' => [
            [
                'milestone_code' => 'MS-01',
                'title' => 'Phase 1 Go-Live',
                'billing_amount' => 20000000,
                'progress_pct' => 100,
            ],
        ],
    ]);
    $prjRes->assertStatus(201)
        ->assertJsonPath('project.cost_budget_amount', 15000000)
        ->assertJsonPath('members.0.cost_rate_per_hour', 150000);
    $projectId = (string) $prjRes->json('project.id');
    $milestoneId = (string) $prjRes->json('milestones.0.id');

    // Cross-tenant project_id must be rejected on PO/Bill/ManualJournal
    loginSubBatch5AUser($this, $otherTenant['purEmail']);
    $otherSup = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/purchasing/suppliers', [
        'code' => 'SUP-OTHER-01',
        'name' => 'Other Supplier',
        'pic_name' => 'Other PIC',
        'address' => 'Jl. Other No. 1',
    ])->assertStatus(201);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/purchasing/bills', [
        'branch_id' => $otherTenant['branchId'],
        'supplier_id' => (string) $otherSup->json('data.id'),
        'project_id' => $projectId,
        'due_date' => '2026-12-31',
        'lines' => [
            ['description' => 'Cross tenant probe', 'qty' => 1, 'unit_price' => 100000],
        ],
    ])->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_PROJECT');

    // 2. Staff submits 10h timesheet -> BM approves -> Labor cost = 10 * 150,000 = 1,500,000
    loginSubBatch5AUser($this, $env['staffEmail']);
    $tsRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/projects/timesheets', [
        'project_id' => $projectId,
        'period_start' => '2026-12-01',
        'period_end' => '2026-12-07',
        'entries' => [
            [
                'milestone_id' => $milestoneId,
                'work_date' => '2026-12-02',
                'task_title' => 'Arsitektur Modul',
                'activity_notes' => 'Setup database dan integrasi',
                'hours' => 10,
                'is_billable' => true,
            ],
        ],
    ]);
    $tsRes->assertStatus(201);
    $tsId = (string) $tsRes->json('timesheet.id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/timesheets/{$tsId}/submit")
        ->assertStatus(200);

    loginSubBatch5AUser($this, $env['bmEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/timesheets/{$tsId}/decide", [
        'decision' => 'APPROVE',
    ])->assertStatus(200);

    // 3. Purchasing creates PO linked to project_id (committed = 5,000,000) & approves it
    loginSubBatch5AUser($this, $env['purEmail']);
    $poRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/purchasing/orders', [
        'branch_id' => $env['branchId'],
        'supplier_id' => $supplierId,
        'project_id' => $projectId,
        'lines' => [
            [
                'product_id' => $productId,
                'project_id' => $projectId,
                'line_category' => 'EXPENSE',
                'ordered_qty' => 1,
                'unit_price' => 5000000,
                'tax_rate' => 0.11,
            ],
        ],
    ]);
    $poRes->assertStatus(201)
        ->assertJsonPath('data.project_id', $projectId);
    $poId = (string) $poRes->json('data.id');

    $poSub = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit")
        ->assertStatus(200);

    loginSubBatch5AUser($this, $env['bmEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/approvals/'.((string) $poSub->json('approval_item_id')).'/approve', [
        'version' => 1,
    ])->assertStatus(200);

    // 4. Standalone Supplier Bill linked to project_id (posted cost = 4,000,000)
    loginSubBatch5AUser($this, $env['purEmail']);
    $billRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/purchasing/bills', [
        'branch_id' => $env['branchId'],
        'supplier_id' => $supplierId,
        'project_id' => $projectId,
        'due_date' => '2026-12-31',
        'is_vat_creditable' => true,
        'lines' => [
            [
                'project_id' => $projectId,
                'line_category' => 'EXPENSE',
                'description' => 'Biaya Cloud Hosting Proyek',
                'qty' => 1,
                'unit_price' => 4000000,
                'tax_rate' => 0.11,
            ],
        ],
    ]);
    $billRes->assertStatus(201);
    $billId = (string) $billRes->json('data.id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/purchasing/bills/{$billId}/submit")
        ->assertStatus(200);

    loginSubBatch5AUser($this, $env['accEmail']);
    $verifyBill = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/finance/ap/{$billId}/verify-3way")
        ->assertStatus(200);

    loginSubBatch5AUser($this, $env['bmEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/approvals/'.((string) $verifyBill->json('approval_item_id')).'/approve', [
        'version' => 1,
    ])->assertStatus(200);

    // 5. Manual Journal expense line tagged with project_id (amount = 2,500,000)
    loginSubBatch5AUser($this, $env['accEmail']);
    $mjRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/finance/journals', [
        'branch_id' => $env['branchId'],
        'posting_date' => '2026-12-10',
        'description' => 'Biaya Perjalanan Dinas Tim Proyek',
        'lines' => [
            ['coa_code' => SystemCoaCatalog::OPERATING_EXPENSE, 'debit' => 2500000, 'credit' => 0, 'project_id' => $projectId],
            ['coa_code' => SystemCoaCatalog::BANK, 'debit' => 0, 'credit' => 2500000],
        ],
    ]);
    $mjRes->assertStatus(201);
    $mjApprovalId = (string) $mjRes->json('approval_item_id');

    loginSubBatch5AUser($this, $env['bmEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/approvals/{$mjApprovalId}/approve", [
        'version' => 1,
    ])->assertStatus(200);

    // 6. Milestone deliverable -> billing request -> approval -> issue invoice (Revenue = 20,000,000)
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->post("https://app.japra.com/api/projects/{$projectId}/milestones/{$milestoneId}/deliverables", [
        'file' => UploadedFile::fake()->create('uat-signoff.pdf', 120, 'application/pdf'),
        'progress_pct' => 100,
    ])->assertStatus(200);

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/milestones/{$milestoneId}/request-billing", [
        'billing_amount' => 20000000,
        'billing_date' => '2026-12-12',
    ])->assertStatus(200);

    loginSubBatch5AUser($this, $env['taEmail'], $env['taMfaSecret']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/milestones/{$milestoneId}/decide-billing", [
        'decision' => 'APPROVE',
    ])->assertStatus(200);

    loginSubBatch5AUser($this, $env['accEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/milestones/{$milestoneId}/issue-invoice", [
        'customer_id' => $customerId,
        'invoice_date' => '2026-12-15',
        'tax_rate' => 0.11,
    ])->assertStatus(201);

    // 7. Verify Project Profitability (P&L) aggregation:
    // Revenue = 20,000,000
    // Internal Labor = 1,500,000
    // PO Committed = 5,000,000
    // Supplier Bill Posted = 4,000,000
    // Manual Journal Expense = 2,500,000
    // Total Actual Cost = 1,500,000 + 4,000,000 + 2,500,000 = 8,000,000
    // Budget Variance = 15,000,000 - 8,000,000 = 7,000,000
    // Net Profit = 20,000,000 - 8,000,000 = 12,000,000 (Margin = 60%)
    $pnlRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/projects/{$projectId}/profitability");
    $pnlRes->assertStatus(200)
        ->assertJsonPath('summary.recognized_revenue', 20000000)
        ->assertJsonPath('summary.internal_labor_cost', 1500000)
        ->assertJsonPath('summary.po_committed_cost', 5000000)
        ->assertJsonPath('summary.supplier_bill_cost', 4000000)
        ->assertJsonPath('summary.manual_journal_cost', 2500000)
        ->assertJsonPath('summary.total_actual_cost', 8000000)
        ->assertJsonPath('summary.budget_variance', 7000000)
        ->assertJsonPath('summary.net_profit', 12000000)
        ->assertJsonPath('summary.profit_margin_pct', 60);
});
