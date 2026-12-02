<?php

declare(strict_types=1);

use App\Mail\PurchaseOrderMail;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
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
    $grn2Id = (string) $grn2->json('data.id');
    expect(DB::connection('pgsql_super_admin')->table('purchase_orders')->where('id', $poId)->value('status'))
        ->toBe('FULLY_RECEIVED');

    // Verify GRN detail trace loads full PO total & hides Create Bill CTA from Warehouse role (B-02, B-01, O-02)
    $grnShowRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/grn/{$grn2Id}");
    $grnShowRes->assertStatus(200)
        ->assertJsonPath('data.trace.progress_percent', 50)
        ->assertJsonPath('data.trace.steps.0.status', 'completed')
        ->assertJsonPath('data.trace.steps.0.status_label', 'Fully Received')
        ->assertJsonPath('data.trace.steps.1.status', 'completed')
        ->assertJsonPath('data.trace.steps.2.next_action', null);
    expect((string) $grnShowRes->json('data.trace.steps.0.metric_text'))->toContain('Rp 555.000');

    // 7. Purchasing creates Supplier Bill Draft and submits for Finance 3-Way Match Verification
    loginAsEmail($this, $env['purchasing_email']);

    // Verify Purchasing sees Create Bill CTA on FULLY_RECEIVED PO (B-01, O-02)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/orders/{$poId}")
        ->assertStatus(200)
        ->assertJsonPath('data.trace.steps.0.status', 'completed')
        ->assertJsonPath('data.trace.steps.1.status', 'completed')
        ->assertJsonPath('data.trace.steps.2.next_action.label', 'Create Bill');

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

    // Verify PO-linked Supplier Bill detail endpoint returns HTTP 200 with full standard trace (B-02, B-01)
    $billShowRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/bills/{$billId}");
    $billShowRes->assertStatus(200)
        ->assertJsonPath('data.trace.flow_variant', 'standard')
        ->assertJsonPath('data.trace.steps.0.status', 'completed')
        ->assertJsonPath('data.trace.steps.0.status_label', 'Fully Received')
        ->assertJsonPath('data.trace.steps.1.status', 'completed')
        ->assertJsonPath('data.trace.steps.2.status', 'active');
    expect((string) $billShowRes->json('data.trace.steps.0.metric_text'))->toContain('Rp 555.000');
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

it('soft-deletes suppliers while preserving purchase order references and freeing supplier code', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 's3adel');
    loginAsEmail($this, $env['warehouse_a_email']);

    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-DEL-01',
            'name' => 'Filter Paper',
            'base_uom' => 'Box',
            'default_sell_price' => 30000,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-TEMP',
            'name' => 'PT Supplier Sementara',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 2, 'unit_price' => 15000, 'tax_rate' => 0.11],
            ],
        ]);
    $poRes->assertStatus(201);

    $delRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}");
    $delRes->assertStatus(200)
        ->assertJsonPath('status', 'deleted')
        ->assertJsonPath('supplier_id', $supplierId);

    // Excluded from active suppliers list & second delete returns 404
    $listRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/suppliers');
    $listRes->assertStatus(200);
    expect(collect($listRes->json('data'))->pluck('id')->all())->not->toContain($supplierId);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}")
        ->assertStatus(404);

    // Existing PO still retains supplier name via withTrashed()
    $ordersRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/orders');
    $ordersRes->assertStatus(200)
        ->assertJsonPath('data.0.supplier_name', 'PT Supplier Sementara');

    // Code can be reused after soft-delete
    $recreateRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-TEMP',
            'name' => 'PT Supplier Baru',
        ]);
    $recreateRes->assertStatus(201);
});

it('edits and cancels DRAFT purchase orders while locking non-DRAFT orders', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 's3apoedit');
    loginAsEmail($this, $env['warehouse_a_email']);

    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-POEDIT-01',
            'name' => 'Single-Origin Beans',
            'base_uom' => 'Pack',
            'default_sell_price' => 95000,
            'tax_rate' => 0.11,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-EDIT-PO',
            'name' => 'CV Supplier Draft PO',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    // Create PO 1 & edit its draft fields and lines
    $po1Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'notes' => 'Initial draft note',
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 4, 'unit_price' => 20000, 'tax_rate' => 0.11],
            ],
        ]);
    $po1Res->assertStatus(201);
    $po1Id = (string) $po1Res->json('data.id');

    $patchRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/orders/{$po1Id}", [
            'expected_delivery_date' => '2026-12-15',
            'notes' => 'Revised draft qty and price',
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 5, 'unit_price' => 30000, 'tax_rate' => 0.11],
            ],
        ]);
    $patchRes->assertStatus(200)
        ->assertJsonPath('data.status', 'DRAFT')
        ->assertJsonPath('data.notes', 'Revised draft qty and price');
    expect((float) $patchRes->json('data.total_amount'))->toBe(166500.0);

    // Cancel PO 1 while DRAFT
    $cancelRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po1Id}/cancel");
    $cancelRes->assertStatus(200)
        ->assertJsonPath('data.status', 'CANCELLED');

    // Cancelled PO cannot be edited, submitted, or cancelled again
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/orders/{$po1Id}", ['notes' => 'Should fail'])
        ->assertStatus(422)
        ->assertJsonPath('error', 'PO_NOT_EDITABLE');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po1Id}/cancel")
        ->assertStatus(422)
        ->assertJsonPath('error', 'PO_NOT_CANCELLABLE');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po1Id}/submit")
        ->assertStatus(422)
        ->assertJsonPath('error', 'PO_NOT_SUBMITTABLE');

    // Submitted PO (PENDING_APPROVAL) cannot be edited or cancelled either
    $po2Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 2, 'unit_price' => 25000, 'tax_rate' => 0.11],
            ],
        ]);
    $po2Res->assertStatus(201);
    $po2Id = (string) $po2Res->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po2Id}/submit")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'PENDING_APPROVAL');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/orders/{$po2Id}", ['notes' => 'Locked'])
        ->assertStatus(422)
        ->assertJsonPath('error', 'PO_NOT_EDITABLE');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po2Id}/cancel")
        ->assertStatus(422)
        ->assertJsonPath('error', 'PO_NOT_CANCELLABLE');
});

it('generates PDF and emails approved purchase orders with PDF attachment and audit trail', function (): void {
    Mail::fake();

    $env = bootstrapSprint3AWorkspace($this, 's3apomail');
    loginAsEmail($this, $env['warehouse_a_email']);

    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-POMAIL-01',
            'name' => 'Ethiopian Roasted Beans',
            'base_uom' => 'Pack',
            'default_sell_price' => 110000,
            'tax_rate' => 0.11,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supWithoutEmailRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-NO-EMAIL',
            'name' => 'CV Supplier Tanpa Email',
            'phone_number' => '081234567890',
        ]);
    $supWithoutEmailRes->assertStatus(201);
    $supWithoutEmailId = (string) $supWithoutEmailRes->json('data.id');

    $supWithEmailRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-WITH-EMAIL',
            'name' => 'PT Supplier Kopi Nusantara',
            'contact_email' => 'order@supplierkopi.test',
            'phone_number' => '081987654321',
        ]);
    $supWithEmailRes->assertStatus(201);
    $supWithEmailId = (string) $supWithEmailRes->json('data.id');

    // Create PO 1 without supplier email to verify DRAFT block and missing-email block
    $po1Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supWithoutEmailId,
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 3, 'unit_price' => 45000, 'tax_rate' => 0.11],
            ],
        ]);
    $po1Res->assertStatus(201);
    $po1Id = (string) $po1Res->json('data.id');

    // PDF download works in DRAFT (carries DRAFT watermark)
    $draftPdfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/purchasing/orders/{$po1Id}/pdf");
    $draftPdfRes->assertStatus(200);
    expect($draftPdfRes->headers->get('content-type'))->toContain('application/pdf');
    expect($draftPdfRes->getContent())->toStartWith('%PDF-1.4');
    expect($draftPdfRes->getContent())->toContain('DRAFT');

    // Send email & WhatsApp are blocked on DRAFT PO
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po1Id}/send-email")
        ->assertStatus(422)
        ->assertJsonPath('error', 'PO_NOT_APPROVED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po1Id}/whatsapp-link")
        ->assertStatus(422)
        ->assertJsonPath('error', 'PO_NOT_APPROVED');

    // Submit & approve PO 1 -> blocked because supplier email is missing (and no override given)
    $sub1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po1Id}/submit");
    $sub1->assertStatus(200);
    $app1Id = (string) $sub1->json('approval_item_id');

    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$app1Id}/approve", ['version' => 1])
        ->assertStatus(200);

    loginAsEmail($this, $env['purchasing_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po1Id}/send-email")
        ->assertStatus(422)
        ->assertJsonPath('error', 'SUPPLIER_EMAIL_MISSING');

    // Create PO 2 with supplier email, approve, download clean PDF, and send email with attachment
    $po2Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supWithEmailId,
            'expected_delivery_date' => '2026-12-20',
            'notes' => 'Deliver before noon',
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 8, 'unit_price' => 50000, 'tax_rate' => 0.11],
            ],
        ]);
    $po2Res->assertStatus(201);
    $po2Id = (string) $po2Res->json('data.id');
    $po2Number = (string) $po2Res->json('data.po_number');

    $sub2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po2Id}/submit");
    $sub2->assertStatus(200);
    $app2Id = (string) $sub2->json('approval_item_id');

    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$app2Id}/approve", ['version' => 1])
        ->assertStatus(200);

    loginAsEmail($this, $env['purchasing_email']);
    $approvedPdfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/purchasing/orders/{$po2Id}/pdf");
    $approvedPdfRes->assertStatus(200);
    expect($approvedPdfRes->getContent())->toStartWith('%PDF-1.4');
    expect($approvedPdfRes->getContent())->toContain($po2Number);

    $sendRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po2Id}/send-email", [
            'custom_message' => 'Mohon konfirmasi jadwal kirim PO ini.',
        ]);
    $sendRes->assertStatus(200)
        ->assertJsonPath('recipient_email', 'order@supplierkopi.test')
        ->assertJsonPath('data.last_emailed_to', 'order@supplierkopi.test');
    expect($sendRes->json('data.last_emailed_at'))->not->toBeNull();

    Mail::assertSent(PurchaseOrderMail::class, function (PurchaseOrderMail $mail) use ($po2Number): bool {
        return $mail->hasTo('order@supplierkopi.test')
            && $mail->po->po_number === $po2Number
            && count($mail->attachments()) === 1;
    });

    $auditCount = DB::connection('pgsql_super_admin')->table('activity_logs')
        ->where('tenant_id', $env['tenant_id'])
        ->where('event_type', 'PURCHASE_ORDER_EMAILED')
        ->where('target_id', $po2Id)
        ->count();
    expect($auditCount)->toBe(1);

    // 4. Generate temporary-signed PDF link & WhatsApp share URL (no paid WhatsApp API required)
    $waRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po2Id}/whatsapp-link", [
            'custom_message' => 'Mohon konfirmasi PO ini via WhatsApp.',
            'expires_in_days' => 7,
        ]);
    $waRes->assertStatus(200)
        ->assertJsonPath('recipient_phone', '6281987654321')
        ->assertJsonPath('filename', $po2Number.'.pdf')
        ->assertJsonPath('data.last_whatsapp_sent_to', '6281987654321');
    expect($waRes->json('data.last_whatsapp_sent_at'))->not->toBeNull();

    $signedPdfUrl = (string) $waRes->json('signed_pdf_url');
    $whatsappUrl = (string) $waRes->json('whatsapp_url');
    $messageText = (string) $waRes->json('message_text');

    expect($signedPdfUrl)->toContain("/api/public/purchasing/orders/{$po2Id}/pdf");
    expect($signedPdfUrl)->toContain('signature=');
    expect($whatsappUrl)->toStartWith('https://wa.me/6281987654321?text=');
    expect($messageText)->toContain($signedPdfUrl);
    expect($messageText)->toContain('Mohon konfirmasi PO ini via WhatsApp.');

    $waAuditCount = DB::connection('pgsql_super_admin')->table('activity_logs')
        ->where('tenant_id', $env['tenant_id'])
        ->where('event_type', 'PURCHASE_ORDER_WHATSAPP_LINK_CREATED')
        ->where('target_id', $po2Id)
        ->count();
    expect($waAuditCount)->toBe(1);

    // 5. Public supplier PDF access via signed link works without authentication, but rejects tampering
    $this->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->flushSession();

    $publicPdfRes = $this->withHeaders(['Host' => 'app.japra.com'])->get($signedPdfUrl);
    $publicPdfRes->assertStatus(200);
    expect($publicPdfRes->headers->get('content-type'))->toContain('application/pdf');
    expect($publicPdfRes->headers->get('content-disposition'))->toContain('inline;');
    expect($publicPdfRes->getContent())->toStartWith('%PDF-1.4');
    expect($publicPdfRes->getContent())->toContain($po2Number);

    $tamperedUrl = preg_replace('/signature=([0-9a-f]+)/i', 'signature=0000000000000000', $signedPdfUrl);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->get((string) $tamperedUrl)
        ->assertStatus(403)
        ->assertJsonPath('error', 'INVALID_OR_EXPIRED_PO_LINK');
});

it('stamps creator signature on PO draft and submit, and stamps approver signature upon approval with PDF image embedding', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 'sigflow');

    $makeSig = static function (int $r, int $g, int $b): string {
        $img = imagecreatetruecolor(120, 50);
        $bg = imagecolorallocate($img, 255, 255, 255);
        imagefill($img, 0, 0, $bg);
        $ink = imagecolorallocate($img, $r, $g, $b);
        imageline($img, 10, 40, 110, 12, $ink);
        ob_start();
        imagepng($img);
        $bytes = ob_get_clean();
        unset($img);

        return 'data:image/png;base64,'.base64_encode((string) $bytes);
    };

    // 1. Warehouse Staff creates product & is blocked from setting PO/Approval signature
    loginAsEmail($this, $env['warehouse_a_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('user.requires_signature', false);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/signature', [
            'signature_data_url' => $makeSig(15, 23, 42),
        ])
        ->assertStatus(403)
        ->assertJsonPath('code', 'SIGNATURE_NOT_REQUIRED_FOR_ROLE');

    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'KOPI-SIG-01',
            'name' => 'Kopi Signature 500g',
            'base_uom' => 'Bag',
            'default_sell_price' => 110000,
            'tax_rate' => 0.11,
            'min_reorder_level' => 2,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    // 2. Purchasing creates Supplier & configures personal signature in Settings
    loginAsEmail($this, $env['purchasing_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('user.requires_signature', true)
        ->assertJsonPath('user.has_signature', false);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/signature', [
            'signature_data_url' => $makeSig(20, 20, 20),
        ])
        ->assertStatus(200)
        ->assertJsonPath('has_signature', true);

    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-SIG',
            'name' => 'PT Kopi Bertanda Tangan',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    // Save as DRAFT -> creator_signature is already stamped
    $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 4, 'unit_price' => 60000, 'tax_rate' => 0.11],
            ],
        ]);
    $poRes->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    expect($poRes->json('data.creator_signature'))->toStartWith('data:image/png;base64,');
    expect($poRes->json('data.creator_signed_at'))->not->toBeNull();
    expect($poRes->json('data.approver_signature'))->toBeNull();

    // Draft PDF already embeds creator signature XObject
    $draftPdf = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/purchasing/orders/{$poId}/pdf");
    $draftPdf->assertStatus(200);
    expect($draftPdf->getContent())->toContain('/ImCreator');

    // Submit PO -> still retains creator signature
    $subRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit");
    $subRes->assertStatus(200)->assertJsonPath('data.status', 'PENDING_APPROVAL');
    $approvalId = (string) $subRes->json('approval_item_id');

    // 3. Branch Manager saves signature in Settings, approves PO -> both signatures appear on PO & PDF
    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/signature', [
            'signature_data_url' => $makeSig(15, 45, 90),
        ])
        ->assertStatus(200)
        ->assertJsonPath('has_signature', true);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", ['version' => 1])
        ->assertStatus(200);

    $listRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/orders');
    $listRes->assertStatus(200);
    $listedPo = collect($listRes->json('data'))->firstWhere('id', $poId);
    expect($listedPo)->not->toBeNull();
    expect($listedPo['status'])->toBe('APPROVED');
    expect($listedPo['creator_signature'])->toStartWith('data:image/png;base64,');
    expect($listedPo['approver_signature'])->toStartWith('data:image/png;base64,');
    expect($listedPo['approved_at'])->not->toBeNull();

    $approvedPdf = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/purchasing/orders/{$poId}/pdf");
    $approvedPdf->assertStatus(200);
    expect($approvedPdf->getContent())->toContain('/ImCreator');
    expect($approvedPdf->getContent())->toContain('/ImApprover');
});

it('allows editing and cancelling DRAFT Supplier Bills while blocking mutations after cancellation or submission', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 's3abillcrud');
    loginAsEmail($this, $env['warehouse_a_email']);

    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-BILL-01',
            'name' => 'Arabica Flores 1Kg',
            'base_uom' => 'Bag',
            'default_sell_price' => 150000,
            'tax_rate' => 0.11,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-BILL-01',
            'name' => 'PT Supplier Flores',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 5, 'unit_price' => 80000, 'tax_rate' => 0.11],
            ],
        ]);
    $poRes->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    $poLineId = (string) $poRes->json('data.lines.0.id');

    // 1. Create Draft Bill 1 (linked to PO), edit metadata & lines, then cancel it
    $bill1Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'purchase_order_id' => $poId,
            'vendor_invoice_no' => 'INV-OLD-01',
            'tax_invoice_no' => '010.001-26.00000010',
            'due_date' => '2026-12-20',
            'notes' => 'Draft awal',
            'lines' => [
                [
                    'purchase_order_line_id' => $poLineId,
                    'product_id' => $productId,
                    'description' => 'Arabica Flores 1Kg',
                    'qty' => 4,
                    'unit_price' => 80000,
                    'tax_rate' => 0.11,
                ],
            ],
        ]);
    $bill1Res->assertStatus(201);
    $bill1Id = (string) $bill1Res->json('data.id');

    $patchRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/bills/{$bill1Id}", [
            'vendor_invoice_no' => 'INV-REV-01',
            'tax_invoice_no' => '010.001-26.00000099',
            'due_date' => '2026-12-30',
            'notes' => 'Revisi nominal & faktur pajak',
            'lines' => [
                [
                    'purchase_order_line_id' => $poLineId,
                    'product_id' => $productId,
                    'description' => 'Arabica Flores 1Kg (Revisi)',
                    'qty' => 5,
                    'unit_price' => 85000,
                    'tax_rate' => 0.11,
                ],
            ],
        ]);
    $patchRes->assertStatus(200)
        ->assertJsonPath('data.status', 'DRAFT')
        ->assertJsonPath('data.vendor_invoice_no', 'INV-REV-01')
        ->assertJsonPath('data.tax_invoice_no', '010.001-26.00000099')
        ->assertJsonPath('data.notes', 'Revisi nominal & faktur pajak');
    expect((float) $patchRes->json('data.total_amount'))->toBe(471750.0);

    $cancelRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$bill1Id}/cancel");
    $cancelRes->assertStatus(200)
        ->assertJsonPath('data.status', 'CANCELLED');

    // Cancelled bill is locked from edit, submit, and second cancel
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/bills/{$bill1Id}", ['notes' => 'Blocked'])
        ->assertStatus(422)
        ->assertJsonPath('error', 'BILL_NOT_EDITABLE');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$bill1Id}/cancel")
        ->assertStatus(422)
        ->assertJsonPath('error', 'BILL_NOT_CANCELLABLE');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$bill1Id}/submit")
        ->assertStatus(422)
        ->assertJsonPath('error', 'BILL_NOT_SUBMITTABLE');

    // 2. Submitted bill (PENDING_VERIFICATION) cannot be edited or cancelled
    $bill2Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'purchase_order_id' => $poId,
            'due_date' => '2026-12-25',
            'lines' => [
                ['description' => 'Arabica Flores 1Kg', 'qty' => 2, 'unit_price' => 80000, 'tax_rate' => 0.11],
            ],
        ]);
    $bill2Res->assertStatus(201);
    $bill2Id = (string) $bill2Res->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$bill2Id}/submit")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'PENDING_VERIFICATION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/bills/{$bill2Id}", ['notes' => 'Locked'])
        ->assertStatus(422)
        ->assertJsonPath('error', 'BILL_NOT_EDITABLE');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$bill2Id}/cancel")
        ->assertStatus(422)
        ->assertJsonPath('error', 'BILL_NOT_CANCELLABLE');

    // 3. Status query filter returns matching Supplier Bills only
    $draftOnly = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/bills?status=CANCELLED');
    $draftOnly->assertStatus(200);
    expect(collect($draftOnly->json('data'))->pluck('id')->all())->toBe([$bill1Id]);

    $pendingOnly = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/bills?status=PENDING_VERIFICATION');
    $pendingOnly->assertStatus(200);
    expect(collect($pendingOnly->json('data'))->pluck('id')->all())->toBe([$bill2Id]);
});

it('reverses POSTED GRNs cleanly while blocking when billed or stock has been consumed', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 's3agrnrev');
    loginAsEmail($this, $env['warehouse_a_email']);

    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-GRN-REV',
            'name' => 'Matcha Uji 500g',
            'base_uom' => 'Tin',
            'default_sell_price' => 220000,
            'tax_rate' => 0.11,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-GRN-REV',
            'name' => 'PT Matcha Nusantara',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 10, 'unit_price' => 100000, 'tax_rate' => 0.11],
            ],
        ]);
    $poRes->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    $poLineId = (string) $poRes->json('data.lines.0.id');

    $submitPo = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit");
    $submitPo->assertStatus(200);
    $approvalId = (string) $submitPo->json('approval_item_id');

    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", ['version' => 1])
        ->assertStatus(200);

    // Warehouse records full GRN (10 units @ Rp 100.000)
    loginAsEmail($this, $env['warehouse_a_email']);
    $grn1Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'vendor_delivery_no' => 'SJ-ERR-001',
            'lines' => [['purchase_order_line_id' => $poLineId, 'received_qty' => 10]],
        ]);
    $grn1Res->assertStatus(201)->assertJsonPath('data.status', 'POSTED');
    $grn1Id = (string) $grn1Res->json('data.id');

    expect(DB::connection('pgsql_super_admin')->table('purchase_orders')->where('id', $poId)->value('status'))
        ->toBe('FULLY_RECEIVED');

    // Purchasing submits a bill depending on the GRN -> GRN reversal must be blocked
    loginAsEmail($this, $env['purchasing_email']);
    $billRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'purchase_order_id' => $poId,
            'due_date' => '2026-12-28',
            'lines' => [
                ['purchase_order_line_id' => $poLineId, 'product_id' => $productId, 'description' => 'Matcha Uji 500g', 'qty' => 10, 'unit_price' => 100000, 'tax_rate' => 0.11],
            ],
        ]);
    $billRes->assertStatus(201);
    $billId = (string) $billRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$billId}/submit")
        ->assertStatus(200);

    loginAsEmail($this, $env['warehouse_a_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/grn/{$grn1Id}/reverse", [
            'reason' => 'Salah input qty surat jalan',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'GRN_LINKED_TO_SUPPLIER_BILL');

    // Use a second fresh PO & GRN where no active bill exists -> reverse succeeds completely
    loginAsEmail($this, $env['purchasing_email']);
    $po2Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 6, 'unit_price' => 100000, 'tax_rate' => 0.11],
            ],
        ]);
    $po2Res->assertStatus(201);
    $po2Id = (string) $po2Res->json('data.id');
    $po2LineId = (string) $po2Res->json('data.lines.0.id');
    $sub2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po2Id}/submit");
    $sub2->assertStatus(200);
    $app2Id = (string) $sub2->json('approval_item_id');

    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$app2Id}/approve", ['version' => 1])
        ->assertStatus(200);

    loginAsEmail($this, $env['warehouse_a_email']);
    $grn2Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $po2Id,
            'lines' => [['purchase_order_line_id' => $po2LineId, 'received_qty' => 6]],
        ]);
    $grn2Res->assertStatus(201);
    $grn2Id = (string) $grn2Res->json('data.id');

    $stockBeforeReverse = (float) DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $env['tenant_id'])
        ->where('branch_id', $env['branch_a_id'])
        ->where('product_id', $productId)
        ->value('on_hand_qty');
    expect($stockBeforeReverse)->toBe(16.0);

    $reverseRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/grn/{$grn2Id}/reverse", [
            'reason' => 'Input ganda GRN',
        ]);
    $reverseRes->assertStatus(200)
        ->assertJsonPath('data.status', 'REVERSED')
        ->assertJsonPath('data.reversal_reason', 'Input ganda GRN');
    expect($reverseRes->json('reversal_journal_number'))->not->toBeNull();

    $stockAfterReverse = (float) DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $env['tenant_id'])
        ->where('branch_id', $env['branch_a_id'])
        ->where('product_id', $productId)
        ->value('on_hand_qty');
    expect($stockAfterReverse)->toBe(10.0);

    expect(DB::connection('pgsql_super_admin')->table('purchase_orders')->where('id', $po2Id)->value('status'))
        ->toBe('APPROVED');
    expect((float) DB::connection('pgsql_super_admin')->table('purchase_order_lines')->where('id', $po2LineId)->value('received_qty'))
        ->toBe(0.0);

    $revMovement = DB::connection('pgsql_super_admin')->table('stock_movements')
        ->where('tenant_id', $env['tenant_id'])
        ->where('reference_id', $grn2Id)
        ->where('movement_type', 'GRN_REVERSAL')
        ->first();
    expect($revMovement)->not->toBeNull();
    expect((float) $revMovement->qty)->toBe(-6.0);

    // Status filters work on both GRN index and Purchase Order index
    $postedGrnsRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/grn?status=POSTED');
    $postedGrnsRes->assertStatus(200);
    expect(collect($postedGrnsRes->json('data'))->pluck('id')->all())->toBe([$grn1Id]);

    $reversedGrnsRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/grn?status=REVERSED');
    $reversedGrnsRes->assertStatus(200);
    expect(collect($reversedGrnsRes->json('data'))->pluck('id')->all())->toBe([$grn2Id]);

    $allGrnsRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/grn?status=ALL');
    $allGrnsRes->assertStatus(200);
    expect(count($allGrnsRes->json('data')))->toBe(2);

    $approvedPosRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/orders?status=APPROVED');
    $approvedPosRes->assertStatus(200);
    expect(collect($approvedPosRes->json('data'))->pluck('id')->all())->toBe([$po2Id]);

    $allPosRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/orders?status=ALL');
    $allPosRes->assertStatus(200);
    expect(count($allPosRes->json('data')))->toBe(2);

    // Reversing a second time is blocked
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/grn/{$grn2Id}/reverse", [
            'reason' => 'Duplicate attempt',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'GRN_NOT_REVERSABLE');

    // Reducing on-hand stock below GRN1 qty (e.g. consumed) blocks GRN1 reversal even if stock exists partially
    DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $env['tenant_id'])
        ->where('branch_id', $env['branch_a_id'])
        ->where('product_id', $productId)
        ->update(['on_hand_qty' => '4.0000']);
    DB::connection('pgsql_super_admin')->table('supplier_bills')
        ->where('id', $billId)
        ->update(['status' => 'CANCELLED']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/grn/{$grn1Id}/reverse", [
            'reason' => 'Stok sudah terpakai sebagian',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'GRN_INSUFFICIENT_STOCK');
});

it('handles GRN damaged/RTV quantities consistently, enriches Approval subject_details, and surfaces accountant pending verification KPI & AP bank metadata', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 'qafixes');

    $rolesRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $accRoleId = collect($rolesRes->json('roles'))->firstWhere('code', 'ACCOUNTANT')['id'];
    $accountantEmail = 'qafixes.acc@example.test';
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Accountant JKT',
            'credential_method' => 'EMAIL',
            'email' => $accountantEmail,
            'branch_id' => $env['branch_a_id'],
            'role_ids' => [$accRoleId],
            'password' => 'StrongPass#2026',
        ])
        ->assertStatus(201);

    // Create product & supplier with bank details
    loginAsEmail($this, $env['warehouse_a_email']);
    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'KPI-RTV-01',
            'name' => 'Kopi RTV Test 500g',
            'base_uom' => 'Pcs',
            'default_sell_price' => 45000,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-RTV-01',
            'name' => 'PT RTV Nusantara',
            'payment_terms_days' => 30,
            'bank_code' => 'BCA',
            'bank_account_number' => '111222333',
            'bank_account_holder' => 'PT RTV Nusantara',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    // Request bank change -> approval item should carry previous & proposed bank details
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}", [
            'bank_code' => 'MANDIRI',
            'bank_account_number' => '444555666',
            'bank_account_holder' => 'PT RTV Nusantara Tbk',
        ])
        ->assertStatus(200)
        ->assertJsonPath('bank_change_submitted', true);

    // Create & submit PO (10 pcs @ 20000)
    $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [['product_id' => $productId, 'ordered_qty' => 10, 'unit_price' => 20000]],
        ]);
    $poRes->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    $poLineId = (string) $poRes->json('data.lines.0.id');

    $submitPo = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit");
    $submitPo->assertStatus(200);
    $poApprovalId = (string) $submitPo->json('approval_item_id');

    // BM inspects Approval Inbox and verifies subject_details for SUPPLIER_BANK_CHANGE & PO
    loginAsEmail($this, $env['bm_email']);
    $inboxRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=pending');
    $inboxRes->assertStatus(200);

    $bankApproval = collect($inboxRes->json('items'))->firstWhere('subject_type', 'SUPPLIER_BANK_CHANGE');
    expect($bankApproval)->not->toBeNull();
    expect($bankApproval['subject_details']['kind'])->toBe('SUPPLIER_BANK_CHANGE');
    expect($bankApproval['subject_details']['previous_bank']['bank_account_number'])->toBe('111222333');
    expect($bankApproval['subject_details']['proposed_bank']['bank_account_number'])->toBe('444555666');

    $poApproval = collect($inboxRes->json('items'))->firstWhere('id', $poApprovalId);
    expect($poApproval)->not->toBeNull();
    expect($poApproval['subject_details']['kind'])->toBe('PO');
    expect($poApproval['subject_details']['lines'][0]['sku'])->toBe('KPI-RTV-01');
    expect((float) $poApproval['subject_details']['lines'][0]['ordered_qty'])->toBe(10.0);

    // Approve bank change and PO
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$bankApproval['id']}/approve", ['version' => 1])
        ->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$poApprovalId}/approve", ['version' => 1])
        ->assertStatus(200);

    // Warehouse records Partial GRN: 6 good + 1 damaged/RTV -> remaining stays 4, damaged_qty = 1
    loginAsEmail($this, $env['warehouse_a_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'lines' => [['purchase_order_line_id' => $poLineId, 'received_qty' => 6, 'damaged_qty' => 1]],
        ])
        ->assertStatus(201);

    $ordersRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/orders?receivable_only=true');
    $ordersRes->assertStatus(200);
    $poData = collect($ordersRes->json('data'))->firstWhere('id', $poId);
    expect((float) $poData['lines'][0]['received_qty'])->toBe(6.0);
    expect((float) $poData['lines'][0]['damaged_qty'])->toBe(1.0);
    expect((float) $poData['lines'][0]['remaining_qty'])->toBe(4.0);

    // Replacement delivery of 4 good + 1 damaged RTV is allowed because accepted good (4) <= remaining (4), while 5 good is blocked
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'lines' => [['purchase_order_line_id' => $poLineId, 'received_qty' => 5, 'damaged_qty' => 0]],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'GRN_OVER_RECEIVED_BLOCKED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'lines' => [['purchase_order_line_id' => $poLineId, 'received_qty' => 4, 'damaged_qty' => 1]],
        ])
        ->assertStatus(201);
    expect(DB::connection('pgsql_super_admin')->table('purchase_orders')->where('id', $poId)->value('status'))
        ->toBe('FULLY_RECEIVED');

    // Purchasing creates a cancelled draft bill and an active bill due in 25 days (> 7 days)
    loginAsEmail($this, $env['purchasing_email']);
    $cancelBillRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'due_date' => now()->addDays(25)->toDateString(),
            'lines' => [['description' => 'Cancelled Draft', 'qty' => 1, 'unit_price' => 10000, 'tax_rate' => 0.11]],
        ]);
    $cancelBillRes->assertStatus(201);
    $cancelBillId = (string) $cancelBillRes->json('data.id');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$cancelBillId}/cancel")
        ->assertStatus(200);

    $billRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'purchase_order_id' => $poId,
            'vendor_invoice_no' => 'INV-RTV-001',
            'tax_invoice_no' => '010.005-26.00000123',
            'due_date' => now()->addDays(25)->toDateString(),
            'lines' => [['description' => 'Kopi RTV Test 500g', 'qty' => 10, 'unit_price' => 20000, 'tax_rate' => 0.11]],
        ]);
    $billRes->assertStatus(201);
    $billId = (string) $billRes->json('data.id');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$billId}/submit")
        ->assertStatus(200);

    // Accountant dashboard counts PENDING_VERIFICATION bill even when due_date > 7 days, and /finance/ap includes bank details & zero Open AP on CANCELLED
    loginAsEmail($this, $accountantEmail);
    $dashRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/dashboard/summary');
    $dashRes->assertStatus(200);
    $apTask = collect($dashRes->json('tasks'))->firstWhere('href', '/finance/ap');
    expect($apTask)->not->toBeNull();
    expect((int) $apTask['count'])->toBeGreaterThanOrEqual(1);

    $apRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/ap');
    $apRes->assertStatus(200);
    $cancelledAp = collect($apRes->json('data'))->firstWhere('id', $cancelBillId);
    expect((float) $cancelledAp['remaining_balance'])->toBe(0.0);

    $activeAp = collect($apRes->json('data'))->firstWhere('id', $billId);
    expect($activeAp['supplier_bank_code'])->toBe('MANDIRI');
    expect($activeAp['supplier_bank_account_number'])->toBe('444555666');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/ap/{$billId}/verify-3way")
        ->assertStatus(200);

    // BM inspects SUPPLIER_BILL in Approval Inbox and sees 3-way match & invoice metadata
    loginAsEmail($this, $env['bm_email']);
    $bmInbox = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=pending');
    $bmInbox->assertStatus(200);
    $billApproval = collect($bmInbox->json('items'))->firstWhere('subject_id', $billId);
    expect($billApproval)->not->toBeNull();
    expect($billApproval['subject_details']['kind'])->toBe('SUPPLIER_BILL');
    expect($billApproval['subject_details']['vendor_invoice_no'])->toBe('INV-RTV-001');
    expect($billApproval['subject_details']['three_way_match']['matched'])->toBeTrue();
});

test('BE-01 and BE-02: malformed purchasing UUIDs return 404 and all-zero GRN is rejected with 422', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 's3a-be');

    loginAsEmail($this, $env['purchasing_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/purchasing/suppliers/not-a-uuid', ['name' => 'Test'])
        ->assertStatus(404);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders/not-a-uuid/submit')
        ->assertStatus(404);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn/not-a-uuid/reverse')
        ->assertStatus(404);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills/not-a-uuid/submit')
        ->assertStatus(404);

    $supplierId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'name' => 'PT BE Guard Supplier',
            'code' => 'SUP-BE-01',
            'contact_email' => 'be@supplier.test',
        ])
        ->assertStatus(201)
        ->json('data.id');

    loginAsEmail($this, $env['warehouse_a_email']);
    $productRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-BE-01',
            'name' => 'Kopi BE Guard',
            'base_uom' => 'PCS',
            'default_sell_price' => 20000,
        ]);
    $productRes->assertStatus(201);
    $productId = (string) $productRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);

    $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $productId, 'uom_name' => 'PCS', 'conversion_to_base' => 1, 'ordered_qty' => 5, 'unit_price' => 10000],
            ],
        ]);
    $poRes->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    $poLineId = (string) $poRes->json('data.lines.0.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit")
        ->assertStatus(200);

    loginAsEmail($this, $env['bm_email']);
    $inbox = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/approvals?tab=pending');
    $approvalId = (string) collect($inbox->json('items'))->firstWhere('subject_id', $poId)['id'];
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", ['version' => 1])
        ->assertStatus(200);

    loginAsEmail($this, $env['warehouse_a_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'lines' => [['purchase_order_line_id' => $poLineId, 'received_qty' => 0, 'damaged_qty' => 0]],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'GRN_EMPTY_QUANTITIES');
});

test('W2 regression: mutation DTO parity (B-05), pending bank change guard (B-03), bill reference validation (B-08), and damage-only GRN status (B-09)', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 'w2reg');

    // 1. Warehouse creates product
    loginAsEmail($this, $env['warehouse_a_email']);
    $productId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-W2-01',
            'name' => 'Arabika W2',
            'base_uom' => 'Pack',
            'default_sell_price' => 80000,
        ])
        ->assertStatus(201)
        ->json('data.id');

    // 2. Purchasing creates supplier -> DTO parity (no tenant_id, int payment_terms_days) + B-03 duplicate bank change guard
    loginAsEmail($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-W2',
            'name' => 'PT W2 Supplier',
            'bank_code' => 'BCA',
            'bank_account_number' => '100200300',
            'bank_account_holder' => 'PT W2 Supplier',
        ])
        ->assertStatus(201)
        ->assertJsonPath('data.code', 'SUP-W2')
        ->assertJsonMissingPath('data.tenant_id');
    $supplierId = (string) $supRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}", [
            'bank_account_number' => '400500600',
        ])
        ->assertStatus(200)
        ->assertJsonPath('bank_change_submitted', true)
        ->assertJsonPath('data.bank_change_status', 'PENDING_APPROVAL')
        ->assertJsonMissingPath('data.tenant_id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}", [
            'bank_account_number' => '700800900',
        ])
        ->assertStatus(409)
        ->assertJsonPath('error', 'BANK_CHANGE_ALREADY_PENDING');

    // 3. PO store/update/submit return formatted PurchaseOrderDto
    $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 5, 'unit_price' => 40000, 'tax_rate' => 0],
            ],
        ])
        ->assertStatus(201)
        ->assertJsonPath('data.branch_name', 'Cabang Jakarta')
        ->assertJsonPath('data.supplier_name', 'PT W2 Supplier')
        ->assertJsonPath('data.lines.0.sku', 'SKU-W2-01')
        ->assertJsonMissingPath('data.tenant_id');
    expect($poRes->json('data.total_amount'))->toBe(200000);
    $poId = (string) $poRes->json('data.id');
    $poLineId = (string) $poRes->json('data.lines.0.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'PENDING_APPROVAL')
        ->assertJsonPath('data.branch_name', 'Cabang Jakarta')
        ->assertJsonMissingPath('data.tenant_id');

    loginAsEmail($this, $env['bm_email']);
    $inbox = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/approvals?tab=pending');
    $poApprovalId = (string) collect($inbox->json('items'))->firstWhere('subject_id', $poId)['id'];
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$poApprovalId}/approve", ['version' => 1])
        ->assertStatus(200);

    // 4. B-09: Damage-only GRN returns formatted GoodsReceivedNoteDto and keeps PO APPROVED
    loginAsEmail($this, $env['warehouse_a_email']);
    $grnRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'vendor_delivery_no' => 'SJ-DMG-01',
            'lines' => [['purchase_order_line_id' => $poLineId, 'received_qty' => 0, 'damaged_qty' => 2]],
        ])
        ->assertStatus(201)
        ->assertJsonPath('data.branch_name', 'Cabang Jakarta')
        ->assertJsonPath('data.supplier_name', 'PT W2 Supplier')
        ->assertJsonPath('data.lines.0.sku', 'SKU-W2-01')
        ->assertJsonMissingPath('data.tenant_id');
    $grnId = (string) $grnRes->json('data.id');

    expect(DB::connection('pgsql_super_admin')->table('purchase_orders')->where('id', $poId)->value('status'))
        ->toBe('APPROVED');

    // GRN reverse also returns formatted DTO
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/grn/{$grnId}/reverse", [
            'reason' => 'Damaged goods replaced by vendor',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'REVERSED')
        ->assertJsonPath('data.branch_name', 'Cabang Jakarta')
        ->assertJsonMissingPath('data.tenant_id');

    // 5. B-08: Bill referencing a PO from another branch is rejected with 422 PO_BRANCH_MISMATCH, valid bill returns formatted SupplierBillDto
    $branchBPoId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('purchase_orders')->insert([
        'id' => $branchBPoId,
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_b_id'],
        'supplier_id' => $supplierId,
        'po_number' => 'PO-BRB-9999',
        'status' => 'APPROVED',
        'total_amount' => 80000,
        'created_by' => $env['ta_user_id'],
        'created_at' => now(),
    ]);

    loginAsEmail($this, $env['purchasing_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'purchase_order_id' => $branchBPoId,
            'vendor_invoice_no' => 'INV-CROSS-BRANCH-PO',
            'due_date' => now()->addDays(14)->toDateString(),
            'lines' => [['description' => 'Cross Branch PO Ref', 'qty' => 1, 'unit_price' => 10000]],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'PO_NOT_FOUND');

    $billRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'purchase_order_id' => $poId,
            'vendor_invoice_no' => 'INV-W2-001',
            'due_date' => now()->addDays(14)->toDateString(),
            'lines' => [['purchase_order_line_id' => $poLineId, 'product_id' => $productId, 'description' => 'Arabika W2', 'qty' => 5, 'unit_price' => 40000]],
        ])
        ->assertStatus(201)
        ->assertJsonPath('data.branch_name', 'Cabang Jakarta')
        ->assertJsonPath('data.supplier_name', 'PT W2 Supplier')
        ->assertJsonPath('data.po_number', (string) $poRes->json('data.po_number'))
        ->assertJsonMissingPath('data.tenant_id');
    $billId = (string) $billRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$billId}/submit")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'PENDING_VERIFICATION')
        ->assertJsonPath('data.branch_name', 'Cabang Jakarta')
        ->assertJsonMissingPath('data.tenant_id');
});
