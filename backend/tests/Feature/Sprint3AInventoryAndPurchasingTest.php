<?php

declare(strict_types=1);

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
 * Bootstraps an active BUSINESS tenant with 2 branches and operational staff (Purchasing, Warehouse, Branch Manager).
 *
 * @return array{
 *   tenant_id: string,
 *   unit_id: string,
 *   branch_a_id: string,
 *   branch_b_id: string,
 *   ta_email: string,
 *   bm_email: string,
 *   purchasing_email: string,
 *   warehouse_a_email: string,
 *   warehouse_b_email: string
 * }
 */
function bootstrapSprint3AWorkspace(mixed $test, string $prefix = 's3a'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Tenant Admin '.$prefix,
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT '.$prefix.' Niaga',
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
            'legal_name' => 'PT '.$prefix.' Niaga',
            'display_name' => $prefix.' Niaga',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Retail Unit',
            'unit_type' => 'RETAIL',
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
    $branchAId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'WAREHOUSE_STAFF', 'ACCOUNTANT'],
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

    // Promote tenant to ACTIVE BUSINESS so STRICT SoD & multi-branch transfer rules apply cleanly
    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

    // Create second branch in the same Business Unit
    $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => $unitId,
            'name' => 'Cabang Bandung',
            'code' => 'BDG-02',
            'timezone' => 'Asia/Jakarta',
        ]);
    $branchBRes->assertStatus(201);
    $branchBId = (string) $branchBRes->json('branch.id');

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $createMember = function (string $name, string $email, string $roleCode, string $branchId) use ($test, $roleIdsByCode): void {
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
    };

    $bmEmail = "{$prefix}.bm@example.test";
    $purchasingEmail = "{$prefix}.po@example.test";
    $warehouseAEmail = "{$prefix}.wh.a@example.test";
    $warehouseBEmail = "{$prefix}.wh.b@example.test";

    $createMember('Branch Manager JKT', $bmEmail, 'BRANCH_MANAGER', $branchAId);
    $createMember('Purchasing JKT', $purchasingEmail, 'PURCHASING', $branchAId);
    $createMember('Warehouse JKT', $warehouseAEmail, 'WAREHOUSE_STAFF', $branchAId);
    $createMember('Warehouse BDG', $warehouseBEmail, 'WAREHOUSE_STAFF', $branchBId);

    return [
        'tenant_id' => $tenantId,
        'ta_user_id' => $taUserId,
        'unit_id' => $unitId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'ta_email' => $taEmail,
        'bm_email' => $bmEmail,
        'purchasing_email' => $purchasingEmail,
        'warehouse_a_email' => $warehouseAEmail,
        'warehouse_b_email' => $warehouseBEmail,
    ];
}

function loginAsEmail(mixed $test, string $email): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    $res = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ]);
    $res->assertStatus(200);
}

it('executes full PO -> Approval callback -> Anti-Self-GRN -> Over-Receive guard -> GRN PSAK 202 Moving Average + Negative Stock COGS Variance + Supplier Bill flow', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 'flow1');

    // 1. Warehouse creates product with multi-UoM + verifies Idempotency replay
    loginAsEmail($this, $env['warehouse_a_email']);
    $idemKey = Uuid::v7()->toRfc4122();
    $prodRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $idemKey])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'KOPI-GAYO-1KG',
            'name' => 'Biji Kopi Gayo 1Kg',
            'base_uom' => 'Pack',
            'default_sell_price' => 150000,
            'tax_rate' => 0.11,
            'min_reorder_level' => 5,
            'uoms' => [
                ['uom_name' => 'Box', 'conversion_to_base' => 10],
            ],
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    $replayRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $idemKey])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'KOPI-GAYO-1KG',
            'name' => 'Biji Kopi Gayo 1Kg',
            'base_uom' => 'Pack',
            'default_sell_price' => 150000,
        ]);
    $replayRes->assertStatus(201)->assertHeader('X-Idempotency-Replay', 'true');
    $this->flushHeaders();

    // Simulate negative stock (-4 packs @ Rp 40.000) to verify PSAK 202 negative-stock recovery + COGS Variance
    DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $env['tenant_id'])
        ->where('branch_id', $env['branch_a_id'])
        ->where('product_id', $productId)
        ->update(['on_hand_qty' => '-4.0000', 'avg_unit_cost' => '40000.0000']);

    // 2. Purchasing creates Supplier + changes bank account (routed to Approval Inbox!)
    loginAsEmail($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-GAYO',
            'name' => 'CV Gayo Roastery',
            'bank_code' => 'BCA',
            'bank_account_number' => '111222333',
            'bank_account_holder' => 'CV Gayo Roastery',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $bankChangeRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}", [
            'bank_account_number' => '999888777',
        ]);
    $bankChangeRes->assertStatus(200)
        ->assertJsonPath('bank_change_submitted', true)
        ->assertJsonPath('data.bank_change_status', 'PENDING_APPROVAL')
        ->assertJsonPath('data.bank_account_number', '111222333');

    // 3. Purchasing creates PO for 10 Packs @ Rp 50.000 and submits for approval
    $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 10, 'unit_price' => 50000, 'tax_rate' => 0.11],
            ],
        ]);
    $poRes->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    $poLineId = (string) $poRes->json('data.lines.0.id');

    $submitPo = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit");
    $submitPo->assertStatus(200)->assertJsonPath('data.status', 'PENDING_APPROVAL');
    $poApprovalId = (string) $submitPo->json('approval_item_id');

    // Warehouse cannot GRN an unapproved PO (422 PO_NOT_RECEIVABLE)
    loginAsEmail($this, $env['warehouse_a_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'lines' => [['purchase_order_line_id' => $poLineId, 'received_qty' => 5]],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'PO_NOT_RECEIVABLE');

    // 4. Branch Manager approves PO & Supplier Bank Change via Approval Inbox (verifying atomic callbacks!)
    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$poApprovalId}/approve", ['version' => 1])
        ->assertStatus(200);

    $bankApprovalId = (string) DB::connection('pgsql_super_admin')->table('approval_items')
        ->where('tenant_id', $env['tenant_id'])
        ->where('subject_type', 'SUPPLIER_BANK_CHANGE')
        ->value('id');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$bankApprovalId}/approve", ['version' => 1])
        ->assertStatus(200);

    expect(DB::connection('pgsql_super_admin')->table('purchase_orders')->where('id', $poId)->value('status'))
        ->toBe('APPROVED');
    expect(DB::connection('pgsql_super_admin')->table('suppliers')->where('id', $supplierId)->value('bank_account_number'))
        ->toBe('999888777');

    // 5. Anti-Self-GRN check: BM creates own PO, TA approves it, then BM attempts self-GRN -> 403 SOD_SELF_APPROVAL
    $bmPoRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [['product_id' => $productId, 'ordered_qty' => 2, 'unit_price' => 50000]],
        ]);
    $bmPoRes->assertStatus(201);
    $bmPoId = (string) $bmPoRes->json('data.id');
    $bmPoLineId = (string) $bmPoRes->json('data.lines.0.id');
    $bmPoSubmit = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$bmPoId}/submit");
    $bmPoSubmit->assertStatus(200);
    $bmApprovalId = (string) $bmPoSubmit->json('approval_item_id');

    $taUser = \App\Models\User::on('pgsql_super_admin')->withoutGlobalScopes()->findOrFail($env['ta_user_id']);
    $this->actingAs($taUser, 'web')
        ->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$bmApprovalId}/approve", ['version' => 1])
        ->assertStatus(200);

    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $bmPoId,
            'lines' => [['purchase_order_line_id' => $bmPoLineId, 'received_qty' => 2]],
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    // 6. Warehouse tests Over-Received Guard (11 > 10 -> 422), then records Partial GRN (6 good) + Final GRN (4 good)
    loginAsEmail($this, $env['warehouse_a_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'lines' => [['purchase_order_line_id' => $poLineId, 'received_qty' => 11]],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'GRN_OVER_RECEIVED_BLOCKED');

    // Partial GRN: 6 packs @ Rp 50.000 against old_qty = -4 @ Rp 40.000
    // Expected: recovered 4 -> COGS Variance = 4 * (50.000 - 40.000) = 40.000; new_qty = +2; new_avg = 50.000
    $grn1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'vendor_delivery_no' => 'SJ-001',
            'lines' => [['purchase_order_line_id' => $poLineId, 'received_qty' => 6, 'damaged_qty' => 0]],
        ]);
    $grn1->assertStatus(201);
    expect((float) $grn1->json('cogs_variance_total'))->toBe(40000.0);

    $stockAfterGrn1 = DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('branch_id', $env['branch_a_id'])
        ->where('product_id', $productId)
        ->first();
    expect((float) $stockAfterGrn1->on_hand_qty)->toBe(2.0);
    expect((float) $stockAfterGrn1->avg_unit_cost)->toBe(50000.0);
    expect(DB::connection('pgsql_super_admin')->table('purchase_orders')->where('id', $poId)->value('status'))
        ->toBe('PARTIALLY_RECEIVED');

    // Final GRN: remaining 4 packs
    $grn2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'vendor_delivery_no' => 'SJ-002',
            'lines' => [['purchase_order_line_id' => $poLineId, 'received_qty' => 4]],
        ]);
    $grn2->assertStatus(201);
    expect(DB::connection('pgsql_super_admin')->table('purchase_orders')->where('id', $poId)->value('status'))
        ->toBe('FULLY_RECEIVED');

    // 7. Purchasing creates Supplier Bill Draft and submits for Finance 3-Way Match Verification
    loginAsEmail($this, $env['purchasing_email']);
    $billRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'purchase_order_id' => $poId,
            'vendor_invoice_no' => 'INV-GAYO-01',
            'tax_invoice_no' => '010.001-26.00000001',
            'due_date' => now()->addDays(30)->toDateString(),
            'lines' => [['description' => 'Biji Kopi Gayo 1Kg', 'qty' => 10, 'unit_price' => 50000, 'tax_rate' => 0.11]],
        ]);
    $billRes->assertStatus(201);
    $billId = (string) $billRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$billId}/submit")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'PENDING_VERIFICATION');
});

it('handles Stock Opname approval GL posting, Period Lock 403 block, and Inter-Branch Transfer 0% markup Due To/Due From + Shortage Logistics Claim', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 'flow2');

    // Seed product with 20 units @ Rp 25.000 in Branch A
    loginAsEmail($this, $env['warehouse_a_email']);
    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'TEH-HIJAU-500G',
            'name' => 'Teh Hijau Premium 500g',
            'base_uom' => 'Pack',
            'default_sell_price' => 60000,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('branch_id', $env['branch_a_id'])
        ->where('product_id', $productId)
        ->update(['on_hand_qty' => '20.0000', 'avg_unit_cost' => '25000.0000']);

    // 1. Stock Opname: count 18 (variance -2 -> shrinkage Rp 50.000) -> submit -> BM approve
    $opStart = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/opnames', ['notes' => 'Monthly audit']);
    $opStart->assertStatus(201);
    $opnameId = (string) $opStart->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/opnames/{$opnameId}/lines", [
            'lines' => [['product_id' => $productId, 'counted_qty' => 18]],
        ])
        ->assertStatus(200);

    $opSubmit = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/opnames/{$opnameId}/submit");
    $opSubmit->assertStatus(200);
    $opApprovalId = (string) $opSubmit->json('approval_item_id');

    // Lock current accounting period -> approving opname must fail with 403 PERIOD_LOCKED and roll back!
    $ym = now()->format('Y-m');
    DB::connection('pgsql_super_admin')->table('accounting_periods')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'period_year_month' => $ym,
        'status' => 'LOCKED',
        'reopen_count' => 0,
    ]);

    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$opApprovalId}/approve", ['version' => 1])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'PERIOD_LOCKED');

    // Reopen period -> approve succeeds and adjusts stock to 18 + posts balanced GL
    DB::connection('pgsql_super_admin')->table('accounting_periods')
        ->where('tenant_id', $env['tenant_id'])
        ->where('branch_id', $env['branch_a_id'])
        ->where('period_year_month', $ym)
        ->update(['status' => 'OPEN']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$opApprovalId}/approve", ['version' => 1])
        ->assertStatus(200);

    $stockAfterOpname = (float) DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('branch_id', $env['branch_a_id'])
        ->where('product_id', $productId)
        ->value('on_hand_qty');
    expect($stockAfterOpname)->toBe(18.0);

    // 2. Branch Transfer: Branch A -> Branch B (10 units @ Rp 25.000, 0% markup)
    loginAsEmail($this, $env['warehouse_a_email']);
    $trfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/transfers', [
            'destination_branch_id' => $env['branch_b_id'],
            'transfer_scope' => 'INTERNAL_UNIT',
            'lines' => [['product_id' => $productId, 'requested_qty' => 10]],
        ]);
    $trfRes->assertStatus(201);
    $transferId = (string) $trfRes->json('data.id');
    $transferLineId = (string) $trfRes->json('data.lines.0.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/transfers/{$transferId}/dispatch")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'IN_TRANSIT');

    // Destination Warehouse B receives 8 of 10 with LOGISTICS_CLAIM shortage resolution
    loginAsEmail($this, $env['warehouse_b_email']);
    $receiveRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/transfers/{$transferId}/receive", [
            'shortage_resolution' => 'LOGISTICS_CLAIM',
            'lines' => [['line_id' => $transferLineId, 'received_qty' => 8]],
        ]);
    $receiveRes->assertStatus(200)
        ->assertJsonPath('data.status', 'RESOLVED')
        ->assertJsonPath('data.shortage_resolution', 'LOGISTICS_CLAIM');

    $stockB = DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('branch_id', $env['branch_b_id'])
        ->where('product_id', $productId)
        ->first();
    expect((float) $stockB->on_hand_qty)->toBe(8.0);
    expect((float) $stockB->avg_unit_cost)->toBe(25000.0);
    expect((float) $stockB->in_transit_qty)->toBe(0.0);

    // Verify Due From (1190) == Due To (2190) == Rp 250.000 (0% markup balanced elimination)
    $dueFromDebit = (float) DB::connection('pgsql_super_admin')->table('journal_entry_lines')
        ->join('chart_of_accounts', 'chart_of_accounts.id', '=', 'journal_entry_lines.coa_id')
        ->where('journal_entry_lines.tenant_id', $env['tenant_id'])
        ->where('chart_of_accounts.code', '1190')
        ->sum('debit');
    $dueToCredit = (float) DB::connection('pgsql_super_admin')->table('journal_entry_lines')
        ->join('chart_of_accounts', 'chart_of_accounts.id', '=', 'journal_entry_lines.coa_id')
        ->where('journal_entry_lines.tenant_id', $env['tenant_id'])
        ->where('chart_of_accounts.code', '2190')
        ->sum('credit');
    expect($dueFromDebit)->toBe(250000.0);
    expect($dueToCredit)->toBe(250000.0);
});
