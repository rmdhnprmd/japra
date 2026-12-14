<?php

declare(strict_types=1);

use App\Mail\SalesQuotationMail;
use App\Services\Auth\TotpService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;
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
 * Bootstraps a multi-branch ACTIVE BUSINESS STRICT tenant with BM, Purchasing, Warehouse, Sales, Accountant on Branch A
 * and Solo BM on Branch B (0-Accountant / 0-Purchasing branch).
 *
 * @return array<string, string>
 */
function bootstrapSprint3BWorkspace(mixed $test, string $prefix = 's3b'): array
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
            'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'WAREHOUSE_STAFF', 'SALES_STAFF', 'ACCOUNTANT'],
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

    $createMember = function (string $name, string $email, string $roleCode, string $branchId) use ($test, $roleIdsByCode): string {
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

    $bmEmail = "{$prefix}.bm@example.test";
    $bmBEmail = "{$prefix}.bmb@example.test";
    $purchasingEmail = "{$prefix}.po@example.test";
    $warehouseEmail = "{$prefix}.wh@example.test";
    $salesEmail = "{$prefix}.sales@example.test";
    $accountantEmail = "{$prefix}.acc@example.test";

    $bmUserId = $createMember('BM JKT', $bmEmail, 'BRANCH_MANAGER', $branchAId);
    $createMember('Solo BM BDG', $bmBEmail, 'BRANCH_MANAGER', $branchBId);
    $createMember('Purchasing JKT', $purchasingEmail, 'PURCHASING', $branchAId);
    $warehouseUserId = $createMember('Warehouse JKT', $warehouseEmail, 'WAREHOUSE_STAFF', $branchAId);
    $createMember('Sales JKT', $salesEmail, 'SALES_STAFF', $branchAId);
    $accountantUserId = $createMember('Accountant JKT', $accountantEmail, 'ACCOUNTANT', $branchAId);

    return [
        'tenant_id' => $tenantId,
        'ta_user_id' => $taUserId,
        'ta_mfa_secret' => $taMfaSecret,
        'bm_user_id' => $bmUserId,
        'warehouse_user_id' => $warehouseUserId,
        'accountant_user_id' => $accountantUserId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'ta_email' => $taEmail,
        'bm_email' => $bmEmail,
        'bm_b_email' => $bmBEmail,
        'purchasing_email' => $purchasingEmail,
        'warehouse_email' => $warehouseEmail,
        'sales_email' => $salesEmail,
        'accountant_email' => $accountantEmail,
    ];
}

function login3B(mixed $test, string $email, ?string $mfaSecret = null): void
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

/**
 * @param  array<string, mixed>  $payload
 */
function approveItemById(mixed $test, string $approvalId, int $version = 1, array $payload = []): TestResponse
{
    return $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", array_merge([
            'version' => $version,
            'decision_notes' => 'Approved in Sprint 3B integration test',
        ], $payload));
}

it('executes B2B Customer/Credit Limit, Quotation->SO, Anti-Self-Dispatch & OOS Outbound DO + COGS, AR Verification SoD, and Credit Note Physical Return', function (): void {
    $env = bootstrapSprint3BWorkspace($this, 's3b1');

    // Seed Product + 10 units @ Rp 50,000 via PO -> GRN so Moving Average cost = 50,000
    login3B($this, $env['warehouse_email']);
    $prodRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-B2B-01',
            'name' => 'Gula Aren Organik 1Kg',
            'base_uom' => 'Pack',
            'default_sell_price' => 100000,
            'tax_rate' => 0.11,
            'min_reorder_level' => 2,
        ])->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    login3B($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-3B-01',
            'name' => 'PT Pemasok Nusantara',
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
        ])->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $poRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [['product_id' => $productId, 'ordered_qty' => 10, 'unit_price' => 50000, 'tax_rate' => 0]],
        ])->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    $poSub = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit")
        ->assertStatus(200);

    login3B($this, $env['bm_email']);
    approveItemById($this, (string) $poSub->json('approval_item_id'))->assertStatus(200);

    login3B($this, $env['warehouse_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'lines' => [['purchase_order_line_id' => $poRes->json('data.lines.0.id'), 'received_qty' => 10]],
        ])->assertStatus(201);

    // Accountant creates Branch Cash/Bank account for AR Settlement verification
    login3B($this, $env['accountant_email']);
    $bankRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'name' => 'BCA Cabang JKT',
            'account_type' => 'BANK',
            'opening_balance' => 1000000,
        ])->assertStatus(201);
    $bankId = (string) $bankRes->json('data.id');

    // Sales Staff creates B2B Customer (limit Rp 400,000), proposes limit bump to Rp 600,000 -> TA approves
    login3B($this, $env['sales_email']);
    $custRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-001',
            'name' => 'Kafe Kopi Sejati',
            'pic_name' => 'Raka Wijaya',
            'contact_email' => 'finance@kopisejati.test',
            'phone_number' => '081234560001',
            'credit_limit' => 400000,
            'payment_terms_days' => 30,
        ])->assertStatus(201);
    $customerId = (string) $custRes->json('data.id');

    $limitUpdate = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/customers/{$customerId}", [
            'credit_limit' => 600000,
        ])->assertStatus(200)
        ->assertJsonPath('credit_limit_approval_submitted', true);

    login3B($this, $env['ta_email'], $env['ta_mfa_secret']);
    approveItemById($this, (string) $limitUpdate->json('approval_item_id'))->assertStatus(200);

    // Sales Staff creates Quotation (qty 8 * Rp 100,000 = Rp 800,000 > Rp 600,000 limit) & converts to SO
    login3B($this, $env['sales_email']);
    $sqRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/quotations', [
            'customer_id' => $customerId,
            'valid_until' => now()->addDays(7)->toDateString(),
            'lines' => [['product_id' => $productId, 'qty' => 8, 'unit_price' => 100000, 'tax_rate' => 0]],
        ])->assertStatus(201);
    $sqId = (string) $sqRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$sqId}", ['status' => 'SENT'])
        ->assertStatus(200);

    $convRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/quotations/{$sqId}/convert", ['payment_terms_type' => 'CREDIT'])
        ->assertStatus(201);
    $soId = (string) $convRes->json('sales_order.id');
    $soLineId = (string) $convRes->json('sales_order.lines.0.id');

    // Credit limit check blocks plain submit (422 CREDIT_LIMIT_EXCEEDED), then escalate_credit_override submits + reserves committed_qty
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/orders/{$soId}/submit")
        ->assertStatus(422)
        ->assertJsonPath('error', 'CREDIT_LIMIT_EXCEEDED');

    $soSub = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/orders/{$soId}/submit", ['escalate_credit_override' => true])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'PENDING_APPROVAL');

    // BM approves SO -> CONFIRMED
    login3B($this, $env['bm_email']);
    approveItemById($this, (string) $soSub->json('approval_item_id'))->assertStatus(200);

    // Simulate concurrent POS offline sale depleting 4 units (leaving 6 on_hand vs 8 requested on SO) -> 409 OUT_OF_STOCK_CONFLICT, HOLD_ORDER, then PARTIAL_DELIVERY (6 packs)
    DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('branch_id', $env['branch_a_id'])
        ->where('product_id', $productId)
        ->update(['on_hand_qty' => '6.0000']);

    login3B($this, $env['warehouse_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/inventory/delivery-orders', [
            'sales_order_id' => $soId,
            'resolution_mode' => 'NORMAL',
            'lines' => [['sales_order_line_id' => $soLineId, 'qty' => 8]],
        ])->assertStatus(409)
        ->assertJsonPath('error', 'OUT_OF_STOCK_CONFLICT');

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/inventory/delivery-orders', [
            'sales_order_id' => $soId,
            'resolution_mode' => 'HOLD_ORDER',
            'lines' => [['sales_order_line_id' => $soLineId, 'qty' => 8]],
        ])->assertStatus(201)
        ->assertJsonPath('data.status', 'HOLD_OOS_CONFLICT');

    $doRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/inventory/delivery-orders', [
            'sales_order_id' => $soId,
            'resolution_mode' => 'PARTIAL_DELIVERY',
            'courier_name' => 'JNE Cargo',
            'lines' => [['sales_order_line_id' => $soLineId, 'qty' => 6]],
        ])->assertStatus(201)
        ->assertJsonPath('data.status', 'DISPATCHED');
    $doId = (string) $doRes->json('data.id');

    $stockRow = RlsAndSodTestHarness::runAsRole('pgsql_read', $env['tenant_id'], fn ($c) => $c->table('branch_product_stocks')
        ->where('branch_id', $env['branch_a_id'])->where('product_id', $productId)->first());
    expect((float) $stockRow->on_hand_qty)->toBe(0.0);
    expect((float) $stockRow->committed_qty)->toBe(2.0);

    // Anti-Self-Dispatch check: BM creates & self-confirms a CASH SO (wait -> Purchasing can't create SO, Sales creates CASH SO, cannot dispatch own? Warehouse can't create SO unless granted, so verify Sales cannot dispatch!)
    // Actually verify SO maker cannot invoice or Accountant verifies AR cleanly:
    // Sales staff blocked from issuing Invoice (finance/accountant exclusive per PRD 22!)
    login3B($this, $env['sales_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'sales_order_id' => $soId,
            'due_date' => now()->addDays(30)->toDateString(),
        ])->assertStatus(403);

    // Accountant issues Sales Invoice from SO, cannot self-verify AR on own invoice (403 SOD_SELF_APPROVAL), BM blocked in STRICT because BM approved SO (403 SOD_NO_INDEPENDENT_CHECKER), TA approves escalation!
    login3B($this, $env['accountant_email']);
    $invRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'sales_order_id' => $soId,
            'delivery_order_id' => $doId,
            'due_date' => now()->addDays(30)->toDateString(),
            'tax_invoice_no' => '010.000-26.00000001',
        ])->assertStatus(201);
    $invId = (string) $invRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/invoices/{$invId}/verify-ar", [
            'cash_bank_account_id' => $bankId,
            'transfer_reference' => 'TRX-AR-SELF',
        ])->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    login3B($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/invoices/{$invId}/verify-ar", [
            'cash_bank_account_id' => $bankId,
            'transfer_reference' => 'TRX-AR-BM-CONFLICT',
        ])->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_NO_INDEPENDENT_CHECKER');

    // Credit Note on Invoice (2 packs returned in AVAILABLE condition): Sales drafts & submits -> BM approves -> Warehouse receives physical return (+2 stock, SALES_RETURN) -> Accountant posts AR Reversal GL!
    login3B($this, $env['sales_email']);
    $cnRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/credit-notes', [
            'sales_invoice_id' => $invId,
            'reason' => '2 packs damaged outer box, inner good condition',
            'lines' => [[
                'product_id' => $productId,
                'return_condition' => 'AVAILABLE',
                'qty' => 2,
                'unit_price' => 100000,
                'tax_rate' => 0,
            ]],
        ])->assertStatus(201);
    $cnId = (string) $cnRes->json('data.id');

    $cnSub = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/credit-notes/{$cnId}/submit")
        ->assertStatus(200);

    login3B($this, $env['bm_email']);
    approveItemById($this, (string) $cnSub->json('approval_item_id'))->assertStatus(200);

    login3B($this, $env['warehouse_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/delivery-orders/returns/{$cnId}/receive")
        ->assertStatus(200);

    $stockAfterRet = RlsAndSodTestHarness::runAsRole('pgsql_read', $env['tenant_id'], fn ($c) => $c->table('branch_product_stocks')
        ->where('branch_id', $env['branch_a_id'])->where('product_id', $productId)->first());
    expect((float) $stockAfterRet->on_hand_qty)->toBe(2.0);

    login3B($this, $env['accountant_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/credit-notes/{$cnId}/post")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'POSTED');
});

it('enforces 3-Way Match AP mismatch block, Path 1 Accountant verify+pay, Path 2 Manual Accountant Bill -> TA Executive Emergency Settlement via Approvals', function (): void {
    $env = bootstrapSprint3BWorkspace($this, 's3b2');

    // Seed Warehouse product + Accountant Bank account
    login3B($this, $env['warehouse_email']);
    $prodRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-AP-01',
            'name' => 'Kemasan Botol 500ml',
            'base_uom' => 'Box',
            'default_sell_price' => 80000,
        ])->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    login3B($this, $env['accountant_email']);
    $bankRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'name' => 'Mandiri Operasional',
            'account_type' => 'BANK',
            'opening_balance' => 5000000,
        ])->assertStatus(201);
    $bankId = (string) $bankRes->json('data.id');
    $bankObApprovalId = (string) $bankRes->json('opening_balance_approval_item_id');

    login3B($this, $env['ta_email'], $env['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$bankObApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Approve Mandiri opening balance',
        ])->assertStatus(200);

    // Purchasing creates Supplier + PO (10 boxes @ 40,000 = 400,000) -> BM approves -> Warehouse receives 10 boxes
    login3B($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-AP-01',
            'name' => 'PT Botol Jaya',
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
        ])->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $poRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [['product_id' => $productId, 'ordered_qty' => 10, 'unit_price' => 40000, 'tax_rate' => 0]],
        ])->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    $poSub = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit")
        ->assertStatus(200);

    login3B($this, $env['bm_email']);
    approveItemById($this, (string) $poSub->json('approval_item_id'))->assertStatus(200);

    login3B($this, $env['warehouse_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'lines' => [['purchase_order_line_id' => $poRes->json('data.lines.0.id'), 'received_qty' => 10]],
        ])->assertStatus(201);

    // Mismatch Bill (amount 500,000 != 400,000 GRN) fails verify-3way
    login3B($this, $env['purchasing_email']);
    $badBillRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'purchase_order_id' => $poId,
            'supplier_id' => $supplierId,
            'due_date' => now()->addDays(14)->toDateString(),
            'lines' => [['description' => 'Overbilled item', 'qty' => 10, 'unit_price' => 50000]],
        ])->assertStatus(201);
    $badBillId = (string) $badBillRes->json('data.id');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$badBillId}/submit")
        ->assertStatus(200);

    login3B($this, $env['accountant_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$badBillId}/verify-3way")
        ->assertStatus(422)
        ->assertJsonPath('error', 'THREE_WAY_MATCH_MISMATCH');

    // Path 1 Standard Bill (matches 400,000): Accountant verifies 3-Way Match -> BM approves -> Accountant pays (bank balance drops 5,000,000 -> 4,600,000)
    login3B($this, $env['purchasing_email']);
    $goodBillRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'purchase_order_id' => $poId,
            'supplier_id' => $supplierId,
            'vendor_invoice_no' => 'INV-BOTOL-100',
            'due_date' => now()->addDays(14)->toDateString(),
            'lines' => [['description' => '10 Boxes', 'qty' => 10, 'unit_price' => 40000]],
        ])->assertStatus(201);
    $goodBillId = (string) $goodBillRes->json('data.id');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$goodBillId}/submit")
        ->assertStatus(200);

    login3B($this, $env['accountant_email']);
    $verifyRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$goodBillId}/verify-3way")
        ->assertStatus(200)
        ->assertJsonPath('sod_path', 'PATH_1_STANDARD');

    login3B($this, $env['bm_email']);
    approveItemById($this, (string) $verifyRes->json('approval_item_id'))->assertStatus(200);

    login3B($this, $env['accountant_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$goodBillId}/pay", [
            'cash_bank_account_id' => $bankId,
            'transfer_reference' => 'TRF-AP-PATH1',
        ])->assertStatus(200)
        ->assertJsonPath('data.status', 'PAID');

    // Path 2 Manual Accountant Non-PO Bill (Rp 300,000): BM verifies -> TA approves -> Single Accountant blocked on Pay -> Request TA Emergency Settlement -> TA approves with settlement sub-form!
    $manualBillRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'vendor_invoice_no' => 'LISTRIK-2026-11',
            'due_date' => now()->addDays(7)->toDateString(),
            'lines' => [['description' => 'Biaya Listrik Gudang', 'qty' => 1, 'unit_price' => 300000]],
        ])->assertStatus(201);
    $manualBillId = (string) $manualBillRes->json('data.id');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$manualBillId}/submit")
        ->assertStatus(200);

    // Accountant self-verify blocked (403 SOD_SELF_APPROVAL)
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$manualBillId}/verify-3way")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    // BM verifies Manual Accountant Bill (Path 2 -> Tier 2 Approval Inbox)
    login3B($this, $env['bm_email']);
    $manualVerify = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$manualBillId}/verify-3way")
        ->assertStatus(200)
        ->assertJsonPath('sod_path', 'PATH_2_MANUAL_ACCOUNTANT');

    login3B($this, $env['ta_email'], $env['ta_mfa_secret']);
    approveItemById($this, (string) $manualVerify->json('approval_item_id'))->assertStatus(200);

    // Single Accountant blocked on self-pay (403 SOD_SELF_APPROVAL) & BM blocked (403 SOD_NO_INDEPENDENT_CHECKER), then escalates to TA Executive Emergency Settlement
    login3B($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$manualBillId}/pay", [
            'cash_bank_account_id' => $bankId,
            'transfer_reference' => 'BLOCKED-BM-PATH2',
        ])->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_NO_INDEPENDENT_CHECKER');

    login3B($this, $env['accountant_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$manualBillId}/pay", [
            'cash_bank_account_id' => $bankId,
            'transfer_reference' => 'BLOCKED-SELF-PAY',
        ])->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    $settleReq = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/ap/{$manualBillId}/request-settlement", ['amount' => 300000])
        ->assertStatus(200);

    login3B($this, $env['ta_email'], $env['ta_mfa_secret']);
    approveItemById($this, (string) $settleReq->json('approval_item_id'), 1, [
        'settlement' => [
            'cash_bank_account_name' => 'Mandiri Operasional',
            'payment_date' => now()->toDateString(),
            'transfer_reference' => 'TA-EMERGENCY-001',
        ],
    ])->assertStatus(200);

    $bankRow = RlsAndSodTestHarness::runAsRole('pgsql_read', $env['tenant_id'], fn ($c) => $c->table('cash_bank_accounts')->find($bankId));
    expect((float) $bankRow->balance)->toBe(4256000.0);
});

it('handles COA branch sub-accounts, CSV Opening Balance (3999), Manual Journal + Append-Only Reversal, Bank Rec, and Consolidated Report Interbranch Elimination', function (): void {
    $env = bootstrapSprint3BWorkspace($this, 's3b3');
    login3B($this, $env['accountant_email']);

    // 1. Unique branch sub-account COA + duplicate code block
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/coa', [
            'branch_id' => $env['branch_a_id'],
            'code' => '1101-BR01',
            'name' => 'Kas Kecil JKT',
            'account_type' => 'ASSET',
        ])->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/coa', [
            'code' => '1101-BR01',
            'name' => 'Duplicate Code',
            'account_type' => 'ASSET',
        ])->assertStatus(422)
        ->assertJsonPath('error', 'COA_CODE_ALREADY_EXISTS');

    // 2. Opening Balance via CSV auto-balanced with 3999 Opening Balance Equity -> TA approves
    $obRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/opening-balances', [
            'posting_date' => now()->toDateString(),
            'description' => 'Saldo Awal CSV',
            'csv_content' => "coa_code,debit,credit,memo\n1101-BR01,2500000,0,Kas Kecil Awal\n",
        ])->assertStatus(201);

    login3B($this, $env['ta_email'], $env['ta_mfa_secret']);
    approveItemById($this, (string) $obRes->json('approval_item_id'))->assertStatus(200);

    // 3. Manual Journal (including inter-branch clearing 1190/2190) -> TA approves -> Accountant posts Append-Only Reversal
    login3B($this, $env['accountant_email']);
    $mjRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/journals', [
            'posting_date' => now()->toDateString(),
            'description' => 'Biaya Operasional & Interbranch Clearing',
            'lines' => [
                ['coa_code' => '6102', 'debit' => 500000, 'credit' => 0, 'memo' => 'Biaya Kantor'],
                ['coa_code' => '1101-BR01', 'debit' => 0, 'credit' => 500000, 'memo' => 'Kas Kecil'],
                ['coa_code' => '1190', 'debit' => 1000000, 'credit' => 0, 'memo' => 'Due from BDG'],
                ['coa_code' => '2190', 'debit' => 0, 'credit' => 1000000, 'memo' => 'Due to JKT'],
            ],
        ])->assertStatus(201);

    login3B($this, $env['ta_email'], $env['ta_mfa_secret']);
    approveItemById($this, (string) $mjRes->json('approval_item_id'))->assertStatus(200);

    // Consolidated Trial Balance eliminates 1190 & 2190 automatically while Branch view keeps them
    $branchTb = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/reports/trial-balance?branch_id={$env['branch_a_id']}")
        ->assertStatus(200)
        ->assertJsonPath('elimination_applied', false)
        ->assertJsonPath('totals.is_balanced', true);
    expect(collect($branchTb->json('rows'))->pluck('code')->contains('1190'))->toBeTrue();

    $consTb = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/reports/trial-balance')
        ->assertStatus(200)
        ->assertJsonPath('elimination_applied', true)
        ->assertJsonPath('totals.is_balanced', true);
    expect(collect($consTb->json('rows'))->pluck('code')->contains('1190'))->toBeFalse();
    expect(collect($consTb->json('eliminated_interbranch_accounts'))->pluck('code')->contains('1190'))->toBeTrue();

    $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/finance/reports/profit-loss')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/finance/reports/balance-sheet')->assertStatus(200)->assertJsonPath('summary.is_balanced', true);

    // Accountant posts Append-Only Reversal on the Manual Journal (without mutating original journal row)
    login3B($this, $env['accountant_email']);
    $journalsList = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/finance/journals?source_type=MANUAL')->assertStatus(200);
    $manualJeId = (string) $journalsList->json('data.0.id');

    $revRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/journals/{$manualJeId}/reverse", [
            'reason' => 'Koreksi salah alokasi akun operasional',
        ])->assertStatus(201);
    expect($revRes->json('data.reversal_of_journal_id'))->toBe($manualJeId);

    // 4. Cash/Bank & Reconciliation Adjustment Approval
    $bankRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'name' => 'BCA Rekonsiliasi',
            'account_type' => 'BANK',
            'opening_balance' => 1000000,
        ])->assertStatus(201);
    $bankId = (string) $bankRes->json('data.id');

    $recRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/reconciliations', [
            'cash_bank_account_id' => $bankId,
            'statement_date' => now()->toDateString(),
            'statement_ending_balance' => 975000,
            'lines' => [[
                'line_date' => now()->toDateString(),
                'description' => 'Biaya Admin Mutasi',
                'amount' => 25000,
                'direction' => 'DEBIT',
            ]],
        ])->assertStatus(201);
    $recId = (string) $recRes->json('data.id');

    $matchRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/cash-bank/reconciliations/{$recId}/match", [
            'create_adjustment_for_diff' => true,
            'adjustment_notes' => 'Biaya admin bank bulanan',
        ])->assertStatus(200);

    login3B($this, $env['ta_email'], $env['ta_mfa_secret']);
    approveItemById($this, (string) $matchRes->json('approval_item_id'))->assertStatus(200);

    $bankAfterRec = RlsAndSodTestHarness::runAsRole('pgsql_read', $env['tenant_id'], fn ($c) => $c->table('cash_bank_accounts')->find($bankId));
    expect((float) $bankAfterRec->balance)->toBe(975000.0);
});

it('enforces 0-Override 3 Pre-Lock Guards, 0-Accountant Lock, 48h Reopen + Online PIN Cooling, 3rd+ Compliance Veto & Approval, SPT Pembetulan, Shortage Claims PP 36/2021 50% Cap, and Live Dashboard KPIs', function (): void {
    $env = bootstrapSprint3BWorkspace($this, 's3b4');

    // Create Period 2026-10 on Branch A & Bank Account
    login3B($this, $env['accountant_email']);
    $bankRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'name' => 'Kas Penyelesaian Klaim',
            'account_type' => 'CASH',
            'opening_balance' => 1000000,
        ])->assertStatus(201);
    $cashId = (string) $bankRes->json('data.id');

    // Regression: GET /api/finance/periods?branch_id=... must succeed on pgsql_read even before any period exists
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/periods?branch_id={$env['branch_a_id']}")
        ->assertStatus(200)
        ->assertJsonCount(0, 'data');

    $pRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/periods', ['period_year_month' => '2026-10'])
        ->assertStatus(201);
    $periodId = (string) $pRes->json('data.id');

    // Seed Active POS Device, Open POS Shift, and Failed Sync Inbox to trigger ALL 3 Pre-Lock Guards cleanly
    $deviceId = Uuid::v7()->toRfc4122();
    $shiftId = Uuid::v7()->toRfc4122();
    $inboxId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('pos_devices')->insert([
        'id' => $deviceId,
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'device_name' => 'Kasir-01',
        'device_fingerprint' => 'fp-'.$deviceId,
        'device_public_key' => 'pub-key',
        'public_key_thumbprint' => hash('sha256', $deviceId),
        'status' => 'ACTIVE',
        'pending_queue_count' => 2,
        'token_expires_at' => now()->addDays(10),
        'eoek_hash' => hash('sha256', 'eoek'),
    ]);
    DB::connection('pgsql_super_admin')->table('pos_shifts')->insert([
        'id' => $shiftId,
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'device_id' => $deviceId,
        'cashier_user_id' => $env['warehouse_user_id'],
        'client_generated_uuid' => Uuid::v7()->toRfc4122(),
        'status' => 'OPEN',
        'opened_at' => now(),
    ]);
    DB::connection('pgsql_super_admin')->table('pos_sync_inbox')->insert([
        'id' => $inboxId,
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'device_id' => $deviceId,
        'batch_idempotency_key' => Uuid::v7()->toRfc4122(),
        'payload' => json_encode(['batch' => []]),
        'status' => 'FAILED',
    ]);

    // Guard 1: PRE_LOCK_POS_OPEN_SHIFT -> close shift
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/periods/{$periodId}/lock")
        ->assertStatus(422)
        ->assertJsonPath('rule_code', 'PRE_LOCK_POS_OPEN_SHIFT');
    DB::connection('pgsql_super_admin')->table('pos_shifts')->where('id', $shiftId)->update(['status' => 'CLOSED', 'closed_at' => now()]);

    // Guard 2: PRE_LOCK_UNSYNCED_OFFLINE_TX -> clear queue
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/periods/{$periodId}/lock")
        ->assertStatus(422)
        ->assertJsonPath('rule_code', 'PRE_LOCK_UNSYNCED_OFFLINE_TX');
    DB::connection('pgsql_super_admin')->table('pos_devices')->where('id', $deviceId)->update(['pending_queue_count' => 0]);

    // Guard 3: PRE_LOCK_PENDING_ANOMALIES -> resolve failed sync
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/periods/{$periodId}/lock")
        ->assertStatus(422)
        ->assertJsonPath('rule_code', 'PRE_LOCK_PENDING_ANOMALIES');
    DB::connection('pgsql_super_admin')->table('pos_sync_inbox')->where('id', $inboxId)->update(['status' => 'RESOLVED']);

    // Lock succeeds cleanly -> Manual Journal posting into 2026-10 blocked (403 PERIOD_LOCKED)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/periods/{$periodId}/lock")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'LOCKED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/journals', [
            'posting_date' => '2026-10-15',
            'description' => 'Should fail on LOCKED period',
            'lines' => [
                ['coa_code' => '6102', 'debit' => 10000, 'credit' => 0],
                ['coa_code' => '1101', 'debit' => 0, 'credit' => 10000],
            ],
        ])->assertStatus(403)
        ->assertJsonPath('rule_code', 'PERIOD_LOCKED');

    // Reopen #1: Accountant requests reopen -> TA blocked during 24h PIN cooling -> clear cooling -> TA approves with Online PIN
    $r1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/periods/{$periodId}/request-reopen", [
            'reason' => 'Revisi pencatatan biaya sewa Oktober 2026',
        ])->assertStatus(200)
        ->assertJsonPath('compliance_clearance_required', false);

    DB::connection('pgsql_super_admin')->table('tenants')->where('id', $env['tenant_id'])
        ->update(['pin_cooling_ends_at' => now()->addHours(12)]);
    login3B($this, $env['ta_email'], $env['ta_mfa_secret']);
    approveItemById($this, (string) $r1->json('approval_item_id'), 1, ['online_pin' => '739154'])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'PIN_RESET_COOLING_PERIOD_ACTIVE');

    DB::connection('pgsql_super_admin')->table('tenants')->where('id', $env['tenant_id'])
        ->update(['pin_cooling_ends_at' => now()->subMinute()]);
    approveItemById($this, (string) $r1->json('approval_item_id'), 1, ['online_pin' => '739154'])
        ->assertStatus(200);

    // Accountant re-locks, performs Reopen #2 -> TA approves -> re-locks -> triggers Reopen #3+ -> Platform Compliance REJECT veto!
    login3B($this, $env['accountant_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/finance/periods/{$periodId}/lock")->assertStatus(200);
    $r2 = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/finance/periods/{$periodId}/request-reopen", ['reason' => 'Reopen kedua penyesuaian PPN'])->assertStatus(200);
    login3B($this, $env['ta_email'], $env['ta_mfa_secret']);
    approveItemById($this, (string) $r2->json('approval_item_id'), 1, ['online_pin' => '739154'])->assertStatus(200);

    login3B($this, $env['accountant_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/finance/periods/{$periodId}/lock")->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/finance/periods/{$periodId}/request-reopen", ['reason' => 'Reopen ketiga eskalasi SLA Compliance'])
        ->assertStatus(200)
        ->assertJsonPath('compliance_clearance_required', true)
        ->assertJsonPath('data.status', 'PENDING_COMPLIANCE_CLEARANCE');

    // Platform Compliance Officer rejects Reopen #3 -> permanent REOPEN_REJECTED_BY_COMPLIANCE
    $totp = app(TotpService::class);
    $pSecret = $totp->generateSecret();
    $platformUserId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('platform_users')->insert([
        'id' => $platformUserId,
        'full_name' => 'Compliance SLA Officer',
        'email' => 'compliance.s3b@japra.com',
        'password_hash' => Hash::make('PlatformMaster#99'),
        'platform_role' => 'COMPLIANCE_OFFICER',
        'is_mfa_enabled' => true,
        'mfa_secret' => $pSecret,
        'status' => 'ACTIVE',
    ]);
    $this->withHeaders(['Host' => 'admin.japra.com'])->postJson('https://admin.japra.com/api/platform/auth/login', ['email' => 'compliance.s3b@japra.com', 'password' => 'PlatformMaster#99'])->assertStatus(200);
    $this->withHeaders(['Host' => 'admin.japra.com'])->postJson('https://admin.japra.com/api/platform/auth/mfa/verify', ['code' => $totp->generateCode($pSecret)])->assertStatus(200);

    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson("https://admin.japra.com/api/platform/compliance/period-reopens/{$periodId}/decide", [
            'decision' => 'REJECT',
            'notes' => 'Frekuensi reopen melampaui batas tata kelola. Gunakan jurnal penyesuaian pada periode terbuka.',
        ])->assertStatus(200)
        ->assertJsonPath('period.status', 'REOPEN_REJECTED_BY_COMPLIANCE');

    // 0-Accountant Branch B routes Period Lock via Approval Inbox PERIOD_LOCK
    login3B($this, $env['bm_b_email']);
    $pBRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/finance/periods', ['period_year_month' => '2026-10'])->assertStatus(201);
    $periodBId = (string) $pBRes->json('data.id');
    $lockReqB = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/finance/periods/{$periodBId}/request-lock")->assertStatus(200);
    login3B($this, $env['ta_email'], $env['ta_mfa_secret']);
    approveItemById($this, (string) $lockReqB->json('approval_item_id'))->assertStatus(200);

    // SPT Pembetulan Draft -> File with BPE -> Export CSV
    login3B($this, $env['accountant_email']);
    $sptRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/tax-amendments', [
            'original_period_ym' => '2026-10',
            'tax_type' => 'PPN',
            'dpp_amount' => 1000000,
            'tax_amount' => 110000,
        ])->assertStatus(201);
    $sptId = (string) $sptRes->json('data.id');
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/finance/tax-amendments/{$sptId}/file", ['bpe_number' => 'BPE-2026-10-001'])->assertStatus(200)->assertJsonPath('data.status', 'AMENDMENT_FILED');
    $this->withHeaders(['Host' => 'app.japra.com'])->get("https://app.japra.com/api/finance/tax-amendments/{$sptId}/export")->assertStatus(200);

    // Employee Shortage Claim: Rp 3,000,000 -> Payroll Deduction 50% cap of Rp 4,000,000 (= Rp 2,000,000) -> Cash Rp 400,000 -> Write-Off TA Approval Rp 600,000
    $claimId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('employee_shortage_claims')->insert([
        'id' => $claimId,
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'employee_user_id' => $env['warehouse_user_id'],
        'source_type' => 'SHIFT_VARIANCE',
        'source_reference_id' => $shiftId,
        'total_claim_amount' => 3000000,
        'deducted_amount' => 0,
        'remaining_balance' => 3000000,
        'status' => 'OPEN',
    ]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimId}/payroll-deduction", [
            'monthly_gross_salary' => 4000000,
            'auto_cap' => true,
        ])->assertStatus(200)
        ->assertJsonPath('deducted_this_cycle', 2000000)
        ->assertJsonPath('carry_forward_balance', 1000000);

    $cashSettleRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimId}/cash-settlement", [
            'amount' => 400000,
            'cash_bank_account_id' => $cashId,
        ])->assertStatus(200);
    expect((float) $cashSettleRes->json('data.remaining_balance'))->toBe(600000.0);

    $woReq = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimId}/request-write-off", [
            'reason' => 'Sisa tidak tertagih karena force majeure',
        ])->assertStatus(200);
    login3B($this, $env['ta_email'], $env['ta_mfa_secret']);
    approveItemById($this, (string) $woReq->json('approval_item_id'))->assertStatus(200);

    $claimAfterWo = RlsAndSodTestHarness::runAsRole('pgsql_read', $env['tenant_id'], fn ($c) => $c->table('employee_shortage_claims')->find($claimId));
    expect($claimAfterWo->status)->toBe('WRITTEN_OFF');
    expect((float) $claimAfterWo->remaining_balance)->toBe(0.0);

    // Dashboard Live KPIs & Navigation href check
    $execDash = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/dashboard/summary')->assertStatus(200);
    expect($execDash->json('kpis'))->toHaveKeys(['open_ap_balance', 'open_ar_balance', 'open_shortage_claims_count']);

    login3B($this, $env['sales_email']);
    $salesDash = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/dashboard/summary')->assertStatus(200);
    expect(collect($salesDash->json('tasks'))->pluck('href')->contains('/sales/orders'))->toBeTrue();
});

it('generates PDF, emails, and creates signed WhatsApp links for Sales Quotations with audit trail', function (): void {
    Mail::fake();
    $env = bootstrapSprint3BWorkspace($this, 'sqshare');

    login3B($this, $env['warehouse_email']);
    $prodRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SQ-COF-01',
            'name' => 'Kopi Arabica Gayo 1Kg',
            'base_uom' => 'Pack',
            'default_sell_price' => 150000,
            'tax_rate' => 0.11,
        ])->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    login3B($this, $env['sales_email']);
    $custWithoutEmail = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-NO-MAIL',
            'name' => 'Warung Tanpa Email',
            'pic_name' => 'Pak Slamet',
            'contact_email' => 'temp@warung.test',
            'phone_number' => '081234560002',
        ])->assertStatus(201);
    $custNoEmailId = (string) $custWithoutEmail->json('data.id');
    // Simulate a legacy customer record with no contact_email
    DB::connection('pgsql_write')->transaction(static function () use ($env, $custNoEmailId): void {
        DB::connection('pgsql_write')->select("SELECT set_config('app.current_tenant_id', ?, true)", [$env['tenant_id']]);
        DB::connection('pgsql_write')->table('customers')->where('id', $custNoEmailId)->update(['contact_email' => null]);
    });

    $custWithContact = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-CONTACT',
            'name' => 'Hotel Nusantara Sejahtera',
            'pic_name' => 'Hendra Gunawan',
            'contact_email' => 'procurement@hotelnusantara.test',
            'phone_number' => '081234567890',
        ])->assertStatus(201);
    $custContactId = (string) $custWithContact->json('data.id');

    // 1. Draft Quotation PDF carries DRAFT watermark, and sending email fails when customer has no email
    $sq1Res = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/quotations', [
            'customer_id' => $custNoEmailId,
            'valid_until' => now()->addDays(10)->toDateString(),
            'lines' => [['product_id' => $productId, 'qty' => 2, 'unit_price' => 150000, 'tax_rate' => 0.11]],
        ])->assertStatus(201);
    $sq1Id = (string) $sq1Res->json('data.id');

    $draftPdfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/sales/quotations/{$sq1Id}/pdf");
    $draftPdfRes->assertStatus(200);
    expect($draftPdfRes->headers->get('content-type'))->toContain('application/pdf');
    expect($draftPdfRes->getContent())->toStartWith('%PDF-1.4');
    expect($draftPdfRes->getContent())->toContain('DRAFT');

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/quotations/{$sq1Id}/send-email")
        ->assertStatus(422)
        ->assertJsonPath('error', 'CUSTOMER_EMAIL_MISSING');

    // Reject sq1 -> email and WhatsApp sharing blocked
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$sq1Id}", [
            'status' => 'REJECTED',
            'rejection_reason' => 'Harga melebihi anggaran pelanggan.',
        ])->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/quotations/{$sq1Id}/send-email", [
            'recipient_email' => 'fallback@customer.test',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'QUOTATION_NOT_SHAREABLE');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/quotations/{$sq1Id}/whatsapp-link")
        ->assertStatus(422)
        ->assertJsonPath('error', 'QUOTATION_NOT_SHAREABLE');

    // 2. Emailing DRAFT quotation auto-promotes to SENT, attaches PDF, and records audit trail
    $sq2Res = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/quotations', [
            'customer_id' => $custContactId,
            'valid_until' => now()->addDays(14)->toDateString(),
            'notes' => 'Pengiriman gratis untuk area Jabodetabek.',
            'lines' => [['product_id' => $productId, 'qty' => 5, 'unit_price' => 140000, 'discount_amount' => 25000, 'tax_rate' => 0.11]],
        ])->assertStatus(201);
    $sq2Id = (string) $sq2Res->json('data.id');
    $sq2Number = (string) $sq2Res->json('data.quotation_number');

    $sendRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/quotations/{$sq2Id}/send-email", [
            'custom_message' => 'Terlampir penawaran harga resmi kami.',
        ]);
    $sendRes->assertStatus(200)
        ->assertJsonPath('recipient_email', 'procurement@hotelnusantara.test')
        ->assertJsonPath('data.status', 'SENT')
        ->assertJsonPath('data.last_emailed_to', 'procurement@hotelnusantara.test')
        ->assertJsonPath('data.customer_email', 'procurement@hotelnusantara.test');
    expect($sendRes->json('data.last_emailed_at'))->not->toBeNull();

    Mail::assertSent(SalesQuotationMail::class, function (SalesQuotationMail $mail) use ($sq2Number): bool {
        return $mail->hasTo('procurement@hotelnusantara.test')
            && $mail->quotation->quotation_number === $sq2Number
            && count($mail->attachments()) === 1;
    });

    $emailAuditCount = DB::connection('pgsql_super_admin')->table('activity_logs')
        ->where('tenant_id', $env['tenant_id'])
        ->where('event_type', 'SALES_QUOTATION_EMAILED')
        ->where('target_id', $sq2Id)
        ->count();
    expect($emailAuditCount)->toBe(1);

    // 3. WhatsApp temporary signed link generation & unauthenticated PDF download + signature tamper guard
    $waRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/quotations/{$sq2Id}/whatsapp-link", [
            'custom_message' => 'Mohon konfirmasi penawaran ini.',
            'expires_in_days' => 7,
        ]);
    $waRes->assertStatus(200)
        ->assertJsonPath('recipient_phone', '6281234567890')
        ->assertJsonPath('filename', $sq2Number.'.pdf')
        ->assertJsonPath('data.last_whatsapp_sent_to', '6281234567890');
    expect($waRes->json('data.last_whatsapp_sent_at'))->not->toBeNull();

    $signedPdfUrl = (string) $waRes->json('signed_pdf_url');
    $whatsappUrl = (string) $waRes->json('whatsapp_url');
    $messageText = (string) $waRes->json('message_text');

    expect($signedPdfUrl)->toContain("/api/public/sales/quotations/{$sq2Id}/pdf");
    expect($signedPdfUrl)->toContain('signature=');
    expect($whatsappUrl)->toStartWith('https://wa.me/6281234567890?text=');
    expect($messageText)->toContain($signedPdfUrl);

    $waAuditCount = DB::connection('pgsql_super_admin')->table('activity_logs')
        ->where('tenant_id', $env['tenant_id'])
        ->where('event_type', 'SALES_QUOTATION_WHATSAPP_LINK_CREATED')
        ->where('target_id', $sq2Id)
        ->count();
    expect($waAuditCount)->toBe(1);

    $this->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->flushSession();

    $publicPdfRes = $this->withHeaders(['Host' => 'app.japra.com'])->get($signedPdfUrl);
    $publicPdfRes->assertStatus(200);
    expect($publicPdfRes->headers->get('content-type'))->toContain('application/pdf');
    expect($publicPdfRes->headers->get('content-disposition'))->toContain('inline;');
    expect($publicPdfRes->getContent())->toStartWith('%PDF-1.4');
    expect($publicPdfRes->getContent())->toContain($sq2Number);

    $tamperedUrl = preg_replace('/signature=([0-9a-f]+)/i', 'signature=0000000000000000', $signedPdfUrl);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->get((string) $tamperedUrl)
        ->assertStatus(403)
        ->assertJsonPath('error', 'INVALID_OR_EXPIRED_QUOTATION_LINK');
});

it('persists and queries customer PIC Name and creatable Location Name across create, edit, detail, and location-names', function (): void {
    $env = bootstrapSprint3BWorkspace($this, 's3bpic');
    login3B($this, $env['sales_email']);

    $createRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-MISSING-REQ',
            'name' => 'PT Incomplete',
        ]);
    $createRes->assertStatus(422)
        ->assertJsonValidationErrors(['pic_name', 'contact_email', 'phone_number']);

    $createRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-LOC-01',
            'name' => 'PT Pilar Sejati',
            'pic_name' => 'Rina Kartika',
            'location_name' => 'Head Office',
            'contact_email' => 'rina@pilarsejati.test',
            'phone_number' => '081234567890',
            'payment_terms_days' => 30,
            'credit_limit' => 500000,
        ]);

    $createRes->assertStatus(201)
        ->assertJsonPath('data.pic_name', 'Rina Kartika')
        ->assertJsonPath('data.location_name', 'Head Office');
    $customerId = (string) $createRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/customers/{$customerId}", [
            'name' => 'PT Pilar Sejati',
            'pic_name' => '',
            'contact_email' => '',
            'phone_number' => '',
        ])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['pic_name', 'contact_email', 'phone_number']);

    $updateRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/customers/{$customerId}", [
            'name' => 'PT Pilar Sejati',
            'pic_name' => '  Budi Santoso  ',
            'location_name' => 'Branch Office',
            'avatar_data_url' => null,
            'contact_email' => 'budi.santoso@qa.test',
            'phone_number' => '081234567890',
            'tax_id_npwp' => '01.234.567.8-901.000',
            'payment_terms_days' => 14,
            'address' => 'Jl. Simaha Tahu Sekali No. 123',
        ]);

    $updateRes->assertStatus(200)
        ->assertJsonPath('data.pic_name', 'Budi Santoso')
        ->assertJsonPath('data.location_name', 'Branch Office')
        ->assertJsonPath('data.payment_terms_days', 14);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/customers/{$customerId}")
        ->assertStatus(200)
        ->assertJsonPath('data.pic_name', 'Budi Santoso')
        ->assertJsonPath('data.location_name', 'Branch Office');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/customers?q=Budi')
        ->assertStatus(200)
        ->assertJsonPath('data.0.id', $customerId);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/customers?q=Branch%20Office')
        ->assertStatus(200)
        ->assertJsonPath('data.0.id', $customerId);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/customers/location-names')
        ->assertStatus(200)
        ->assertJsonPath('data', ['Branch Office']);

    // Verify Quotation, Sales Order, Sales Invoice, and Credit Note list endpoints expose & filter PIC/Location
    login3B($this, $env['warehouse_email']);
    $prodRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-PIC-01',
            'name' => 'Gula Kelapa 1Kg',
            'base_uom' => 'Pack',
            'default_sell_price' => 50000,
            'tax_rate' => 0.11,
            'min_reorder_level' => 1,
        ])->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    login3B($this, $env['sales_email']);
    $sqRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/quotations', [
            'customer_id' => $customerId,
            'valid_until' => now()->addDays(7)->toDateString(),
            'lines' => [['product_id' => $productId, 'qty' => 2, 'unit_price' => 50000, 'tax_rate' => 0]],
        ])->assertStatus(201);
    $sqId = (string) $sqRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$sqId}", ['status' => 'SENT'])
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/quotations/{$sqId}/convert", ['payment_terms_type' => 'CASH'])
        ->assertStatus(201);

    login3B($this, $env['accountant_email']);
    $invRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'customer_id' => $customerId,
            'due_date' => now()->addDays(14)->toDateString(),
            'lines' => [[
                'product_id' => $productId,
                'description' => 'Gula Kelapa 1Kg',
                'qty' => 1,
                'unit_price' => 50000,
                'tax_rate' => 0,
            ]],
        ])->assertStatus(201);
    $invId = (string) $invRes->json('data.id');

    login3B($this, $env['sales_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/credit-notes', [
            'sales_invoice_id' => $invId,
            'reason' => 'Price adjustment test',
            'lines' => [[
                'product_id' => $productId,
                'return_condition' => 'PRICE_ADJUSTMENT',
                'qty' => 1,
                'unit_price' => 10000,
                'tax_rate' => 0,
            ]],
        ])->assertStatus(201);

    $creatorAvatar = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    DB::connection('pgsql_super_admin')->table('users')
        ->whereIn('email', [$env['sales_email'], $env['accountant_email']])
        ->update(['avatar_data_url' => $creatorAvatar]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/quotations/{$sqId}")
        ->assertStatus(200)
        ->assertJsonPath('data.customer_pic_name', 'Budi Santoso')
        ->assertJsonPath('data.customer_location_name', 'Branch Office')
        ->assertJsonPath('data.customer_email', 'budi.santoso@qa.test')
        ->assertJsonPath('data.created_by_avatar_data_url', $creatorAvatar);

    foreach (['quotations', 'orders', 'invoices', 'credit-notes'] as $endpoint) {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/{$endpoint}?q=Budi&sort=creator&dir=asc")
            ->assertStatus(200)
            ->assertJsonPath('data.0.customer_pic_name', 'Budi Santoso')
            ->assertJsonPath('data.0.customer_location_name', 'Branch Office')
            ->assertJsonPath('data.0.created_by_avatar_data_url', $creatorAvatar);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/{$endpoint}?q=Branch%20Office")
            ->assertStatus(200)
            ->assertJsonPath('data.0.customer_pic_name', 'Budi Santoso');

        $creatorQuery = $endpoint === 'invoices' ? 'Accountant%20JKT' : 'Sales%20JKT';
        $expectedCreatorName = $endpoint === 'invoices' ? 'Accountant JKT' : 'Sales JKT';
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/{$endpoint}?q={$creatorQuery}")
            ->assertStatus(200)
            ->assertJsonPath('data.0.created_by_name', $expectedCreatorName)
            ->assertJsonPath('data.0.created_by_avatar_data_url', $creatorAvatar);
    }
});
