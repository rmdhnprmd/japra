<?php

declare(strict_types=1);

use App\Models\ApprovalItem;
use App\Models\CashBankAccount;
use App\Models\GoodsReceivedNote;
use App\Models\GoodsReceivedNoteLine;
use App\Models\JournalEntry;
use App\Models\Permission;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\Role;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\SupplierBillLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\ApSodRoutingService;
use App\Services\Approvals\FinanceApprovalOutcomeHandler;
use App\Services\Auth\TotpService;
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
 * Bootstraps an ACTIVE BUSINESS STRICT tenant with Branch A (BM, Purchasing, Accountant),
 * Branch B (Solo BM), default COA, a Supplier, and a Cash/Bank account.
 *
 * @return array<string, string>
 */
function bootstrapApAuditWorkspace(mixed $test, string $prefix = 'apaud'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'AP Audit TA',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT AP Audit',
        ])->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = strtolower($prefix.'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT AP Audit',
            'display_name' => 'AP Audit',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Retail Unit',
            'unit_type' => 'RETAIL',
        ])->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])->assertStatus(200);
    $branchAId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'ACCOUNTANT'],
        ])->assertStatus(200);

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

    $totp = app(TotpService::class);
    $taMfaSecret = $totp->generateSecret();
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $taUserId)
        ->update(['is_mfa_enabled' => true, 'mfa_secret' => $taMfaSecret]);

    $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => (string) $step2->json('business_unit.id'),
            'name' => 'Cabang Bandung',
            'code' => 'BDG-02',
            'timezone' => 'Asia/Jakarta',
        ])->assertStatus(201);
    $branchBId = (string) $branchBRes->json('branch.id');

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles')
        ->assertStatus(200);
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
            ])->assertStatus(201);

        return (string) $res->json('member.id');
    };

    $bmEmail = "{$prefix}.bm@example.test";
    $bmBEmail = "{$prefix}.bmb@example.test";
    $purchasingEmail = "{$prefix}.po@example.test";
    $accountantEmail = "{$prefix}.acc@example.test";

    $bmUserId = $createMember('BM JKT', $bmEmail, 'BRANCH_MANAGER', $branchAId);
    $bmBUserId = $createMember('Solo BM BDG', $bmBEmail, 'BRANCH_MANAGER', $branchBId);
    $purchasingUserId = $createMember('Purchasing JKT', $purchasingEmail, 'PURCHASING', $branchAId);
    $accountantUserId = $createMember('Accountant JKT', $accountantEmail, 'ACCOUNTANT', $branchAId);

    // Bootstrap default COA as TA, then create Cash/Bank Account as Accountant (STRICT SoD)
    $coaRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/coa')
        ->assertStatus(200);
    $bankCoaId = (string) collect($coaRes->json('data'))->firstWhere('code', '1102')['id'];

    loginApAudit($test, $accountantEmail);

    // Create Cash/Bank Account on Branch A with 10,000,000 opening balance and approve via TA (S-04 Tier-2 SoD)
    $bankRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $branchAId,
            'account_id' => $bankCoaId,
            'name' => 'BCA Operasional JKT',
            'account_type' => 'BANK',
            'opening_balance' => 10000000,
        ])->assertStatus(201);
    $bankId = (string) $bankRes->json('data.id');
    $obApprovalId = (string) $bankRes->json('opening_balance_approval_item_id');

    loginApAudit($test, $taEmail, $taMfaSecret);
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$obApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Approve initial BCA opening balance',
        ])->assertStatus(200);
    loginApAudit($test, $accountantEmail);

    // Create Supplier directly under tenant RLS
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
    $supplier = Supplier::query()->create([
        'tenant_id' => $tenantId,
        'code' => 'SUP-AUD-01',
        'name' => 'PT Pemasok Audit',
        'bank_code' => 'BCA',
        'bank_account_number' => '1234567890',
        'bank_account_holder' => 'PT Pemasok Audit',
        'is_active' => true,
    ]);

    return [
        'tenant_id' => $tenantId,
        'business_unit_id' => (string) $step2->json('business_unit.id'),
        'ta_user_id' => $taUserId,
        'ta_mfa_secret' => $taMfaSecret,
        'bm_user_id' => $bmUserId,
        'bm_b_user_id' => $bmBUserId,
        'purchasing_user_id' => $purchasingUserId,
        'accountant_user_id' => $accountantUserId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'bank_id' => $bankId,
        'supplier_id' => $supplier->id,
        'ta_email' => $taEmail,
        'bm_email' => $bmEmail,
        'bm_b_email' => $bmBEmail,
        'purchasing_email' => $purchasingEmail,
        'accountant_email' => $accountantEmail,
    ];
}

function loginApAudit(mixed $test, string $email, ?string $mfaSecret = null): void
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

it('enforces S-01 payment lock and S-04 settlement amount bounds without double-posting GL or over-debiting cash/bank', function (): void {
    $env = bootstrapApAuditWorkspace($this, 'aps01');
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);

    // Seed an APPROVED Path 1 bill (created by Purchasing, verified by Accountant, approved by BM)
    $bill = SupplierBill::query()->create([
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'supplier_id' => $env['supplier_id'],
        'bill_number' => 'BILL-S01-001',
        'vendor_invoice_no' => 'VINV-S01-001',
        'status' => 'APPROVED',
        'total_amount' => 500000,
        'paid_amount' => 0,
        'due_date' => now()->addDays(14)->toDateString(),
        'created_by' => $env['purchasing_user_id'],
        'verified_by' => $env['accountant_user_id'],
        'approved_by' => $env['bm_user_id'],
        'submitted_at' => now(),
        'verified_at' => now(),
        'approved_at' => now(),
    ]);
    SupplierBillLine::query()->create([
        'tenant_id' => $env['tenant_id'],
        'supplier_bill_id' => $bill->id,
        'description' => 'Service Audit S-01',
        'qty' => 1,
        'unit_price' => 500000,
        'tax_rate' => 0,
        'line_total' => 500000,
    ]);

    loginApAudit($this, $env['accountant_email']);

    // S-04: Reject negative & zero settlement request amounts via FormRequest (422)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill->id}/request-settlement", [
            'amount' => -10000,
        ])->assertStatus(422);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill->id}/request-settlement", [
            'amount' => 0,
        ])->assertStatus(422);

    // S-04: Reject settlement request exceeding open amount (422 INVALID_AP_PAYMENT_AMOUNT)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill->id}/request-settlement", [
            'amount' => 500001,
        ])->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_AP_PAYMENT_AMOUNT');

    // S-04: Accept valid partial settlement request (200 ESCALATED)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill->id}/request-settlement", [
            'amount' => 200000,
            'notes' => 'Partial settlement request',
        ])->assertStatus(200)
        ->assertJsonPath('status', 'ESCALATED');

    // S-01: Pay partial amount (300,000) -> PARTIALLY_PAID
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill->id}/pay", [
            'cash_bank_account_id' => $env['bank_id'],
            'amount' => 300000,
            'transfer_reference' => 'TRF-PART-1',
        ])->assertStatus(200)
        ->assertJsonPath('data.status', 'PARTIALLY_PAID');

    // S-01: Attempt overpayment (250,000 > remaining 200,000) -> 422 INVALID_AP_PAYMENT_AMOUNT
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill->id}/pay", [
            'cash_bank_account_id' => $env['bank_id'],
            'amount' => 250000,
            'transfer_reference' => 'TRF-OVERPAY',
        ])->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_AP_PAYMENT_AMOUNT');

    // Pay exact remaining 200,000 -> PAID
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill->id}/pay", [
            'cash_bank_account_id' => $env['bank_id'],
            'amount' => 200000,
            'transfer_reference' => 'TRF-PART-2',
        ])->assertStatus(200)
        ->assertJsonPath('data.status', 'PAID');

    // S-01: Attempt paying an already PAID bill -> 422 BILL_NOT_PAYABLE
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill->id}/pay", [
            'cash_bank_account_id' => $env['bank_id'],
            'amount' => 100000,
            'transfer_reference' => 'TRF-DOUBLE',
        ])->assertStatus(422)
        ->assertJsonPath('error', 'BILL_NOT_PAYABLE');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    $bank = CashBankAccount::query()->findOrFail($env['bank_id']);
    expect((float) $bank->balance)->toBe(9500000.0);

    $paymentJournals = JournalEntry::query()
        ->where('tenant_id', $env['tenant_id'])
        ->where('source_type', 'AP_PAYMENT')
        ->where('source_id', $bill->id)
        ->count();
    expect($paymentJournals)->toBe(2);
});

it('enforces S-02 3-way verification lock, duplicate escalation guard, and stale approval outcome guard', function (): void {
    $env = bootstrapApAuditWorkspace($this, 'aps02');
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);

    // Bill 1: Verify once, second verify must return 422 without double accrual GL
    $bill1 = SupplierBill::query()->create([
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'supplier_id' => $env['supplier_id'],
        'bill_number' => 'BILL-S02-001',
        'vendor_invoice_no' => 'VINV-S02-001',
        'status' => 'PENDING_VERIFICATION',
        'total_amount' => 250000,
        'paid_amount' => 0,
        'due_date' => now()->addDays(14)->toDateString(),
        'created_by' => $env['purchasing_user_id'],
        'submitted_at' => now(),
    ]);
    SupplierBillLine::query()->create([
        'tenant_id' => $env['tenant_id'],
        'supplier_bill_id' => $bill1->id,
        'description' => 'Service Audit S-02A',
        'qty' => 1,
        'unit_price' => 250000,
        'tax_rate' => 0,
        'line_total' => 250000,
    ]);

    loginApAudit($this, $env['accountant_email']);

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill1->id}/verify-3way")
        ->assertStatus(200);

    // Second verify on already VERIFIED bill -> 422 BILL_NOT_PENDING_VERIFICATION
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill1->id}/verify-3way")
        ->assertStatus(422)
        ->assertJsonPath('error', 'BILL_NOT_PENDING_VERIFICATION');

    // Escalate verify on already VERIFIED bill -> 422 BILL_NOT_PENDING_VERIFICATION
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill1->id}/escalate-verify")
        ->assertStatus(422)
        ->assertJsonPath('error', 'BILL_NOT_PENDING_VERIFICATION');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    $accrualCount = JournalEntry::query()
        ->where('tenant_id', $env['tenant_id'])
        ->where('source_type', 'AP_BILL_VERIFY')
        ->where('source_id', $bill1->id)
        ->count();
    expect($accrualCount)->toBe(1);

    // Bill 2: Duplicate escalate-verify returns 409, and stale SUPPLIER_BILL_VERIFY approval throws without double accrual GL
    $bill2 = SupplierBill::query()->create([
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'supplier_id' => $env['supplier_id'],
        'bill_number' => 'BILL-S02-002',
        'vendor_invoice_no' => 'VINV-S02-002',
        'status' => 'PENDING_VERIFICATION',
        'total_amount' => 300000,
        'paid_amount' => 0,
        'due_date' => now()->addDays(14)->toDateString(),
        'created_by' => $env['purchasing_user_id'],
        'submitted_at' => now(),
    ]);
    SupplierBillLine::query()->create([
        'tenant_id' => $env['tenant_id'],
        'supplier_bill_id' => $bill2->id,
        'description' => 'Service Audit S-02B',
        'qty' => 1,
        'unit_price' => 300000,
        'tax_rate' => 0,
        'line_total' => 300000,
    ]);

    $esc1 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill2->id}/escalate-verify")
        ->assertStatus(200);
    $approvalItemId = (string) $esc1->json('approval_item_id');

    // Duplicate escalation while still active -> 409 VERIFICATION_ESCALATION_ALREADY_PENDING
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill2->id}/escalate-verify")
        ->assertStatus(409)
        ->assertJsonPath('error', 'VERIFICATION_ESCALATION_ALREADY_PENDING');

    // Simulate bill2 already verified directly before the stale approval item is processed
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill2->id}/verify-3way")
        ->assertStatus(200);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    $tenant = Tenant::query()->findOrFail($env['tenant_id']);
    $ta = User::query()->findOrFail($env['ta_user_id']);
    $approvalItem = ApprovalItem::query()->findOrFail($approvalItemId);

    $handler = app(FinanceApprovalOutcomeHandler::class);
    expect(fn () => $handler->handle('SUPPLIER_BILL_VERIFY', $approvalItem, 'APPROVED', $ta))
        ->toThrow(InvalidArgumentException::class);

    $bill2AccrualCount = JournalEntry::query()
        ->where('tenant_id', $env['tenant_id'])
        ->where('source_type', 'AP_BILL_VERIFY')
        ->where('source_id', $bill2->id)
        ->count();
    expect($bill2AccrualCount)->toBe(1);
});

it('eliminates O-02 N+1 queries on GET /api/finance/ap while preserving sod_path and three_way_match accuracy', function (): void {
    $env = bootstrapApAuditWorkspace($this, 'apo02');
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);

    $product = Product::query()->create([
        'tenant_id' => $env['tenant_id'],
        'business_unit_id' => $env['business_unit_id'],
        'sku' => 'SKU-O02-01',
        'name' => 'Audit Product O02',
        'base_uom' => 'PCS',
        'default_sell_price' => 75000,
        'tax_rate' => 0,
        'is_stock_tracked' => true,
    ]);

    $seedBillWithPo = function (int $idx) use ($env, $product): SupplierBill {
        $po = PurchaseOrder::query()->create([
            'tenant_id' => $env['tenant_id'],
            'branch_id' => $env['branch_a_id'],
            'supplier_id' => $env['supplier_id'],
            'po_number' => sprintf('PO-O02-%03d', $idx),
            'status' => 'PARTIALLY_RECEIVED',
            'subtotal' => 100000 * $idx,
            'tax_total' => 0,
            'grand_total' => 100000 * $idx,
            'created_by' => $env['purchasing_user_id'],
        ]);

        $poLine = PurchaseOrderLine::query()->create([
            'tenant_id' => $env['tenant_id'],
            'purchase_order_id' => $po->id,
            'product_id' => $product->id,
            'uom_name' => 'PCS',
            'conversion_to_base' => 1,
            'ordered_qty' => 2,
            'received_qty' => 2,
            'unit_price' => 50000 * $idx,
            'tax_rate' => 0,
            'line_total' => 100000 * $idx,
        ]);

        $grn = GoodsReceivedNote::query()->create([
            'tenant_id' => $env['tenant_id'],
            'branch_id' => $env['branch_a_id'],
            'purchase_order_id' => $po->id,
            'grn_number' => sprintf('GRN-O02-%03d', $idx),
            'status' => 'POSTED',
            'received_by' => $env['bm_user_id'],
            'received_at' => now(),
        ]);

        GoodsReceivedNoteLine::query()->create([
            'tenant_id' => $env['tenant_id'],
            'goods_received_note_id' => $grn->id,
            'purchase_order_line_id' => $poLine->id,
            'product_id' => $product->id,
            'uom_name' => 'PCS',
            'conversion_to_base' => 1,
            'received_qty' => 2,
            'damaged_qty' => 0,
            'unit_cost' => 50000 * $idx,
            'line_total' => 100000 * $idx,
        ]);

        $bill = SupplierBill::query()->create([
            'tenant_id' => $env['tenant_id'],
            'branch_id' => $env['branch_a_id'],
            'purchase_order_id' => $po->id,
            'supplier_id' => $env['supplier_id'],
            'bill_number' => sprintf('BILL-O02-%03d', $idx),
            'vendor_invoice_no' => sprintf('VINV-O02-%03d', $idx),
            'status' => 'PENDING_VERIFICATION',
            'total_amount' => 100000 * $idx,
            'paid_amount' => 0,
            'due_date' => now()->addDays(14)->toDateString(),
            'created_by' => $env['purchasing_user_id'],
            'submitted_at' => now(),
        ]);

        SupplierBillLine::query()->create([
            'tenant_id' => $env['tenant_id'],
            'supplier_bill_id' => $bill->id,
            'description' => "Line O02-{$idx}",
            'qty' => 2,
            'unit_price' => 50000 * $idx,
            'tax_rate' => 0,
            'line_total' => 100000 * $idx,
        ]);

        return $bill;
    };

    $firstBill = $seedBillWithPo(1);

    loginApAudit($this, $env['accountant_email']);

    // Warm up session/auth caches, then measure query count for 1 bill
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/ap')
        ->assertStatus(200);

    DB::flushQueryLog();
    DB::enableQueryLog();
    $res1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/ap')
        ->assertStatus(200);
    $queriesWith1Bill = count(DB::getQueryLog());
    DB::disableQueryLog();

    expect($res1->json('data'))->toHaveCount(1);

    // Seed 5 additional PO-linked bills + 1 manual Branch B bill (total 7 bills)
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    for ($i = 2; $i <= 6; $i++) {
        $seedBillWithPo($i);
    }

    DB::flushQueryLog();
    DB::enableQueryLog();
    $res6 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/ap')
        ->assertStatus(200);
    $queriesWith6Bills = count(DB::getQueryLog());
    DB::disableQueryLog();

    expect($res6->json('data'))->toHaveCount(6);
    // Query count MUST remain constant (no N+1 scaling as bills increase from 1 -> 6)
    expect($queriesWith6Bills)->toBe($queriesWith1Bill);

    // Verify batched output matches single-bill ApSodRoutingService output
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    $routing = app(ApSodRoutingService::class);
    $expectedPath = $routing->resolvePath($env['tenant_id'], $firstBill->fresh());
    $expectedMatch = $routing->evaluateThreeWayMatch($firstBill->fresh());

    $payloadForFirst = collect($res6->json('data'))->firstWhere('id', $firstBill->id);
    expect($payloadForFirst['sod_path'])->toBe($expectedPath['path_code']);
    expect($payloadForFirst['three_way_match'])->toEqual($expectedMatch);
    expect($payloadForFirst['three_way_match']['matched'])->toBeTrue();
    expect((float) $payloadForFirst['three_way_match']['grn_received_subtotal'])->toBe(100000.0);
});

it('enforces S-04 AP requestSettlement permission guard and PATH_3_NO_ACCOUNTANT non-BM SoD block', function (): void {
    $env = bootstrapApAuditWorkspace($this, 'aps04');

    // 1. Create a read-only custom role with ONLY finance.view and a PURCHASING user on 0-Accountant Branch B
    loginApAudit($this, $env['ta_email'], $env['ta_mfa_secret']);

    $rolesRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles')
        ->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    $financeViewPermissionId = (string) Permission::query()->where('code', 'finance.view')->value('id');
    $viewerRole = Role::query()->create([
        'tenant_id' => $env['tenant_id'],
        'code' => 'FINANCE_VIEWER_ONLY',
        'name' => 'Finance Viewer Only',
        'is_built_in' => false,
    ]);
    $viewerRole->permissions()->attach($financeViewPermissionId);
    $viewerRoleId = (string) $viewerRole->id;

    $viewerEmail = 'aps04.viewer@example.test';
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Finance Viewer JKT',
            'credential_method' => 'EMAIL',
            'email' => $viewerEmail,
            'branch_id' => $env['branch_a_id'],
            'role_ids' => [$viewerRoleId],
            'password' => 'StrongPass#2026',
        ])->assertStatus(201);

    $payBillPermissionId = (string) Permission::query()->where('code', 'purchasing.pay_bill')->value('id');
    $apClerkRole = Role::query()->create([
        'tenant_id' => $env['tenant_id'],
        'code' => 'AP_CLERK_CUSTOM',
        'name' => 'AP Clerk Custom',
        'is_built_in' => false,
    ]);
    $apClerkRole->permissions()->attach($payBillPermissionId);

    $apClerkBEmail = 'aps04.clerkb@example.test';
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'AP Clerk BDG',
            'credential_method' => 'EMAIL',
            'email' => $apClerkBEmail,
            'branch_id' => $env['branch_b_id'],
            'role_ids' => [(string) $apClerkRole->id],
            'password' => 'StrongPass#2026',
        ])->assertStatus(201);

    // Seed a funded Cash/Bank account on Branch B directly under RLS
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    $coaBankId = (string) CashBankAccount::query()->where('id', $env['bank_id'])->value('coa_id');
    $bankB = CashBankAccount::query()->create([
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_b_id'],
        'coa_id' => $coaBankId,
        'name' => 'BCA Operasional BDG',
        'account_type' => 'BANK',
        'balance' => 5000000,
        'is_active' => true,
    ]);

    $billA = SupplierBill::query()->create([
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'supplier_id' => $env['supplier_id'],
        'bill_number' => 'BILL-S04-A',
        'vendor_invoice_no' => 'VINV-S04-A',
        'bill_date' => now()->toDateString(),
        'due_date' => now()->addDays(14)->toDateString(),
        'subtotal' => 500000,
        'tax_amount' => 0,
        'total_amount' => 500000,
        'paid_amount' => 0,
        'status' => 'APPROVED',
        'is_manual' => false,
        'created_by' => $env['purchasing_user_id'],
        'verified_by' => $env['accountant_user_id'],
        'approved_by' => $env['bm_user_id'],
    ]);

    // 2. Read-only finance.view role MUST be blocked from request-settlement
    loginApAudit($this, $viewerEmail);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/ap/{$billA->id}/request-settlement", [
            'cash_bank_account_id' => $env['bank_id'],
            'amount' => 500000,
            'payment_date' => now()->toDateString(),
        ])->assertStatus(403);

    // 3. PATH_3_NO_ACCOUNTANT (Branch B): PURCHASING (non-BM) MUST be blocked with SOD_NO_INDEPENDENT_CHECKER
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    $billB = SupplierBill::query()->create([
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_b_id'],
        'supplier_id' => $env['supplier_id'],
        'bill_number' => 'BILL-S04-B',
        'vendor_invoice_no' => 'VINV-S04-B',
        'bill_date' => now()->toDateString(),
        'due_date' => now()->addDays(14)->toDateString(),
        'subtotal' => 500000,
        'tax_amount' => 0,
        'total_amount' => 500000,
        'paid_amount' => 0,
        'status' => 'APPROVED',
        'is_manual' => false,
        'created_by' => $env['purchasing_user_id'],
        'verified_by' => $env['bm_b_user_id'],
        'approved_by' => $env['bm_b_user_id'],
    ]);

    loginApAudit($this, $apClerkBEmail);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/ap/{$billB->id}/pay", [
            'cash_bank_account_id' => $bankB->id,
            'amount' => 500000,
            'payment_date' => now()->toDateString(),
            'transfer_reference' => 'TRF-S04-POB',
        ])->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_NO_INDEPENDENT_CHECKER');

    // 4. PATH_3_NO_ACCOUNTANT (Branch B): BM within manager limit succeeds
    loginApAudit($this, $env['bm_b_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/ap/{$billB->id}/pay", [
            'cash_bank_account_id' => $bankB->id,
            'amount' => 500000,
            'payment_date' => now()->toDateString(),
            'transfer_reference' => 'TRF-S04-BMB',
        ])->assertStatus(200)
        ->assertJsonPath('sod_path', 'PATH_3_NO_ACCOUNTANT')
        ->assertJsonPath('data.status', 'PAID');
});

it('reverses AP_BILL_VERIFY accrual GL on REJECTED and REQUEST_CHANGES and guards VERIFIED status in handleSupplierBill (L-04)', function (): void {
    $env = bootstrapApAuditWorkspace($this, 'apl04');
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);

    // Case A: REJECTED verified bill must automatically post an exact reversing GL journal (net GL = 0)
    $billReject = SupplierBill::query()->create([
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'supplier_id' => $env['supplier_id'],
        'bill_number' => 'BILL-L04-REJ',
        'vendor_invoice_no' => 'VINV-L04-REJ',
        'status' => 'PENDING_VERIFICATION',
        'total_amount' => 450000,
        'paid_amount' => 0,
        'due_date' => now()->addDays(14)->toDateString(),
        'created_by' => $env['purchasing_user_id'],
        'submitted_at' => now(),
    ]);
    SupplierBillLine::query()->create([
        'tenant_id' => $env['tenant_id'],
        'supplier_bill_id' => $billReject->id,
        'description' => 'Service L-04 Reject',
        'qty' => 1,
        'unit_price' => 450000,
        'tax_rate' => 0,
        'line_total' => 450000,
    ]);

    loginApAudit($this, $env['accountant_email']);
    $verifyRej = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$billReject->id}/verify-3way")
        ->assertStatus(200);
    $rejApprovalId = (string) $verifyRej->json('approval_item_id');

    loginApAudit($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$rejApprovalId}/reject", [
            'version' => 1,
            'decision_notes' => 'Duplicate vendor invoice — reject bill',
        ])->assertStatus(200);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    expect($billReject->fresh()->status)->toBe('CANCELLED');

    $accrualRej = JournalEntry::query()
        ->where('tenant_id', $env['tenant_id'])
        ->where('source_type', 'AP_BILL_VERIFY')
        ->where('source_id', $billReject->id)
        ->firstOrFail();

    $reversalRej = JournalEntry::query()
        ->where('tenant_id', $env['tenant_id'])
        ->where('reversal_of_journal_id', $accrualRej->id)
        ->first();
    expect($reversalRej)->not->toBeNull();

    $netApForRejectedBill = (float) DB::table('journal_entry_lines as l')
        ->join('chart_of_accounts as c', 'c.id', '=', 'l.coa_id')
        ->whereIn('l.journal_entry_id', [$accrualRej->id, $reversalRej->id])
        ->where('c.code', '2101')
        ->selectRaw('COALESCE(SUM(l.credit - l.debit), 0) as net_ap')
        ->value('net_ap');
    expect(round($netApForRejectedBill, 2))->toBe(0.0);

    // Guard check: stale handleSupplierBill call on non-VERIFIED (CANCELLED) bill must throw InvalidArgumentException
    $bm = User::query()->findOrFail($env['bm_user_id']);
    $rejApprovalItem = ApprovalItem::query()->findOrFail($rejApprovalId);
    $handler = app(FinanceApprovalOutcomeHandler::class);
    expect(fn () => $handler->handle('SUPPLIER_BILL', $rejApprovalItem, 'APPROVED', $bm))
        ->toThrow(InvalidArgumentException::class);

    // Case B: REQUEST_CHANGES reverses accrual -> re-submit -> re-verify -> APPROVE leaves exact single AP balance (no double-posting)
    $billRevise = SupplierBill::query()->create([
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'supplier_id' => $env['supplier_id'],
        'bill_number' => 'BILL-L04-RC',
        'vendor_invoice_no' => 'VINV-L04-RC',
        'status' => 'PENDING_VERIFICATION',
        'total_amount' => 300000,
        'paid_amount' => 0,
        'due_date' => now()->addDays(14)->toDateString(),
        'created_by' => $env['purchasing_user_id'],
        'submitted_at' => now(),
    ]);
    SupplierBillLine::query()->create([
        'tenant_id' => $env['tenant_id'],
        'supplier_bill_id' => $billRevise->id,
        'description' => 'Service L-04 Request Changes',
        'qty' => 1,
        'unit_price' => 300000,
        'tax_rate' => 0,
        'line_total' => 300000,
    ]);

    loginApAudit($this, $env['accountant_email']);
    $verifyRc1 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$billRevise->id}/verify-3way")
        ->assertStatus(200);
    $rcApprovalId1 = (string) $verifyRc1->json('approval_item_id');

    loginApAudit($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$rcApprovalId1}/request-changes", [
            'version' => 1,
            'decision_notes' => 'Attach revised vendor invoice scan',
        ])->assertStatus(200);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    expect($billRevise->fresh()->status)->toBe('DRAFT');

    // Purchasing re-submits -> Accountant re-verifies -> BM approves
    loginApAudit($this, $env['purchasing_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$billRevise->id}/submit")
        ->assertStatus(200);

    loginApAudit($this, $env['accountant_email']);
    $verifyRc2 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$billRevise->id}/verify-3way")
        ->assertStatus(200);
    $rcApprovalId2 = (string) $verifyRc2->json('approval_item_id');

    loginApAudit($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$rcApprovalId2}/approve", [
            'version' => 1,
            'decision_notes' => 'Approved after revision',
        ])->assertStatus(200);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    expect($billRevise->fresh()->status)->toBe('APPROVED');

    $accrualIds = JournalEntry::query()
        ->where('tenant_id', $env['tenant_id'])
        ->where('source_type', 'AP_BILL_VERIFY')
        ->where('source_id', $billRevise->id)
        ->pluck('id')
        ->all();
    expect($accrualIds)->toHaveCount(2);

    $reversalIds = JournalEntry::query()
        ->where('tenant_id', $env['tenant_id'])
        ->whereIn('reversal_of_journal_id', $accrualIds)
        ->pluck('id')
        ->all();
    expect($reversalIds)->toHaveCount(1);

    $netApForRevisedBill = (float) DB::table('journal_entry_lines as l')
        ->join('chart_of_accounts as c', 'c.id', '=', 'l.coa_id')
        ->whereIn('l.journal_entry_id', array_merge($accrualIds, $reversalIds))
        ->where('c.code', '2101')
        ->selectRaw('COALESCE(SUM(l.credit - l.debit), 0) as net_ap')
        ->value('net_ap');
    expect(round($netApForRevisedBill, 2))->toBe(300000.0);
});

it('prevents multi-bill over-billing bypass against shared PO GRN totals in both single-bill and batch 3-way match (L-05)', function (): void {
    $env = bootstrapApAuditWorkspace($this, 'apl05');
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);

    $product = Product::query()->create([
        'tenant_id' => $env['tenant_id'],
        'business_unit_id' => $env['business_unit_id'],
        'sku' => 'SKU-L05-01',
        'name' => 'Audit Product L05',
        'base_uom' => 'PCS',
        'default_sell_price' => 60000,
        'tax_rate' => 0,
        'is_stock_tracked' => true,
    ]);

    $po = PurchaseOrder::query()->create([
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'supplier_id' => $env['supplier_id'],
        'po_number' => 'PO-L05-001',
        'status' => 'PARTIALLY_RECEIVED',
        'subtotal' => 400000,
        'tax_total' => 0,
        'grand_total' => 400000,
        'created_by' => $env['purchasing_user_id'],
    ]);

    $poLine = PurchaseOrderLine::query()->create([
        'tenant_id' => $env['tenant_id'],
        'purchase_order_id' => $po->id,
        'product_id' => $product->id,
        'uom_name' => 'PCS',
        'conversion_to_base' => 1,
        'ordered_qty' => 10,
        'received_qty' => 10,
        'unit_price' => 40000,
        'tax_rate' => 0,
        'line_total' => 400000,
    ]);

    $grn = GoodsReceivedNote::query()->create([
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'purchase_order_id' => $po->id,
        'grn_number' => 'GRN-L05-001',
        'status' => 'POSTED',
        'received_by' => $env['bm_user_id'],
        'received_at' => now(),
    ]);

    GoodsReceivedNoteLine::query()->create([
        'tenant_id' => $env['tenant_id'],
        'goods_received_note_id' => $grn->id,
        'purchase_order_line_id' => $poLine->id,
        'product_id' => $product->id,
        'uom_name' => 'PCS',
        'conversion_to_base' => 1,
        'received_qty' => 10,
        'damaged_qty' => 0,
        'unit_cost' => 40000,
        'line_total' => 400000,
    ]);

    $makePoBill = function (string $code, float $qty, float $unitPrice) use ($env, $po): SupplierBill {
        $total = round($qty * $unitPrice, 4);
        $bill = SupplierBill::query()->create([
            'tenant_id' => $env['tenant_id'],
            'branch_id' => $env['branch_a_id'],
            'purchase_order_id' => $po->id,
            'supplier_id' => $env['supplier_id'],
            'bill_number' => "BILL-L05-{$code}",
            'vendor_invoice_no' => "VINV-L05-{$code}",
            'status' => 'PENDING_VERIFICATION',
            'total_amount' => $total,
            'paid_amount' => 0,
            'due_date' => now()->addDays(14)->toDateString(),
            'created_by' => $env['purchasing_user_id'],
            'submitted_at' => now(),
        ]);

        SupplierBillLine::query()->create([
            'tenant_id' => $env['tenant_id'],
            'supplier_bill_id' => $bill->id,
            'description' => "PO Line {$code}",
            'qty' => $qty,
            'unit_price' => $unitPrice,
            'tax_rate' => 0,
            'line_total' => $total,
        ]);

        return $bill;
    };

    $bill1 = $makePoBill('A', 6, 40000); // 240,000
    $bill2 = $makePoBill('B', 6, 40000); // 240,000 -> exceeds remaining 4 qty / 160,000 once bill1 is verified
    $bill3 = $makePoBill('C', 4, 40000); // 160,000 -> fits remaining capacity exactly
    $bill4 = $makePoBill('D', 1, 40000); //  40,000 -> exceeds 0 remaining capacity

    loginApAudit($this, $env['accountant_email']);

    // 1. Verify Bill 1 (qty 6 / 240,000) -> succeeds
    $verify1 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill1->id}/verify-3way")
        ->assertStatus(200);
    $bill1ApprovalId = (string) $verify1->json('approval_item_id');

    // 2. Verify Bill 2 (qty 6 / 240,000) -> blocked (422 THREE_WAY_MATCH_MISMATCH)
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill2->id}/verify-3way")
        ->assertStatus(422)
        ->assertJsonPath('error', 'THREE_WAY_MATCH_MISMATCH');

    // 3. Batch GET /api/finance/ap must agree with single-bill evaluation for both Bill 1 (matched) and Bill 2 (unmatched)
    $apIndex = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/ap')
        ->assertStatus(200);
    $rowsById = collect($apIndex->json('data'))->keyBy('id');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    $routing = app(ApSodRoutingService::class);
    expect($rowsById[$bill1->id]['three_way_match'])->toEqual($routing->evaluateThreeWayMatch($bill1->fresh()));
    expect($rowsById[$bill2->id]['three_way_match'])->toEqual($routing->evaluateThreeWayMatch($bill2->fresh()));
    expect($rowsById[$bill1->id]['three_way_match']['matched'])->toBeTrue();
    expect($rowsById[$bill2->id]['three_way_match']['matched'])->toBeFalse();

    // 4. Verify Bill 3 (exact remaining qty 4 / 160,000) -> succeeds; Bill 4 (qty 1 / 40,000) -> blocked
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill3->id}/verify-3way")
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill4->id}/verify-3way")
        ->assertStatus(422)
        ->assertJsonPath('error', 'THREE_WAY_MATCH_MISMATCH');

    // 5. Rejecting Bill 1 (CANCELLED) frees its 6 qty / 240,000 capacity so Bill 2 now passes verify-3way
    loginApAudit($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$bill1ApprovalId}/reject", [
            'version' => 1,
            'decision_notes' => 'Reject Bill 1 to free PO GRN capacity',
        ])->assertStatus(200);

    loginApAudit($this, $env['accountant_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/ap/{$bill2->id}/verify-3way")
        ->assertStatus(200);
});
