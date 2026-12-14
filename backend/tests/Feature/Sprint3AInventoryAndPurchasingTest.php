<?php

declare(strict_types=1);

use App\Mail\PurchaseOrderMail;
use App\Models\User;
use Illuminate\Support\Carbon;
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
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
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

    $taUser = User::on('pgsql_super_admin')->withoutGlobalScopes()->findOrFail($env['ta_user_id']);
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

    $approvedDetailRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/opnames/{$opnameId}")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'APPROVED');
    expect($approvedDetailRes->json('data.approved_at'))->not->toBeNull();
    expect($approvedDetailRes->json('data.decided_at'))->toBe($approvedDetailRes->json('data.approved_at'));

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

    $showRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/transfers/{$transferId}");
    $showRes->assertStatus(200)
        ->assertJsonPath('data.id', $transferId)
        ->assertJsonPath('data.status', 'RESOLVED')
        ->assertJsonPath('data.origin_branch_code', 'JKT-01')
        ->assertJsonPath('data.destination_branch_code', 'BDG-02');
    expect($showRes->json('data.transfer_number'))->not->toBeEmpty();
    expect($showRes->json('data.created_by_name'))->not->toBeEmpty();
    expect($showRes->json('data.dispatched_by_name'))->not->toBeEmpty();
    expect($showRes->json('data.received_by_name'))->not->toBeEmpty();
    expect($showRes->json('data.lines'))->toHaveCount(1);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/transfers/00000000-0000-7000-8000-000000000000')
        ->assertStatus(404)
        ->assertJsonPath('error', 'TRANSFER_NOT_FOUND');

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
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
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
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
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
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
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
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
            'phone_number' => '081234567890',
        ]);
    $supWithoutEmailRes->assertStatus(201);
    $supWithoutEmailId = (string) $supWithoutEmailRes->json('data.id');

    $supWithEmailRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-WITH-EMAIL',
            'name' => 'PT Supplier Kopi Nusantara',
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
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
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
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
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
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

    $subPoRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit");
    $subPoRes->assertStatus(200);

    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/approvals/'.((string) $subPoRes->json('approval_item_id')).'/approve', ['version' => 1])
        ->assertStatus(200);

    loginAsEmail($this, $env['purchasing_email']);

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
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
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
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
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
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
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
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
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

it('filters deleted suppliers, allows read-only show, restores deleted suppliers, and blocks restore on active code conflict', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 's3asuprestore');
    loginAsEmail($this, $env['purchasing_email']);

    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-RST-01',
            'name' => 'PT Supplier Restore',
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}")
        ->assertStatus(200)
        ->assertJsonPath('status', 'deleted');

    $activeList = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/suppliers');
    $activeList->assertStatus(200)
        ->assertJsonPath('deleted_count', 1);
    expect(collect($activeList->json('data'))->pluck('id')->all())->not->toContain($supplierId);

    $deletedList = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/suppliers?status=deleted');
    $deletedList->assertStatus(200)
        ->assertJsonPath('deleted_count', 1);
    expect(collect($deletedList->json('data'))->pluck('id')->all())->toContain($supplierId);
    expect($deletedList->json('data.0.deleted_at'))->not->toBeNull();

    $showRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}");
    $showRes->assertStatus(200)
        ->assertJsonPath('data.id', $supplierId);
    expect($showRes->json('data.deleted_at'))->not->toBeNull();

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}")
        ->assertStatus(404);

    $restoreRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}/restore");
    $restoreRes->assertStatus(200)
        ->assertJsonPath('status', 'restored')
        ->assertJsonPath('data.id', $supplierId)
        ->assertJsonPath('data.deleted_at', null);

    $restoredList = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/suppliers');
    $restoredList->assertStatus(200)
        ->assertJsonPath('deleted_count', 0);
    expect(collect($restoredList->json('data'))->pluck('id')->all())->toContain($supplierId);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}")
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-RST-01',
            'name' => 'PT Supplier Pengganti',
            'pic_name' => 'Siti Aminah',
            'address' => 'Jl. Thamrin No. 2, Jakarta',
        ])
        ->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}/restore")
        ->assertStatus(409)
        ->assertJsonPath('error', 'SUPPLIER_CODE_CONFLICT');
});

it('paginates, sorts, and searches suppliers by email when page parameters are supplied', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 's3asuppage');
    loginAsEmail($this, $env['purchasing_email']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-PG-01',
            'name' => 'PT Alpha Supplier',
            'pic_name' => 'Andi Wijaya',
            'contact_email' => 'alpha@vendor.test',
            'address' => 'Jl. Merdeka No. 10, Jakarta',
            'payment_terms_days' => 14,
        ])
        ->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-PG-02',
            'name' => 'PT Beta Supplier',
            'pic_name' => 'Budi Hartono',
            'contact_email' => 'beta@vendor.test',
            'address' => 'Jl. Sudirman No. 20, Jakarta',
            'payment_terms_days' => 45,
        ])
        ->assertStatus(201);

    $page1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/suppliers?page=1&per_page=1&sort=payment_terms_days&dir=desc');
    $page1->assertStatus(200)
        ->assertJsonPath('pagination.current_page', 1)
        ->assertJsonPath('pagination.per_page', 1)
        ->assertJsonPath('pagination.total', 2)
        ->assertJsonPath('pagination.last_page', 2)
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.code', 'SUP-PG-02');

    $page2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/suppliers?page=2&per_page=1&sort=payment_terms_days&dir=desc');
    $page2->assertStatus(200)
        ->assertJsonPath('pagination.current_page', 2)
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.code', 'SUP-PG-01');

    $emailSearch = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/suppliers?q=beta%40vendor.test&page=1&per_page=10');
    $emailSearch->assertStatus(200)
        ->assertJsonPath('pagination.total', 1)
        ->assertJsonPath('data.0.code', 'SUP-PG-02');

    $unpaginated = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/suppliers');
    $unpaginated->assertStatus(200)
        ->assertJsonMissingPath('pagination')
        ->assertJsonCount(2, 'data');
});

it('paginates, searches, sorts, and serializes supplier and creator avatars on purchase orders index', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 's3apopag');
    loginAsEmail($this, $env['warehouse_a_email']);

    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-PO-PAG-01',
            'name' => 'Ethiopian Roasted Beans',
            'base_uom' => 'Bag',
            'default_sell_price' => 120000,
            'tax_rate' => 0.11,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    $supplierAvatar = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    $creatorAvatar = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    DB::connection('pgsql_super_admin')->table('users')
        ->where('email', $env['purchasing_email'])
        ->update(['avatar_data_url' => $creatorAvatar]);

    loginAsEmail($this, $env['purchasing_email']);
    $sup1Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-PO-01',
            'name' => 'PT Alpha Roastery',
            'pic_name' => 'Dewi Lestari',
            'address' => 'Jl. Asia Afrika No. 1, Bandung',
        ]);
    $sup1Res->assertStatus(201);
    $sup1Id = (string) $sup1Res->json('data.id');

    DB::connection('pgsql_super_admin')->table('suppliers')
        ->where('id', $sup1Id)
        ->update(['avatar_data_url' => $supplierAvatar]);

    $sup2Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-PO-02',
            'name' => 'PT Beta Packaging',
            'pic_name' => 'Andi Wijaya',
            'address' => 'Jl. Basuki Rahmat No. 5, Surabaya',
        ]);
    $sup2Res->assertStatus(201);
    $sup2Id = (string) $sup2Res->json('data.id');

    $po1Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $sup1Id,
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 2, 'unit_price' => 50000, 'tax_rate' => 0.11],
            ],
        ]);
    $po1Res->assertStatus(201);
    $po1Number = (string) $po1Res->json('data.po_number');

    $po2Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $sup2Id,
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 4, 'unit_price' => 60000, 'tax_rate' => 0.11],
            ],
        ]);
    $po2Res->assertStatus(201);
    $po2Id = (string) $po2Res->json('data.id');
    $po2Number = (string) $po2Res->json('data.po_number');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$po2Id}/cancel")
        ->assertStatus(200);

    $page1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/orders?page=1&per_page=1&sort=number&dir=desc');
    $page1->assertStatus(200)
        ->assertJsonPath('pagination.current_page', 1)
        ->assertJsonPath('pagination.per_page', 1)
        ->assertJsonPath('pagination.total', 2)
        ->assertJsonPath('pagination.last_page', 2)
        ->assertJsonPath('status_counts.ALL', 2)
        ->assertJsonPath('status_counts.DRAFT', 1)
        ->assertJsonPath('status_counts.CANCELLED', 1)
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.po_number', $po2Number)
        ->assertJsonPath('data.0.supplier_pic_name', 'Andi Wijaya')
        ->assertJsonPath('data.0.created_by_avatar_data_url', $creatorAvatar);

    $picSearch = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/orders?q=Dewi%20Lestari&page=1&per_page=10&sort=supplier&dir=asc');
    $picSearch->assertStatus(200)
        ->assertJsonPath('pagination.total', 1)
        ->assertJsonPath('status_counts.ALL', 1)
        ->assertJsonPath('data.0.po_number', $po1Number)
        ->assertJsonPath('data.0.supplier_pic_name', 'Dewi Lestari')
        ->assertJsonPath('data.0.supplier_avatar_data_url', $supplierAvatar)
        ->assertJsonPath('data.0.created_by_avatar_data_url', $creatorAvatar);

    $statusFilter = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/orders?status=DRAFT&page=1&per_page=10');
    $statusFilter->assertStatus(200)
        ->assertJsonPath('pagination.total', 1)
        ->assertJsonPath('status_counts.ALL', 2)
        ->assertJsonPath('data.0.po_number', $po1Number);
});

it('recalculates moving average cost and keeps GL inventory aligned on GRN reversal (B-16)', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 'b16norm');
    loginAsEmail($this, $env['warehouse_a_email']);

    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-B16-NORM',
            'name' => 'Single Origin Arabica 1kg',
            'base_uom' => 'Pack',
            'default_sell_price' => 280000,
            'tax_rate' => 0.11,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-B16-NORM',
            'name' => 'PT Kopi Valuation',
            'pic_name' => 'Rina Sari',
            'address' => 'Jl. Kebon Sirih No. 1, Jakarta',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $createAndApprovePo = function (int $unitPrice) use ($env, $supplierId, $productId): array {
        loginAsEmail($this, $env['purchasing_email']);
        $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/purchasing/orders', [
                'supplier_id' => $supplierId,
                'lines' => [
                    ['product_id' => $productId, 'ordered_qty' => 10, 'unit_price' => $unitPrice, 'tax_rate' => 0.11],
                ],
            ]);
        $poRes->assertStatus(201);
        $poId = (string) $poRes->json('data.id');
        $poLineId = (string) $poRes->json('data.lines.0.id');

        $subRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit");
        $subRes->assertStatus(200);

        loginAsEmail($this, $env['bm_email']);
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/approvals/'.((string) $subRes->json('approval_item_id')).'/approve', ['version' => 1])
            ->assertStatus(200);

        return [$poId, $poLineId];
    };

    [$po1Id, $po1LineId] = $createAndApprovePo(100000);
    loginAsEmail($this, $env['warehouse_a_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $po1Id,
            'lines' => [['purchase_order_line_id' => $po1LineId, 'received_qty' => 10]],
        ])
        ->assertStatus(201);

    [$po2Id, $po2LineId] = $createAndApprovePo(200000);
    loginAsEmail($this, $env['warehouse_a_email']);
    $grn2Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $po2Id,
            'lines' => [['purchase_order_line_id' => $po2LineId, 'received_qty' => 10]],
        ]);
    $grn2Res->assertStatus(201);
    $grn2Id = (string) $grn2Res->json('data.id');

    $blended = DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $env['tenant_id'])
        ->where('branch_id', $env['branch_a_id'])
        ->where('product_id', $productId)
        ->first(['on_hand_qty', 'avg_unit_cost']);
    expect((float) $blended->on_hand_qty)->toBe(20.0);
    expect((float) $blended->avg_unit_cost)->toBe(150000.0);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/grn/{$grn2Id}/reverse", [
            'reason' => 'Reversal GRN beda harga',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'REVERSED');

    $after = DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $env['tenant_id'])
        ->where('branch_id', $env['branch_a_id'])
        ->where('product_id', $productId)
        ->first(['on_hand_qty', 'avg_unit_cost']);
    expect((float) $after->on_hand_qty)->toBe(10.0);
    expect((float) $after->avg_unit_cost)->toBe(100000.0);

    $revMovement = DB::connection('pgsql_super_admin')->table('stock_movements')
        ->where('tenant_id', $env['tenant_id'])
        ->where('reference_id', $grn2Id)
        ->where('movement_type', 'GRN_REVERSAL')
        ->first();
    expect($revMovement)->not->toBeNull();
    expect((float) $revMovement->qty)->toBe(-10.0);
    expect((float) $revMovement->unit_cost)->toBe(200000.0);

    $glByCode = static fn (string $code): float => (float) DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines as jel')
        ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
        ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
        ->where('je.tenant_id', $env['tenant_id'])
        ->where('coa.code', $code)
        ->selectRaw('COALESCE(SUM(jel.debit - jel.credit), 0) as net')
        ->value('net');

    expect($glByCode('1130'))->toBe(1000000.0);
    expect($glByCode('5102'))->toBe(0.0);
    expect(abs($glByCode('2105') + 1000000.0))->toBeLessThan(0.01);
});

it('clamps negative residual value to COGS_VARIANCE on GRN reversal after partial consumption (B-16)', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 'b16clamp');
    loginAsEmail($this, $env['warehouse_a_email']);

    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-B16-CLAMP',
            'name' => 'House Blend Robusta 1kg',
            'base_uom' => 'Pack',
            'default_sell_price' => 250000,
            'tax_rate' => 0.11,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-B16-CLAMP',
            'name' => 'PT Robusta Nusantara',
            'pic_name' => 'Dian Pratama',
            'address' => 'Jl. Asia Afrika No. 9, Bandung',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $createReceiveGrn = function (int $unitPrice) use ($env, $supplierId, $productId): string {
        loginAsEmail($this, $env['purchasing_email']);
        $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/purchasing/orders', [
                'supplier_id' => $supplierId,
                'lines' => [
                    ['product_id' => $productId, 'ordered_qty' => 10, 'unit_price' => $unitPrice, 'tax_rate' => 0.11],
                ],
            ]);
        $poRes->assertStatus(201);
        $poId = (string) $poRes->json('data.id');
        $poLineId = (string) $poRes->json('data.lines.0.id');

        $subRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit");
        $subRes->assertStatus(200);

        loginAsEmail($this, $env['bm_email']);
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/approvals/'.((string) $subRes->json('approval_item_id')).'/approve', ['version' => 1])
            ->assertStatus(200);

        loginAsEmail($this, $env['warehouse_a_email']);
        $grnRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/purchasing/grn', [
                'purchase_order_id' => $poId,
                'lines' => [['purchase_order_line_id' => $poLineId, 'received_qty' => 10]],
            ]);
        $grnRes->assertStatus(201);

        return (string) $grnRes->json('data.id');
    };

    $createReceiveGrn(50000);
    $grn2Id = $createReceiveGrn(200000);

    // Consume 8 units via approved Stock Opname -> leaves 12 units @ Rp 125.000 (subledger = Rp 1.500.000)
    $opStart = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/opnames', ['notes' => 'Partial consumption']);
    $opStart->assertStatus(201);
    $opId = (string) $opStart->json('data.id');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/opnames/{$opId}/lines", [
            'lines' => [['product_id' => $productId, 'counted_qty' => 12]],
        ])
        ->assertStatus(200);
    $opSub = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/opnames/{$opId}/submit");
    $opSub->assertStatus(200);

    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/approvals/'.((string) $opSub->json('approval_item_id')).'/approve', ['version' => 1])
        ->assertStatus(200);

    loginAsEmail($this, $env['warehouse_a_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/grn/{$grn2Id}/reverse", [
            'reason' => 'Reversal setelah konsumsi sebagian',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'REVERSED');

    $after = DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $env['tenant_id'])
        ->where('branch_id', $env['branch_a_id'])
        ->where('product_id', $productId)
        ->first(['on_hand_qty', 'avg_unit_cost']);
    expect((float) $after->on_hand_qty)->toBe(2.0);
    expect((float) $after->avg_unit_cost)->toBe(0.0);

    $revJeLines = DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines as jel')
        ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
        ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
        ->where('je.tenant_id', $env['tenant_id'])
        ->where('je.source_type', 'REVERSAL')
        ->where('je.source_id', $grn2Id)
        ->select(['coa.code', 'jel.debit', 'jel.credit'])
        ->get()
        ->keyBy('code');

    expect((float) $revJeLines['1130']->credit)->toBe(1500000.0);
    expect((float) $revJeLines['5102']->credit)->toBe(500000.0);
    expect((float) $revJeLines['2105']->debit)->toBe(2000000.0);

    $netInventoryGl = (float) DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines as jel')
        ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
        ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
        ->where('je.tenant_id', $env['tenant_id'])
        ->where('coa.code', '1130')
        ->selectRaw('COALESCE(SUM(jel.debit - jel.credit), 0) as net')
        ->value('net');
    expect($netInventoryGl)->toBe(0.0);
});

it('guards active supplier bills per PO line and acquires shared 3-way match advisory lock on GRN reversal (B-17)', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 'b17guard');
    loginAsEmail($this, $env['warehouse_a_email']);

    $prodARes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-B17-A',
            'name' => 'Producto A 1kg',
            'base_uom' => 'Pack',
            'default_sell_price' => 150000,
            'tax_rate' => 0.11,
        ]);
    $prodARes->assertStatus(201);
    $prodAId = (string) $prodARes->json('data.id');

    $prodBRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-B17-B',
            'name' => 'Producto B 1kg',
            'base_uom' => 'Pack',
            'default_sell_price' => 150000,
            'tax_rate' => 0.11,
        ]);
    $prodBRes->assertStatus(201);
    $prodBId = (string) $prodBRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-B17',
            'name' => 'PT Multi Line Vendor',
            'pic_name' => 'Hendra Wijaya',
            'address' => 'Jl. Diponegoro No. 12, Jakarta',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $prodAId, 'ordered_qty' => 10, 'unit_price' => 100000, 'tax_rate' => 0.11],
                ['product_id' => $prodBId, 'ordered_qty' => 10, 'unit_price' => 100000, 'tax_rate' => 0.11],
            ],
        ]);
    $poRes->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    $lineAId = (string) collect($poRes->json('data.lines'))->firstWhere('product_id', $prodAId)['id'];
    $lineBId = (string) collect($poRes->json('data.lines'))->firstWhere('product_id', $prodBId)['id'];

    $subPo = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit");
    $subPo->assertStatus(200);

    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/approvals/'.((string) $subPo->json('approval_item_id')).'/approve', ['version' => 1])
        ->assertStatus(200);

    loginAsEmail($this, $env['warehouse_a_email']);
    $grnARes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'lines' => [['purchase_order_line_id' => $lineAId, 'received_qty' => 10]],
        ]);
    $grnARes->assertStatus(201);
    $grnAId = (string) $grnARes->json('data.id');

    $grnBRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'lines' => [['purchase_order_line_id' => $lineBId, 'received_qty' => 10]],
        ]);
    $grnBRes->assertStatus(201);
    $grnBId = (string) $grnBRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $billRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'purchase_order_id' => $poId,
            'due_date' => '2026-12-30',
            'lines' => [
                [
                    'purchase_order_line_id' => $lineAId,
                    'product_id' => $prodAId,
                    'description' => 'Producto A 1kg',
                    'qty' => 10,
                    'unit_price' => 100000,
                    'tax_rate' => 0.11,
                ],
            ],
        ]);
    $billRes->assertStatus(201);
    $billId = (string) $billRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$billId}/submit")
        ->assertStatus(200);

    loginAsEmail($this, $env['warehouse_a_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/grn/{$grnAId}/reverse", [
            'reason' => 'Reversal GRN line A yang sudah ditagihkan',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'GRN_LINKED_TO_SUPPLIER_BILL');

    /** @var list<array{sql: string, bindings: list<mixed>}> $capturedQueries */
    $capturedQueries = [];
    DB::listen(static function ($query) use (&$capturedQueries): void {
        $capturedQueries[] = [
            'sql' => $query->sql,
            'bindings' => $query->bindings,
        ];
    });

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/grn/{$grnBId}/reverse", [
            'reason' => 'Reversal GRN line B yang belum ditagihkan',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'REVERSED');

    $advisoryLocks = array_values(array_filter(
        $capturedQueries,
        static fn (array $q): bool => str_contains($q['sql'], 'pg_advisory_xact_lock')
            && in_array("po_three_way_match:{$poId}", $q['bindings'], true),
    ));
    expect($advisoryLocks)->not->toBeEmpty();
});

it('replays mutating purchasing restore and cancel POST endpoints with Idempotency-Key (S-01)', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 's01idem');
    loginAsEmail($this, $env['warehouse_a_email']);

    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-S01-IDEM',
            'name' => 'Kopi Idempotent 1kg',
            'base_uom' => 'Pack',
            'default_sell_price' => 120000,
            'tax_rate' => 0.11,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-S01',
            'name' => 'PT Idempotent Supply',
            'pic_name' => 'Rina Kartika',
            'address' => 'Jl. Merdeka No. 10, Jakarta',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}")
        ->assertStatus(200);

    $restoreKey = 'w22-restore-'.$supplierId;
    $restore1 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $restoreKey])
        ->postJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}/restore");
    $restore1->assertStatus(200)->assertJsonPath('status', 'restored');

    $restore2 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $restoreKey])
        ->postJson("https://app.japra.com/api/purchasing/suppliers/{$supplierId}/restore");
    $restore2->assertStatus(200)->assertJsonPath('status', 'restored');
    expect($restore2->headers->get('X-Idempotency-Replay'))->toBe('true');

    $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 2, 'unit_price' => 80000, 'tax_rate' => 0.11],
            ],
        ]);
    $poRes->assertStatus(201);
    $poId = (string) $poRes->json('data.id');

    $poCancelKey = 'w22-po-cancel-'.$poId;
    $poCancel1 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $poCancelKey])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/cancel");
    $poCancel1->assertStatus(200)->assertJsonPath('data.status', 'CANCELLED');

    $poCancel2 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $poCancelKey])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/cancel");
    $poCancel2->assertStatus(200)->assertJsonPath('data.status', 'CANCELLED');
    expect($poCancel2->headers->get('X-Idempotency-Replay'))->toBe('true');

    $billRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'due_date' => '2026-12-30',
            'lines' => [
                ['product_id' => $productId, 'description' => 'Biaya Kargo', 'qty' => 1, 'unit_price' => 50000, 'tax_rate' => 0.11],
            ],
        ]);
    $billRes->assertStatus(201);
    $billId = (string) $billRes->json('data.id');

    $billCancelKey = 'w22-bill-cancel-'.$billId;
    $billCancel1 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $billCancelKey])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$billId}/cancel");
    $billCancel1->assertStatus(200)->assertJsonPath('data.status', 'CANCELLED');

    $billCancel2 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $billCancelKey])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$billId}/cancel");
    $billCancel2->assertStatus(200)->assertJsonPath('data.status', 'CANCELLED');
    expect($billCancel2->headers->get('X-Idempotency-Replay'))->toBe('true');
});

it('escapes SQL LIKE wildcard metacharacters in all purchasing search endpoints (O-01)', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 'o01escape');
    loginAsEmail($this, $env['warehouse_a_email']);

    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-O01-BASE',
            'name' => 'Produk Standar Search',
            'base_uom' => 'Pack',
            'default_sell_price' => 100000,
            'tax_rate' => 0.11,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supPlainRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUPNORM01',
            'name' => 'PT Kopi Normal',
            'pic_name' => 'Andi Biasa',
            'address' => 'Jl. Melati No. 1, Jakarta',
        ]);
    $supPlainRes->assertStatus(201);
    $supPlainId = (string) $supPlainRes->json('data.id');

    $supSpecialRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUPSPEC01',
            'name' => 'PT Diskon 50%_\\Jaya',
            'pic_name' => 'Budi Khusus',
            'address' => 'Jl. Anggrek No. 2, Jakarta',
        ]);
    $supSpecialRes->assertStatus(201);
    $supSpecialId = (string) $supSpecialRes->json('data.id');

    $poPlainRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supPlainId,
            'notes' => 'Order reguler biasa',
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 10, 'unit_price' => 50000, 'tax_rate' => 0.11],
            ],
        ]);
    $poPlainRes->assertStatus(201);
    $poPlainId = (string) $poPlainRes->json('data.id');
    $poPlainLineId = (string) $poPlainRes->json('data.lines.0.id');

    $poSpecialRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supPlainId,
            'notes' => 'Promo 50%_\\Batch',
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 5, 'unit_price' => 50000, 'tax_rate' => 0.11],
            ],
        ]);
    $poSpecialRes->assertStatus(201);
    $poSpecialId = (string) $poSpecialRes->json('data.id');

    $subPoPlain = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poPlainId}/submit");
    $subPoPlain->assertStatus(200);

    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/approvals/'.((string) $subPoPlain->json('approval_item_id')).'/approve', ['version' => 1])
        ->assertStatus(200);

    loginAsEmail($this, $env['warehouse_a_email']);
    $grnPlainRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poPlainId,
            'vendor_delivery_no' => 'SJ-NORMAL-01',
            'lines' => [['purchase_order_line_id' => $poPlainLineId, 'received_qty' => 4]],
        ]);
    $grnPlainRes->assertStatus(201);
    $grnPlainId = (string) $grnPlainRes->json('data.id');

    $grnSpecialRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poPlainId,
            'vendor_delivery_no' => 'SJ-50%_\\01',
            'lines' => [['purchase_order_line_id' => $poPlainLineId, 'received_qty' => 4]],
        ]);
    $grnSpecialRes->assertStatus(201);
    $grnSpecialId = (string) $grnSpecialRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $billPlainRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supPlainId,
            'purchase_order_id' => $poPlainId,
            'vendor_invoice_no' => 'INV-NORMAL-01',
            'due_date' => '2026-12-30',
            'lines' => [['description' => 'Tagihan biasa', 'qty' => 2, 'unit_price' => 50000, 'tax_rate' => 0.11]],
        ]);
    $billPlainRes->assertStatus(201);
    $billPlainId = (string) $billPlainRes->json('data.id');

    $billSpecialRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supPlainId,
            'purchase_order_id' => $poPlainId,
            'vendor_invoice_no' => 'INV-50%_\\01',
            'due_date' => '2026-12-30',
            'lines' => [['description' => 'Tagihan khusus', 'qty' => 2, 'unit_price' => 50000, 'tax_rate' => 0.11]],
        ]);
    $billSpecialRes->assertStatus(201);
    $billSpecialId = (string) $billSpecialRes->json('data.id');

    foreach (['%', '_', '\\'] as $wildcard) {
        $qs = http_build_query(['q' => $wildcard]);

        $supSearch = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/purchasing/suppliers?{$qs}");
        $supSearch->assertStatus(200);
        expect(collect($supSearch->json('data'))->pluck('id')->all())->toBe([$supSpecialId]);
        expect(collect($supSearch->json('data'))->pluck('id')->all())->not->toContain($supPlainId);

        $poSearch = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/purchasing/orders?{$qs}");
        $poSearch->assertStatus(200);
        expect(collect($poSearch->json('data'))->pluck('id')->all())->toBe([$poSpecialId]);
        expect(collect($poSearch->json('data'))->pluck('id')->all())->not->toContain($poPlainId);

        $grnSearch = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/purchasing/grn?{$qs}");
        $grnSearch->assertStatus(200);
        expect(collect($grnSearch->json('data'))->pluck('id')->all())->toBe([$grnSpecialId]);
        expect(collect($grnSearch->json('data'))->pluck('id')->all())->not->toContain($grnPlainId);

        $billSearch = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/purchasing/bills?{$qs}");
        $billSearch->assertStatus(200);
        expect(collect($billSearch->json('data'))->pluck('id')->all())->toBe([$billSpecialId]);
        expect(collect($billSearch->json('data'))->pluck('id')->all())->not->toContain($billPlainId);
    }
});

test('S-02: single-document purchasing routes authorize RBAC and branch scope before lookup to prevent existence oracles', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 's3as02');

    // Create Branch B Purchasing, Branch A Accountant, and a Dashboard-only custom role user
    $rolesRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $rolesByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $dupRoleRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/roles/duplicate', [
            'base_role_code' => 'WAREHOUSE_STAFF',
            'name' => 'Dashboard Viewer Only',
            'permission_codes' => ['dashboard.view'],
        ]);
    $dupRoleRes->assertStatus(201);
    $viewerOnlyRoleId = (string) $dupRoleRes->json('role.id');

    $purchasingBEmail = 's3as02.po.b@example.test';
    $accountantEmail = 's3as02.acc.a@example.test';
    $viewerOnlyEmail = 's3as02.viewer@example.test';

    foreach ([
        ['Purchasing BDG', $purchasingBEmail, $env['branch_b_id'], $rolesByCode['PURCHASING']],
        ['Accountant JKT', $accountantEmail, $env['branch_a_id'], $rolesByCode['ACCOUNTANT']],
        ['Viewer Only JKT', $viewerOnlyEmail, $env['branch_a_id'], $viewerOnlyRoleId],
    ] as [$fullName, $email, $branchId, $roleId]) {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => $fullName,
                'credential_method' => 'EMAIL',
                'email' => $email,
                'branch_id' => $branchId,
                'role_ids' => [$roleId],
                'password' => 'StrongPass#2026',
            ])
            ->assertStatus(201);
    }

    // Seed Product, Supplier, Draft PO, Approved PO + Posted GRN, PO-linked Draft Bill, and Standalone Draft Bill in Branch A
    loginAsEmail($this, $env['warehouse_a_email']);
    $productRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-S02-01',
            'name' => 'Produk Oracle Guard',
            'base_uom' => 'PCS',
            'default_sell_price' => 50000,
        ]);
    $productRes->assertStatus(201);
    $productId = (string) $productRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-S02-01',
            'name' => 'PT Oracle Guard Supplier',
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
            'contact_email' => 'oracle@supplier.test',
            'phone_number' => '+6281234567890',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $draftPoRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [['product_id' => $productId, 'ordered_qty' => 5, 'unit_price' => 20000, 'tax_rate' => 0.11]],
        ]);
    $draftPoRes->assertStatus(201);
    $draftPoId = (string) $draftPoRes->json('data.id');

    $approvedPoRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [['product_id' => $productId, 'ordered_qty' => 5, 'unit_price' => 20000, 'tax_rate' => 0.11]],
        ]);
    $approvedPoRes->assertStatus(201);
    $approvedPoId = (string) $approvedPoRes->json('data.id');
    $approvedPoLineId = (string) $approvedPoRes->json('data.lines.0.id');

    $submitPoRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$approvedPoId}/submit");
    $submitPoRes->assertStatus(200);

    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/approvals/'.((string) $submitPoRes->json('approval_item_id')).'/approve', ['version' => 1])
        ->assertStatus(200);

    loginAsEmail($this, $env['warehouse_a_email']);
    $grnRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $approvedPoId,
            'vendor_delivery_no' => 'SJ-S02-01',
            'lines' => [['purchase_order_line_id' => $approvedPoLineId, 'received_qty' => 5]],
        ]);
    $grnRes->assertStatus(201);
    $grnId = (string) $grnRes->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $poBillRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'purchase_order_id' => $approvedPoId,
            'vendor_invoice_no' => 'INV-S02-PO',
            'due_date' => '2026-12-30',
            'lines' => [['description' => 'Tagihan PO', 'qty' => 2, 'unit_price' => 20000, 'tax_rate' => 0.11]],
        ]);
    $poBillRes->assertStatus(201);
    $poBillId = (string) $poBillRes->json('data.id');

    loginAsEmail($this, $accountantEmail);
    $standaloneBillRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'vendor_invoice_no' => 'INV-S02-STD',
            'due_date' => '2026-12-30',
            'lines' => [['description' => 'Tagihan Jasa', 'qty' => 1, 'unit_price' => 50000, 'tax_rate' => 0]],
        ]);
    $standaloneBillRes->assertStatus(201);
    $standaloneBillId = (string) $standaloneBillRes->json('data.id');

    $missingId = Uuid::v7()->toRfc4122();
    $callEndpoint = function (string $method, string $path, array $payload = []) {
        return match ($method) {
            'GET' => $this->withHeaders(['Host' => 'app.japra.com'])->getJson("https://app.japra.com/api/purchasing/{$path}"),
            'PATCH' => $this->withHeaders(['Host' => 'app.japra.com'])->patchJson("https://app.japra.com/api/purchasing/{$path}", $payload),
            'POST' => $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/{$path}", $payload),
        };
    };

    $allTenRoutes = [
        ['PATCH', "orders/{$draftPoId}", "orders/{$missingId}", ['notes' => 'Probe']],
        ['POST', "orders/{$draftPoId}/submit", "orders/{$missingId}/submit", []],
        ['POST', "orders/{$draftPoId}/cancel", "orders/{$missingId}/cancel", []],
        ['GET', "orders/{$approvedPoId}/pdf", "orders/{$missingId}/pdf", []],
        ['POST', "orders/{$approvedPoId}/send-email", "orders/{$missingId}/send-email", ['recipient_email' => 'probe@supplier.test']],
        ['POST', "orders/{$approvedPoId}/whatsapp-link", "orders/{$missingId}/whatsapp-link", ['recipient_phone' => '6281234567890']],
        ['POST', "grn/{$grnId}/reverse", "grn/{$missingId}/reverse", ['reason' => 'Probe reversal reason']],
        ['PATCH', "bills/{$poBillId}", "bills/{$missingId}", ['notes' => 'Probe']],
        ['POST', "bills/{$poBillId}/submit", "bills/{$missingId}/submit", []],
        ['POST', "bills/{$poBillId}/cancel", "bills/{$missingId}/cancel", []],
    ];

    // 1. Unauthorized role (Dashboard Viewer Only) gets 403 across all 10 routes for BOTH existing & random UUIDs
    loginAsEmail($this, $viewerOnlyEmail);
    foreach ($allTenRoutes as [$method, $existingPath, $missingPath, $payload]) {
        $callEndpoint($method, $existingPath, $payload)->assertStatus(403)->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');
        $callEndpoint($method, $missingPath, $payload)->assertStatus(403)->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');
    }

    // 2. Cross-branch authorized actors get 404 identically for valid Branch A UUIDs & random non-existent UUIDs
    loginAsEmail($this, $purchasingBEmail);
    foreach ([
        ['PATCH', "orders/{$draftPoId}", "orders/{$missingId}", ['notes' => 'Probe']],
        ['POST', "orders/{$draftPoId}/submit", "orders/{$missingId}/submit", []],
        ['POST', "orders/{$draftPoId}/cancel", "orders/{$missingId}/cancel", []],
        ['GET', "orders/{$approvedPoId}/pdf", "orders/{$missingId}/pdf", []],
        ['POST', "orders/{$approvedPoId}/send-email", "orders/{$missingId}/send-email", ['recipient_email' => 'probe@supplier.test']],
        ['POST', "orders/{$approvedPoId}/whatsapp-link", "orders/{$missingId}/whatsapp-link", ['recipient_phone' => '6281234567890']],
        ['PATCH', "bills/{$poBillId}", "bills/{$missingId}", ['notes' => 'Probe']],
        ['POST', "bills/{$poBillId}/submit", "bills/{$missingId}/submit", []],
        ['POST', "bills/{$poBillId}/cancel", "bills/{$missingId}/cancel", []],
    ] as [$method, $existingPath, $missingPath, $payload]) {
        $callEndpoint($method, $existingPath, $payload)->assertStatus(404);
        $callEndpoint($method, $missingPath, $payload)->assertStatus(404);
    }

    loginAsEmail($this, $env['warehouse_b_email']);
    $callEndpoint('POST', "grn/{$grnId}/reverse", ['reason' => 'Cross branch probe'])->assertStatus(404)->assertJsonPath('error', 'GRN_NOT_FOUND');
    $callEndpoint('POST', "grn/{$missingId}/reverse", ['reason' => 'Cross branch probe'])->assertStatus(404)->assertJsonPath('error', 'GRN_NOT_FOUND');

    // 3. Tenant Admin in STRICT View-Only gets 403 on all 9 mutating routes even for random UUIDs, while PDF read returns 200 (existing) / 404 (missing)
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout');
    $taUser = User::on('pgsql_super_admin')->withoutGlobalScopes()->findOrFail($env['ta_user_id']);
    foreach ($allTenRoutes as [$method, $existingPath, $missingPath, $payload]) {
        if ($method === 'GET') {
            $this->actingAs($taUser, 'web');
            $callEndpoint($method, $existingPath)->assertStatus(200);
            $this->actingAs($taUser, 'web');
            $callEndpoint($method, $missingPath)->assertStatus(404);

            continue;
        }

        $this->actingAs($taUser, 'web');
        $callEndpoint($method, $existingPath, $payload)->assertStatus(403);
        $this->actingAs($taUser, 'web');
        $callEndpoint($method, $missingPath, $payload)->assertStatus(403);
    }

    // 4. Same-branch Accountant is blocked (403) on PO-linked bill mutations but permitted (200) on standalone bill draft update & cancel
    loginAsEmail($this, $accountantEmail);
    $callEndpoint('PATCH', "bills/{$poBillId}", ['notes' => 'Blocked PO bill edit'])->assertStatus(403)->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');
    $callEndpoint('POST', "bills/{$poBillId}/submit")->assertStatus(403)->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');
    $callEndpoint('POST', "bills/{$poBillId}/cancel")->assertStatus(403)->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $callEndpoint('PATCH', "bills/{$standaloneBillId}", ['notes' => 'Updated standalone bill'])->assertStatus(200);
    $callEndpoint('POST', "bills/{$standaloneBillId}/cancel")->assertStatus(200)->assertJsonPath('data.status', 'CANCELLED');
});

it('batch-loads PO line products/UoMs, rejects invalid products or UoMs, and derives conversion server-side (B-13)', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 'b13uom');
    loginAsEmail($this, $env['warehouse_a_email']);

    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-B13-01',
            'name' => 'Gula Aren Organik',
            'base_uom' => 'PCS',
            'default_sell_price' => 25000,
            'tax_rate' => 0.11,
            'uoms' => [
                ['uom_name' => 'Box', 'conversion_to_base' => 12],
            ],
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    $prod2Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-B13-02',
            'name' => 'Susu Oat Barista',
            'base_uom' => 'Carton',
            'default_sell_price' => 45000,
            'tax_rate' => 0.11,
        ]);
    $prod2Res->assertStatus(201);
    $product2Id = (string) $prod2Res->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-B13-01',
            'name' => 'PT Supplier B13',
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
        ])
        ->assertStatus(201)
        ->json('data.id');

    // Unknown product_id returns 422 PRODUCT_NOT_FOUND
    $missingProdId = Uuid::v7()->toRfc4122();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supId,
            'lines' => [
                ['product_id' => $missingProdId, 'uom_name' => 'PCS', 'ordered_qty' => 2, 'unit_price' => 10000],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'PRODUCT_NOT_FOUND');

    // Unconfigured UoM returns 422 INVALID_PRODUCT_UOM even when client supplies conversion_to_base
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supId,
            'lines' => [
                ['product_id' => $productId, 'uom_name' => 'PALLET', 'conversion_to_base' => 99, 'ordered_qty' => 1, 'unit_price' => 100000],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_PRODUCT_UOM');

    // Case-insensitive UoM & base_uom matching + strictly server-derived conversion_to_base + batched queries
    $conn = DB::connection('pgsql_write');
    $conn->flushQueryLog();
    $conn->enableQueryLog();

    $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supId,
            'lines' => [
                ['product_id' => $productId, 'uom_name' => 'box', 'conversion_to_base' => 999, 'ordered_qty' => 2, 'unit_price' => 120000],
                ['product_id' => $productId, 'uom_name' => 'pcs', 'conversion_to_base' => 50, 'ordered_qty' => 5, 'unit_price' => 10000],
                ['product_id' => $product2Id, 'uom_name' => 'carton', 'conversion_to_base' => 77, 'ordered_qty' => 3, 'unit_price' => 30000],
                ['product_id' => $product2Id, 'uom_name' => 'Carton', 'conversion_to_base' => 12, 'ordered_qty' => 1, 'unit_price' => 30000],
            ],
        ]);
    $queries = $conn->getQueryLog();
    $conn->disableQueryLog();

    $poRes->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    expect($poRes->json('data.lines.0.uom_name'))->toBe('Box');
    expect((float) $poRes->json('data.lines.0.conversion_to_base'))->toBe(12.0);
    expect($poRes->json('data.lines.1.uom_name'))->toBe('PCS');
    expect((float) $poRes->json('data.lines.1.conversion_to_base'))->toBe(1.0);
    expect($poRes->json('data.lines.2.uom_name'))->toBe('Carton');
    expect((float) $poRes->json('data.lines.2.conversion_to_base'))->toBe(1.0);
    expect($poRes->json('data.lines.3.uom_name'))->toBe('Carton');
    expect((float) $poRes->json('data.lines.3.conversion_to_base'))->toBe(1.0);

    $productQueries = collect($queries)->filter(
        static fn (array $q): bool => str_contains(strtolower($q['query']), 'from "products"'),
    )->values();
    $uomQueries = collect($queries)->filter(
        static fn (array $q): bool => str_contains(strtolower($q['query']), 'from "product_uoms"'),
    )->values();
    expect($uomQueries->count())->toBe(1);
    expect($productQueries->count())->toBeLessThanOrEqual(3);
    foreach ($productQueries as $query) {
        expect(strtolower($query['query']))->toContain(' in (');
    }

    // Draft update rejects unknown product & invalid UoM cleanly without deleting existing lines
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/orders/{$poId}", [
            'lines' => [
                ['product_id' => $missingProdId, 'uom_name' => 'PCS', 'ordered_qty' => 1, 'unit_price' => 10000],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'PRODUCT_NOT_FOUND');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/orders/{$poId}", [
            'lines' => [
                ['product_id' => $productId, 'uom_name' => 'PALLET', 'conversion_to_base' => 99, 'ordered_qty' => 1, 'unit_price' => 10000],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_PRODUCT_UOM');

    $afterFailedPatch = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/orders/{$poId}")
        ->assertStatus(200);
    expect(count($afterFailedPatch->json('data.lines')))->toBe(4);
});

it('rejects duplicate supplier code cleanly and blocks deleting suppliers with pending bank change approvals (B-14)', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 'b14sup');
    loginAsEmail($this, $env['purchasing_email']);

    $supId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-B14-01',
            'name' => 'PT B14 Mandiri',
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
            'bank_code' => 'BCA',
            'bank_account_number' => '111222333',
            'bank_account_holder' => 'PT B14 Mandiri',
        ])
        ->assertStatus(201)
        ->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'sup-b14-01',
            'name' => 'PT B14 Duplicate',
            'pic_name' => 'Andi',
            'address' => 'Jl. Thamrin No. 2, Jakarta',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'DUPLICATE_SUPPLIER_CODE');

    // Submit bank account change -> status becomes PENDING_APPROVAL
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/suppliers/{$supId}", [
            'bank_account_number' => '999888777',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.bank_change_status', 'PENDING_APPROVAL');

    // Soft-delete is blocked with 409 BANK_CHANGE_PENDING while bank change approval is open
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/purchasing/suppliers/{$supId}")
        ->assertStatus(409)
        ->assertJsonPath('error', 'BANK_CHANGE_PENDING');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/suppliers/{$supId}")
        ->assertStatus(200)
        ->assertJsonPath('data.deleted_at', null);

    // Approve bank change as BM -> delete succeeds cleanly
    loginAsEmail($this, $env['bm_email']);
    $inbox = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=pending')
        ->assertStatus(200);
    $bankApprovalId = (string) collect($inbox->json('items'))
        ->firstWhere('subject_id', $supId)['id'];
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$bankApprovalId}/approve", ['version' => 1])
        ->assertStatus(200);

    loginAsEmail($this, $env['purchasing_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/purchasing/suppliers/{$supId}")
        ->assertStatus(200)
        ->assertJsonPath('status', 'deleted');
});

it('enforces PO status, PO supplier parity, and line PO-reference cleanup when creating or updating supplier bills (B-18)', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 'b18bill');
    loginAsEmail($this, $env['warehouse_a_email']);

    $productId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-B18-01',
            'name' => 'Matcha Powder',
            'base_uom' => 'Pack',
            'default_sell_price' => 90000,
            'tax_rate' => 0.11,
        ])
        ->assertStatus(201)
        ->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supplierAId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-B18-A',
            'name' => 'PT Vendor A',
            'pic_name' => 'Budi',
            'address' => 'Jl. Sudirman 1, Jakarta',
        ])
        ->assertStatus(201)
        ->json('data.id');

    $supplierBId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-B18-B',
            'name' => 'PT Vendor B',
            'pic_name' => 'Siti',
            'address' => 'Jl. Sudirman 2, Jakarta',
        ])
        ->assertStatus(201)
        ->json('data.id');

    $draftPoRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierAId,
            'lines' => [['product_id' => $productId, 'ordered_qty' => 3, 'unit_price' => 50000]],
        ])->assertStatus(201);
    $draftPoId = (string) $draftPoRes->json('data.id');

    $pendingPoRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierAId,
            'lines' => [['product_id' => $productId, 'ordered_qty' => 3, 'unit_price' => 50000]],
        ])->assertStatus(201);
    $pendingPoId = (string) $pendingPoRes->json('data.id');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$pendingPoId}/submit")
        ->assertStatus(200);

    $cancelledPoRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierAId,
            'lines' => [['product_id' => $productId, 'ordered_qty' => 3, 'unit_price' => 50000]],
        ])->assertStatus(201);
    $cancelledPoId = (string) $cancelledPoRes->json('data.id');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$cancelledPoId}/cancel")
        ->assertStatus(200);

    $approvedPo1Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierAId,
            'lines' => [['product_id' => $productId, 'ordered_qty' => 5, 'unit_price' => 50000]],
        ])->assertStatus(201);
    $approvedPo1Id = (string) $approvedPo1Res->json('data.id');
    $approvedPo1LineId = (string) $approvedPo1Res->json('data.lines.0.id');
    $sub1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$approvedPo1Id}/submit")
        ->assertStatus(200);

    $approvedPo2Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierAId,
            'lines' => [['product_id' => $productId, 'ordered_qty' => 5, 'unit_price' => 50000]],
        ])->assertStatus(201);
    $approvedPo2Id = (string) $approvedPo2Res->json('data.id');
    $sub2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$approvedPo2Id}/submit")
        ->assertStatus(200);

    loginAsEmail($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/approvals/'.((string) $sub1->json('approval_item_id')).'/approve', ['version' => 1])
        ->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/approvals/'.((string) $sub2->json('approval_item_id')).'/approve', ['version' => 1])
        ->assertStatus(200);

    loginAsEmail($this, $env['purchasing_email']);

    // Non-billable PO statuses return 422 PO_NOT_BILLABLE
    foreach ([$draftPoId, $pendingPoId, $cancelledPoId] as $nonBillablePoId) {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/purchasing/bills', [
                'supplier_id' => $supplierAId,
                'purchase_order_id' => $nonBillablePoId,
                'due_date' => '2026-12-30',
                'lines' => [['description' => 'Non-billable PO test', 'qty' => 1, 'unit_price' => 50000]],
            ])
            ->assertStatus(422)
            ->assertJsonPath('error', 'PO_NOT_BILLABLE');
    }

    // Wrong supplier against approved PO returns 422 PO_SUPPLIER_MISMATCH
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierBId,
            'purchase_order_id' => $approvedPo1Id,
            'due_date' => '2026-12-30',
            'lines' => [['description' => 'Wrong supplier PO', 'qty' => 1, 'unit_price' => 50000]],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'PO_SUPPLIER_MISMATCH');

    // Create valid PO-linked bill with purchase_order_line_id
    $billRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierAId,
            'purchase_order_id' => $approvedPo1Id,
            'due_date' => '2026-12-30',
            'lines' => [[
                'purchase_order_line_id' => $approvedPo1LineId,
                'product_id' => $productId,
                'description' => 'Matcha Powder',
                'qty' => 5,
                'unit_price' => 50000,
            ]],
        ])
        ->assertStatus(201);
    $billId = (string) $billRes->json('data.id');
    expect($billRes->json('data.lines.0.purchase_order_line_id'))->toBe($approvedPo1LineId);

    // Supplier-only PATCH changing supplier_id to Supplier B is blocked with 422 PO_SUPPLIER_MISMATCH
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/bills/{$billId}", [
            'supplier_id' => $supplierBId,
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'PO_SUPPLIER_MISMATCH');

    // Switching purchase_order_id to approvedPo2 without lines clears stale purchase_order_line_id
    $switchPoRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/bills/{$billId}", [
            'purchase_order_id' => $approvedPo2Id,
        ])
        ->assertStatus(200);
    expect($switchPoRes->json('data.purchase_order_id'))->toBe($approvedPo2Id);
    expect($switchPoRes->json('data.lines.0.purchase_order_line_id'))->toBeNull();

    // Re-link approvedPo1 + line_id then unlink purchase_order_id => null without lines clears purchase_order_line_id
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/bills/{$billId}", [
            'purchase_order_id' => $approvedPo1Id,
            'lines' => [[
                'purchase_order_line_id' => $approvedPo1LineId,
                'product_id' => $productId,
                'description' => 'Matcha Powder',
                'qty' => 5,
                'unit_price' => 50000,
            ]],
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.lines.0.purchase_order_line_id', $approvedPo1LineId);

    $unlinkRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/bills/{$billId}", [
            'purchase_order_id' => null,
        ])
        ->assertStatus(200);
    expect($unlinkRes->json('data.purchase_order_id'))->toBeNull();
    expect($unlinkRes->json('data.lines.0.purchase_order_line_id'))->toBeNull();
});

it('rejects zero and negative unit_price on purchase order and supplier bill create and update (B-04)', function (): void {
    $env = bootstrapSprint3AWorkspace($this, 'b04price');
    loginAsEmail($this, $env['warehouse_a_email']);

    $productId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-B04-01',
            'name' => 'Sencha Leaves',
            'base_uom' => 'Pack',
            'default_sell_price' => 80000,
            'tax_rate' => 0.11,
        ])
        ->assertStatus(201)
        ->json('data.id');

    loginAsEmail($this, $env['purchasing_email']);
    $supplierId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-B04-01',
            'name' => 'PT Harga Positif',
            'pic_name' => 'Andi',
            'address' => 'Jl. Kebon Jeruk 5, Jakarta',
        ])
        ->assertStatus(201)
        ->json('data.id');

    foreach ([0, -1] as $invalidPrice) {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/purchasing/orders', [
                'supplier_id' => $supplierId,
                'lines' => [[
                    'product_id' => $productId,
                    'ordered_qty' => 2,
                    'unit_price' => $invalidPrice,
                ]],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['lines.0.unit_price']);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/purchasing/bills', [
                'supplier_id' => $supplierId,
                'due_date' => '2026-12-30',
                'lines' => [[
                    'description' => 'Zero or negative bill item',
                    'qty' => 2,
                    'unit_price' => $invalidPrice,
                ]],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['lines.0.unit_price']);
    }

    $poId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [[
                'product_id' => $productId,
                'ordered_qty' => 2,
                'unit_price' => 10000,
            ]],
        ])
        ->assertStatus(201)
        ->json('data.id');

    $billId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'due_date' => '2026-12-30',
            'lines' => [[
                'description' => 'Valid Draft Bill Item',
                'qty' => 2,
                'unit_price' => 10000,
            ]],
        ])
        ->assertStatus(201)
        ->json('data.id');

    foreach ([0, -1] as $invalidPrice) {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->patchJson("https://app.japra.com/api/purchasing/orders/{$poId}", [
                'lines' => [[
                    'product_id' => $productId,
                    'ordered_qty' => 2,
                    'unit_price' => $invalidPrice,
                ]],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['lines.0.unit_price']);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->patchJson("https://app.japra.com/api/purchasing/bills/{$billId}", [
                'lines' => [[
                    'description' => 'Updated Invalid Price',
                    'qty' => 2,
                    'unit_price' => $invalidPrice,
                ]],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['lines.0.unit_price']);
    }

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/orders/{$poId}", [
            'lines' => [[
                'product_id' => $productId,
                'ordered_qty' => 2,
                'unit_price' => 1,
            ]],
        ])
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/purchasing/bills/{$billId}", [
            'lines' => [[
                'description' => 'Minimum Positive Price',
                'qty' => 2,
                'unit_price' => 1,
            ]],
        ])
        ->assertStatus(200);
});

it('has composite purchasing indexes in PostgreSQL pg_indexes (O-02)', function (): void {
    $expectedIndexes = [
        'idx_grn_branch_status_received',
        'idx_grn_lines_tenant_po_line',
        'idx_grn_tenant_po',
        'idx_purchase_orders_tenant_supplier_created',
        'idx_supplier_bills_branch_status_created',
        'idx_supplier_bills_tenant_po',
        'idx_supplier_bills_tenant_supplier_created',
    ];

    $rows = DB::select(
        "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname IN ('idx_grn_branch_status_received', 'idx_grn_tenant_po', 'idx_grn_lines_tenant_po_line', 'idx_supplier_bills_branch_status_created', 'idx_supplier_bills_tenant_supplier_created', 'idx_supplier_bills_tenant_po', 'idx_purchase_orders_tenant_supplier_created')"
    );

    $found = collect($rows)->pluck('indexname')->sort()->values()->all();

    expect($found)->toBe($expectedIndexes);
});

it('formats PO WhatsApp link expiry date in active branch timezone across WIB and WITA boundaries (B-15)', function (): void {
    $ws = bootstrapSprint3AWorkspace($this, 'b15wa');
    loginAsEmail($this, $ws['warehouse_a_email']);

    $productId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-B15-01',
            'name' => 'Kopi Waktu 1kg',
            'base_uom' => 'KG',
            'default_sell_price' => 80000,
            'tax_rate' => 0.11,
        ])
        ->assertStatus(201)
        ->json('data.id');

    loginAsEmail($this, $ws['purchasing_email']);
    $supplierId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-B15-01',
            'name' => 'PT Kopi Waktu Nusantara',
            'pic_name' => 'Budi Waktu',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
            'phone_number' => '081234567890',
        ])
        ->assertStatus(201)
        ->json('data.id');

    $poId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [[
                'product_id' => $productId,
                'ordered_qty' => 2,
                'unit_price' => 50000,
            ]],
        ])
        ->assertStatus(201)
        ->json('data.id');

    $approvalId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit")
        ->assertStatus(200)
        ->json('approval_item_id');

    loginAsEmail($this, $ws['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", ['version' => 1])
        ->assertStatus(200);

    loginAsEmail($this, $ws['purchasing_email']);

    // Freeze time at 2026-12-07 16:30:00 UTC -> +1 day = 2026-12-08 16:30:00 UTC
    // Which is 2026-12-08 23:30 WIB (Asia/Jakarta) vs 2026-12-09 00:30 WITA (Asia/Makassar)
    Carbon::setTestNow(Carbon::parse('2026-12-07 16:30:00', 'UTC'));

    try {
        $wibRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/whatsapp-link", [
                'expires_in_days' => 1,
            ]);
        $wibRes->assertStatus(200);
        expect((string) $wibRes->json('message_text'))->toContain('berlaku s.d. 08 Dec 2026');

        DB::connection('pgsql_super_admin')->table('branches')
            ->where('id', $ws['branch_a_id'])
            ->update(['timezone' => 'Asia/Makassar']);

        $witaRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/whatsapp-link", [
                'expires_in_days' => 1,
            ]);
        $witaRes->assertStatus(200);
        expect((string) $witaRes->json('message_text'))->toContain('berlaku s.d. 09 Dec 2026');
    } finally {
        Carbon::setTestNow();
    }
});

it('serves stock opname detail payload to authorized branch staff and tenant admins while enforcing 404 and cross-branch 403', function (): void {
    $ws = bootstrapSprint3AWorkspace($this, 'opndtl');
    loginAsEmail($this, $ws['warehouse_a_email']);

    $productId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-OPN-DTL',
            'name' => 'Kopi Opname Detail',
            'base_uom' => 'KG',
            'default_sell_price' => 90000,
        ])
        ->assertStatus(201)
        ->json('data.id');

    DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('branch_id', $ws['branch_a_id'])
        ->where('product_id', $productId)
        ->update(['on_hand_qty' => '10.0000', 'avg_unit_cost' => '30000.0000']);

    $opStart = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/opnames', ['notes' => 'Detail check'])
        ->assertStatus(201);
    $opnameId = (string) $opStart->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/opnames/{$opnameId}/lines", [
            'lines' => [['product_id' => $productId, 'counted_qty' => 8, 'notes' => 'Top rack']],
        ])
        ->assertStatus(200);

    // 1. Authorized branch user gets full detail payload
    $detailRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/opnames/{$opnameId}");
    $detailRes->assertStatus(200)
        ->assertJsonPath('data.id', $opnameId)
        ->assertJsonPath('data.branch_code', 'JKT-01')
        ->assertJsonPath('data.branch_unit_name', 'Retail Unit')
        ->assertJsonPath('data.lines.0.sku', 'SKU-OPN-DTL')
        ->assertJsonPath('data.lines.0.notes', 'Top rack');

    expect($detailRes->json('data.created_at'))->not->toBeNull();
    expect($detailRes->json('data.approved_at'))->toBeNull();
    expect($detailRes->json('data.decided_at'))->toBeNull();
    expect((float) $detailRes->json('data.lines.0.adjustment_variance'))->toBe(-2.0);
    expect((float) $detailRes->json('data.lines.0.unit_cost_snapshot'))->toBe(30000.0);
    expect((float) $detailRes->json('data.lines.0.variance_value'))->toBe(-60000.0);

    // 2. Tenant admin can inspect any branch opname detail without specifying branch_id
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout');
    $taUser = User::on('pgsql_super_admin')->withoutGlobalScopes()->findOrFail($ws['ta_user_id']);
    $this->actingAs($taUser, 'web')
        ->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/opnames/{$opnameId}")
        ->assertStatus(200)
        ->assertJsonPath('data.id', $opnameId);

    // 3. Invalid UUID and non-existent UUID return 404 OPNAME_NOT_FOUND
    $this->actingAs($taUser, 'web')
        ->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/inventory/opnames/not-a-uuid')
        ->assertStatus(404)
        ->assertJsonPath('error', 'OPNAME_NOT_FOUND');

    $missingId = Uuid::v7()->toRfc4122();
    $this->actingAs($taUser, 'web')
        ->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/opnames/{$missingId}")
        ->assertStatus(404)
        ->assertJsonPath('error', 'OPNAME_NOT_FOUND');

    // 4. Warehouse staff assigned to another branch cannot view Branch A's opname
    app('auth')->forgetGuards();
    loginAsEmail($this, $ws['warehouse_b_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/opnames/{$opnameId}")
        ->assertStatus(403);
});
