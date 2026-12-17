<?php

declare(strict_types=1);

use App\Models\ArReceipt;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\CreditNote;
use App\Models\Customer;
use App\Models\CustomerRefund;
use App\Models\Product;
use App\Models\Role;
use App\Models\User;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Auth\TotpService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    Cache::flush();
});

function phase2Credit_ensurePostgresReady(mixed $test): void
{
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $test->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
}

function phase2Credit_loginAs(mixed $test, string $email, ?string $mfaSecret = null): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout', []);
    $test->flushSession();

    $res = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ]);

    if ($res->json('status') === 'mfa_required' && $mfaSecret !== null) {
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/mfa/verify', [
                'code' => app(TotpService::class)->generateCode($mfaSecret),
            ])
            ->assertOk();

        return;
    }

    $res->assertOk();
}

/**
 * @return array{
 *     tenant_id: string,
 *     branch_id: string,
 *     branch2_id: string,
 *     admin_email: string,
 *     admin_mfa_secret: string,
 *     accountant_email: string,
 *     accountant2_email: string,
 *     accountant_b2_email: string,
 *     accountant2_b2_email: string,
 *     sales_email: string,
 *     bm_email: string,
 *     customer_id: string,
 *     product_id: string,
 *     cash_bank_id: string,
 *     cash_bank_b2_id: string,
 * }
 */
function phase2Credit_bootstrapWorkspace(mixed $test, string $tag = 'p2'): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-{$tag}-{$run}@japra-test.id";

    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT Credit Phase2 {$tag} {$run}",
            'full_name' => 'Tenant Admin Credit',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = strtolower("p2-{$tag}-".substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT Credit Phase2 {$tag} {$run}",
            'display_name' => "PT Credit Phase2 {$tag} {$run}",
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertOk();

    $buId = (string) $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
            'unit_type' => 'RETAIL',
        ])
        ->assertOk()
        ->json('business_unit.id');

    $branchId = (string) $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])
        ->assertOk()
        ->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'SALES', 'FINANCE', 'INVENTORY'],
            'active_roles' => ['BRANCH_MANAGER', 'SALES_STAFF', 'ACCOUNTANT', 'WAREHOUSE_STAFF'],
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])
        ->assertOk();
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])
        ->assertOk();
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertOk();

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

    $taMfaSecret = app(TotpService::class)->generateSecret();
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $taUserId)
        ->update(['is_mfa_enabled' => true, 'mfa_secret' => $taMfaSecret]);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);

    $branch2 = Branch::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'name' => 'Cabang Bandung',
        'code' => 'BDG-01',
        'timezone' => 'Asia/Jakarta',
        'is_active' => true,
        'is_sample_data' => false,
    ]);

    $accRole = Role::query()->where('tenant_id', $tenantId)->where('code', 'ACCOUNTANT')->firstOrFail();
    $salesRole = Role::query()->where('tenant_id', $tenantId)->where('code', 'SALES_STAFF')->firstOrFail();
    $bmRole = Role::query()->where('tenant_id', $tenantId)->where('code', 'BRANCH_MANAGER')->firstOrFail();

    $accEmail = "acc-{$tag}-{$run}@japra-test.id";
    $accUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Accountant JKT',
        'email' => $accEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $accUser->roles()->attach($accRole->id, ['tenant_id' => $tenantId]);

    $acc2Email = "acc2-{$tag}-{$run}@japra-test.id";
    $acc2User = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Accountant Maker JKT',
        'email' => $acc2Email,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $acc2User->roles()->attach($accRole->id, ['tenant_id' => $tenantId]);

    $accB2Email = "accb2-{$tag}-{$run}@japra-test.id";
    $accB2User = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branch2->id,
        'full_name' => 'Accountant BDG',
        'email' => $accB2Email,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $accB2User->roles()->attach($accRole->id, ['tenant_id' => $tenantId]);

    $acc2B2Email = "acc2b2-{$tag}-{$run}@japra-test.id";
    $acc2B2User = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branch2->id,
        'full_name' => 'Accountant Maker BDG',
        'email' => $acc2B2Email,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $acc2B2User->roles()->attach($accRole->id, ['tenant_id' => $tenantId]);

    $salesEmail = "sales-{$tag}-{$run}@japra-test.id";
    $salesUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Sales JKT',
        'email' => $salesEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $salesUser->roles()->attach($salesRole->id, ['tenant_id' => $tenantId]);

    $bmEmail = "bm-{$tag}-{$run}@japra-test.id";
    $bmUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'BM JKT',
        'email' => $bmEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $bmUser->roles()->attach($bmRole->id, ['tenant_id' => $tenantId]);

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => "CUST-{$tag}-{$run}",
        'name' => 'PT Maju Bersama',
        'pic_name' => 'Siti',
        'contact_email' => 'siti@maju.test',
        'phone_number' => '081234567890',
        'address' => 'Jl. Thamrin No. 10',
        'payment_terms_days' => 30,
        'credit_limit' => '15000000.0000',
    ]);

    $product = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'sku' => "SKU-{$tag}-{$run}",
        'name' => 'House Blend 1kg',
        'category' => 'GOODS',
        'base_uom' => 'PACK',
        'cost_price' => '100000.0000',
        'sell_price' => '220000.0000',
        'is_active' => true,
        'is_sample_data' => false,
    ]);

    app(SystemCoaCatalog::class)->ensureAllSystemAccounts($tenantId);

    $bankCoaId = DB::table('chart_of_accounts')
        ->where('tenant_id', $tenantId)
        ->where('code', SystemCoaCatalog::BANK)
        ->value('id');

    $bankJkt = CashBankAccount::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'coa_id' => $bankCoaId,
        'name' => 'Bank BCA JKT',
        'account_type' => 'BANK',
        'balance' => '2000000.0000',
        'is_active' => true,
    ]);

    $bankBdg = CashBankAccount::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branch2->id,
        'coa_id' => $bankCoaId,
        'name' => 'Bank BCA BDG',
        'account_type' => 'BANK',
        'balance' => '1500000.0000',
        'is_active' => true,
    ]);

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'branch2_id' => $branch2->id,
        'admin_email' => $adminEmail,
        'admin_mfa_secret' => $taMfaSecret,
        'accountant_email' => $accEmail,
        'accountant2_email' => $acc2Email,
        'accountant_b2_email' => $accB2Email,
        'accountant2_b2_email' => $acc2B2Email,
        'sales_email' => $salesEmail,
        'bm_email' => $bmEmail,
        'customer_id' => $customer->id,
        'product_id' => $product->id,
        'cash_bank_id' => $bankJkt->id,
        'cash_bank_b2_id' => $bankBdg->id,
    ];
}

function phase2Credit_createAndIssueInvoice(
    mixed $test,
    string $makerEmail,
    string $customerId,
    string $productId,
    float $qty,
    float $unitPrice,
    string $keyPrefix,
): array {
    phase2Credit_loginAs($test, $makerEmail);
    $invRes = $test->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => "{$keyPrefix}-create",
    ])->postJson('https://app.japra.com/api/sales/invoices', [
        'customer_id' => $customerId,
        'due_date' => '2027-01-15',
        'save_as_draft' => true,
        'lines' => [
            [
                'product_id' => $productId,
                'description' => 'Coffee Beans',
                'qty' => $qty,
                'unit_price' => $unitPrice,
                'tax_rate' => 0.11,
            ],
        ],
    ])->assertCreated();

    $invoiceId = (string) $invRes->json('data.id');

    $test->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => "{$keyPrefix}-issue",
    ])->postJson("https://app.japra.com/api/sales/invoices/{$invoiceId}/issue", [])
        ->assertOk();

    return [
        'id' => $invoiceId,
        'total_amount' => (float) $invRes->json('data.total_amount'),
    ];
}

it('applies customer 2115 credit FIFO across receipt overpayment and post-paid credit note onto a new invoice with balanced GL', function (): void {
    phase2Credit_ensurePostgresReady($this);
    $ctx = phase2Credit_bootstrapWorkspace($this, 'fifo');

    // Invoice 1: Rp 222.000
    $inv1 = phase2Credit_createAndIssueInvoice(
        $this,
        $ctx['accountant2_email'],
        $ctx['customer_id'],
        $ctx['product_id'],
        1,
        200000,
        'p2-fifo-inv1',
    );
    expect($inv1['total_amount'])->toEqual(222000.0);

    // Overpay Invoice 1 with Rp 322.000 => creates AR_RECEIPT with Rp 100.000 unallocated (2115)
    phase2Credit_loginAs($this, $ctx['accountant_email']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-fifo-verify1',
    ])->postJson("https://app.japra.com/api/sales/invoices/{$inv1['id']}/verify-ar", [
        'amount' => 322000,
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'payment_date' => '2026-12-07',
        'transfer_reference' => 'BCA-OVP-01',
        'allow_overpayment' => true,
    ])->assertOk();

    // Invoice 2: Rp 222.000 -> pay exact, then post CN of Rp 111.000 => creates CN with credit_liability_remaining = 111.000
    $inv2 = phase2Credit_createAndIssueInvoice(
        $this,
        $ctx['accountant2_email'],
        $ctx['customer_id'],
        $ctx['product_id'],
        1,
        200000,
        'p2-fifo-inv2',
    );
    phase2Credit_loginAs($this, $ctx['accountant_email']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-fifo-verify2',
    ])->postJson("https://app.japra.com/api/sales/invoices/{$inv2['id']}/verify-ar", [
        'amount' => 222000,
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'payment_date' => '2026-12-08',
        'transfer_reference' => 'BCA-FULL-02',
    ])->assertOk();

    phase2Credit_loginAs($this, $ctx['sales_email']);
    $cnRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-fifo-cn-create',
    ])->postJson('https://app.japra.com/api/sales/credit-notes', [
        'sales_invoice_id' => $inv2['id'],
        'reason' => 'BILLING_ERROR',
        'notes' => 'Post-paid credit surplus for Phase 2 test',
        'lines' => [
            [
                'description' => 'Overcharge adjustment',
                'qty' => 1,
                'unit_price' => 100000,
                'tax_rate' => 0.11,
                'return_condition' => 'PRICE_ADJUSTMENT',
            ],
        ],
    ])->assertCreated();
    $cnId = (string) $cnRes->json('data.id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-fifo-cn-submit',
    ])->postJson("https://app.japra.com/api/sales/credit-notes/{$cnId}/submit", [])->assertOk();

    phase2Credit_loginAs($this, $ctx['bm_email']);
    $cnApprovalId = (string) DB::connection('pgsql_super_admin')
        ->table('approval_items')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('subject_type', 'CREDIT_NOTE')
        ->where('subject_id', $cnId)
        ->value('id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-fifo-cn-approve',
    ])->postJson("https://app.japra.com/api/approvals/{$cnApprovalId}/approve", [
        'version' => 1,
        'decision_notes' => 'Approve CN for credit pool',
    ])->assertOk();

    phase2Credit_loginAs($this, $ctx['accountant_email']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-fifo-cn-post',
    ])->postJson("https://app.japra.com/api/sales/credit-notes/{$cnId}/post", [])->assertOk();

    // Check Customer credit ledger => Rp 211.000 total available (Rp 100k receipt + Rp 111k CN)
    $custRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/customers/{$ctx['customer_id']}")
        ->assertOk();
    expect((float) $custRes->json('data.customer_credit_balance'))->toEqual(211000.0);
    expect(count($custRes->json('data.credit_ledger.sources')))->toBe(2);

    // Invoice 3: SO (credit) -> Convert / create Invoice 3 for Rp 150.000 subtotal + 11% = Rp 166.500
    $inv3 = phase2Credit_createAndIssueInvoice(
        $this,
        $ctx['accountant2_email'],
        $ctx['customer_id'],
        $ctx['product_id'],
        1,
        150000,
        'p2-fifo-inv3',
    );
    expect($inv3['total_amount'])->toEqual(166500.0);

    // Guard check: attempting to apply more than available/open is blocked with 422
    phase2Credit_loginAs($this, $ctx['accountant_email']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-fifo-apply-over',
    ])->postJson("https://app.japra.com/api/sales/invoices/{$inv3['id']}/apply-credit", [
        'amount' => 200000,
    ])->assertUnprocessable();

    // Apply full Rp 166.500 (FIFO should drain all Rp 100k from AR_RECEIPT first, then Rp 66.5k from CREDIT_NOTE)
    $applyRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-fifo-apply-ok',
    ])->postJson("https://app.japra.com/api/sales/invoices/{$inv3['id']}/apply-credit", [
        'amount' => 166500,
        'application_date' => '2026-12-09',
        'notes' => 'Offset INV-3 using customer 2115 credit',
    ])->assertOk();

    expect((string) $applyRes->json('data.status'))->toBe('PAID');
    expect((float) $applyRes->json('data.paid_amount'))->toEqual(166500.0);
    expect((float) $applyRes->json('data.customer_available_credit'))->toEqual(44500.0);
    expect(count($applyRes->json('slices')))->toBe(2);
    expect($applyRes->json('slices.0.source_type'))->toBe('AR_RECEIPT');
    expect((float) $applyRes->json('slices.0.amount'))->toEqual(100000.0);
    expect($applyRes->json('slices.1.source_type'))->toBe('CREDIT_NOTE');
    expect((float) $applyRes->json('slices.1.amount'))->toEqual(66500.0);

    // Verify balanced GL for AR_CREDIT_APPLICATION: DR 2115 (166.5k) / CR 1120 (166.5k)
    $jeId = DB::connection('pgsql_super_admin')
        ->table('journal_entries')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('source_type', 'AR_CREDIT_APPLICATION')
        ->where('source_id', $inv3['id'])
        ->value('id');
    expect($jeId)->not->toBeNull();

    $lines = DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines as jl')
        ->join('chart_of_accounts as coa', 'coa.id', '=', 'jl.coa_id')
        ->where('jl.journal_entry_id', $jeId)
        ->get(['coa.code', 'jl.debit', 'jl.credit']);
    $lineByCode = [];
    foreach ($lines as $l) {
        $lineByCode[$l->code] = ['debit' => (float) $l->debit, 'credit' => (float) $l->credit];
    }
    expect($lineByCode[SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY]['debit'])->toEqual(166500.0);
    expect($lineByCode[SystemCoaCatalog::AR]['credit'])->toEqual(166500.0);

    // Verify receipt & CN remaining balances in DB
    $receipt = ArReceipt::query()->where('tenant_id', $ctx['tenant_id'])->where('transfer_reference', 'BCA-OVP-01')->firstOrFail();
    expect((float) $receipt->allocated_amount)->toEqual(322000.0);
    expect((float) $receipt->unallocated_amount)->toEqual(0.0);

    $cn = CreditNote::query()->where('tenant_id', $ctx['tenant_id'])->findOrFail($cnId);
    expect((float) $cn->credit_liability_remaining)->toEqual(44500.0);
});

it('reserves customer 2115 credit on refund request, enforces SoD, releases on reject, and disburses cash & GL on approve', function (): void {
    phase2Credit_ensurePostgresReady($this);
    $ctx = phase2Credit_bootstrapWorkspace($this, 'rfd');

    // Create Rp 222.000 invoice & overpay Rp 522.000 => Rp 300.000 customer 2115 credit
    $inv1 = phase2Credit_createAndIssueInvoice(
        $this,
        $ctx['accountant2_email'],
        $ctx['customer_id'],
        $ctx['product_id'],
        1,
        200000,
        'p2-rfd-inv1',
    );
    phase2Credit_loginAs($this, $ctx['accountant_email']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-rfd-verify1',
    ])->postJson("https://app.japra.com/api/sales/invoices/{$inv1['id']}/verify-ar", [
        'amount' => 522000,
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'payment_date' => '2026-12-08',
        'transfer_reference' => 'BCA-RFD-SRC',
        'allow_overpayment' => true,
    ])->assertOk();

    // Balance after Rp 522.000 inflow = 2,000,000 + 522,000 = 2,522,000
    $bankBeforeRefund = (float) CashBankAccount::query()->whereKey($ctx['cash_bank_id'])->value('balance');
    expect($bankBeforeRefund)->toEqual(2522000.0);

    // 1. Request Refund #1 for Rp 200.000
    $rfd1Res = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-rfd-req1',
    ])->postJson("https://app.japra.com/api/sales/customers/{$ctx['customer_id']}/refunds", [
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'amount' => 200000,
        'refund_date' => '2026-12-09',
        'transfer_reference' => 'RFD-BCA-001',
        'reason' => 'Customer requested refund of double transfer',
    ])->assertCreated();
    $rfd1Id = (string) $rfd1Res->json('data.id');
    $approval1Id = (string) $rfd1Res->json('approval_item_id');

    // Reservation reduces available credit from 300k -> 100k, blocking another 150k refund
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-rfd-req2-blocked',
    ])->postJson("https://app.japra.com/api/sales/customers/{$ctx['customer_id']}/refunds", [
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'amount' => 150000,
        'reason' => 'Double spend test',
    ])->assertUnprocessable()->assertJsonPath('error', 'INSUFFICIENT_CUSTOMER_CREDIT');

    // Also blocks Apply Credit above remaining Rp 100.000
    $inv2 = phase2Credit_createAndIssueInvoice(
        $this,
        $ctx['accountant2_email'],
        $ctx['customer_id'],
        $ctx['product_id'],
        1,
        200000,
        'p2-rfd-inv2',
    );
    phase2Credit_loginAs($this, $ctx['accountant_email']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-rfd-apply-blocked',
    ])->postJson("https://app.japra.com/api/sales/invoices/{$inv2['id']}/apply-credit", [
        'amount' => 150000,
    ])->assertUnprocessable()->assertJsonPath('error', 'INSUFFICIENT_CUSTOMER_CREDIT');

    // Self-approval / non-approver blocked
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-rfd-self-approve',
    ])->postJson("https://app.japra.com/api/approvals/{$approval1Id}/approve", [
        'version' => 1,
        'decision_notes' => 'Trying self approval',
    ])->assertForbidden();

    // Check BM Inbox renders rich CUSTOMER_REFUND details
    phase2Credit_loginAs($this, $ctx['bm_email']);
    $inboxItemRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/approvals/{$approval1Id}")
        ->assertOk();
    expect($inboxItemRes->json('item.subject_details.kind'))->toBe('CUSTOMER_REFUND');
    expect((float) $inboxItemRes->json('item.subject_details.amount'))->toEqual(200000.0);
    expect($inboxItemRes->json('item.bulk_eligible'))->toBeFalse();

    // Reject Refund #1 => releases reservation back to Rp 300.000 without moving cash
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-rfd-reject1',
    ])->postJson("https://app.japra.com/api/approvals/{$approval1Id}/reject", [
        'version' => 1,
        'decision_notes' => 'Wait for customer signed letter',
    ])->assertOk();

    $rfd1 = CustomerRefund::query()->where('tenant_id', $ctx['tenant_id'])->findOrFail($rfd1Id);
    expect($rfd1->status)->toBe('REJECTED');
    expect((float) CashBankAccount::query()->whereKey($ctx['cash_bank_id'])->value('balance'))->toEqual(2522000.0);

    // Request Refund #2 for Rp 250.000 -> succeeds now that reservation released, then approve!
    phase2Credit_loginAs($this, $ctx['accountant_email']);
    $rfd2Res = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-rfd-req2-ok',
    ])->postJson("https://app.japra.com/api/sales/customers/{$ctx['customer_id']}/refunds", [
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'amount' => 250000,
        'refund_date' => '2026-12-09',
        'transfer_reference' => 'RFD-BCA-002',
        'reason' => 'Signed refund memo received',
    ])->assertCreated();
    $rfd2Id = (string) $rfd2Res->json('data.id');
    $approval2Id = (string) $rfd2Res->json('approval_item_id');

    phase2Credit_loginAs($this, $ctx['bm_email']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-rfd-approve2',
    ])->postJson("https://app.japra.com/api/approvals/{$approval2Id}/approve", [
        'version' => 1,
        'decision_notes' => 'Verified customer letter',
    ])->assertOk();

    $rfd2 = CustomerRefund::query()->where('tenant_id', $ctx['tenant_id'])->findOrFail($rfd2Id);
    expect($rfd2->status)->toBe('POSTED');
    expect($rfd2->journal_entry_id)->not->toBeNull();

    // Cash/Bank decreased by 250k: 2,522,000 - 250,000 = 2,272,000
    expect((float) CashBankAccount::query()->whereKey($ctx['cash_bank_id'])->value('balance'))->toEqual(2272000.0);

    // AR Receipt updated: allocated=222k, refunded=250k, unallocated=50k
    $receipt = ArReceipt::query()->where('tenant_id', $ctx['tenant_id'])->where('transfer_reference', 'BCA-RFD-SRC')->firstOrFail();
    expect((float) $receipt->allocated_amount)->toEqual(222000.0);
    expect((float) $receipt->refunded_amount)->toEqual(250000.0);
    expect((float) $receipt->unallocated_amount)->toEqual(50000.0);

    // Balanced GL: DR 2115 (250k) / CR Bank (250k)
    $glLines = DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines as jl')
        ->join('chart_of_accounts as coa', 'coa.id', '=', 'jl.coa_id')
        ->where('jl.journal_entry_id', $rfd2->journal_entry_id)
        ->get(['coa.code', 'jl.debit', 'jl.credit']);
    $glMap = [];
    foreach ($glLines as $l) {
        $glMap[$l->code] = ['debit' => (float) $l->debit, 'credit' => (float) $l->credit];
    }
    expect($glMap[SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY]['debit'])->toEqual(250000.0);
    expect($glMap[SystemCoaCatalog::BANK]['credit'])->toEqual(250000.0);
});

it('enforces branch isolation for customer 2115 credit and blocks refunds exceeding cash/bank balance', function (): void {
    phase2Credit_ensurePostgresReady($this);
    $ctx = phase2Credit_bootstrapWorkspace($this, 'iso');

    // Create Rp 222.000 invoice in Branch 1 and overpay by Rp 300.000 (total 522.000) -> 300k credit in Branch 1
    $invB1 = phase2Credit_createAndIssueInvoice(
        $this,
        $ctx['accountant2_email'],
        $ctx['customer_id'],
        $ctx['product_id'],
        1,
        200000,
        'p2-iso-inv1',
    );
    phase2Credit_loginAs($this, $ctx['accountant_email']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-iso-verify1',
    ])->postJson("https://app.japra.com/api/sales/invoices/{$invB1['id']}/verify-ar", [
        'amount' => 522000,
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'payment_date' => '2026-12-08',
        'transfer_reference' => 'BCA-JKT-OVP',
        'allow_overpayment' => true,
    ])->assertOk();

    // Branch 1 refund exceeding Cash/Bank balance (Bank JKT currently 2,522,000, drop it to 100k to test insufficient cash guard)
    DB::connection('pgsql_super_admin')
        ->table('cash_bank_accounts')
        ->where('id', $ctx['cash_bank_id'])
        ->update(['balance' => '100000.0000']);

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-iso-rfd-lowcash',
    ])->postJson("https://app.japra.com/api/sales/customers/{$ctx['customer_id']}/refunds", [
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'amount' => 250000,
        'reason' => 'Test insufficient cash balance',
    ])->assertUnprocessable()->assertJsonPath('error', 'INSUFFICIENT_CASH_BANK_BALANCE');

    // Create Invoice in Branch 2 as Accountant Maker BDG -> Accountant BDG should NOT be able to apply or refund Branch 1's 2115 credit
    $invB2 = phase2Credit_createAndIssueInvoice(
        $this,
        $ctx['accountant2_b2_email'],
        $ctx['customer_id'],
        $ctx['product_id'],
        1,
        150000,
        'p2-iso-inv2',
    );

    phase2Credit_loginAs($this, $ctx['accountant_b2_email']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-iso-b2-apply',
    ])->postJson("https://app.japra.com/api/sales/invoices/{$invB2['id']}/apply-credit", [
        'amount' => 100000,
    ])->assertUnprocessable()->assertJsonPath('error', 'INSUFFICIENT_CUSTOMER_CREDIT');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-iso-b2-rfd',
    ])->postJson("https://app.japra.com/api/sales/customers/{$ctx['customer_id']}/refunds", [
        'cash_bank_account_id' => $ctx['cash_bank_b2_id'],
        'amount' => 100000,
        'reason' => 'Cross branch refund attempt',
    ])->assertUnprocessable()->assertJsonPath('error', 'INSUFFICIENT_CUSTOMER_CREDIT');
});

it('supports optional payment proof upload and download for customer refund requests', function (): void {
    phase2Credit_ensurePostgresReady($this);
    Storage::fake('local');
    $ctx = phase2Credit_bootstrapWorkspace($this, 'rfdproof');

    $inv = phase2Credit_createAndIssueInvoice(
        $this,
        $ctx['accountant2_email'],
        $ctx['customer_id'],
        $ctx['product_id'],
        1,
        200000,
        'p2-rfdproof-inv',
    );

    phase2Credit_loginAs($this, $ctx['accountant_email']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-rfdproof-verify',
    ])->postJson("https://app.japra.com/api/sales/invoices/{$inv['id']}/verify-ar", [
        'amount' => 522000,
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'payment_date' => '2026-12-08',
        'transfer_reference' => 'BCA-OVP-PROOF',
        'allow_overpayment' => true,
    ])->assertOk();

    // Refund #1 with PDF payment_proof
    $refundPdf = UploadedFile::fake()->create('customer-refund-proof.pdf', 28, 'application/pdf');
    $rfdWithProof = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Accept' => 'application/json',
        'Idempotency-Key' => 'p2-rfdproof-req1',
    ])->post("https://app.japra.com/api/sales/customers/{$ctx['customer_id']}/refunds", [
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'amount' => 150000,
        'refund_date' => '2026-12-10',
        'transfer_reference' => 'RFD-PROOF-001',
        'reason' => 'Overpayment refund with attached bank slip',
        'payment_proof' => $refundPdf,
    ])->assertCreated();

    $rfdWithProofId = (string) $rfdWithProof->json('data.id');
    expect($rfdWithProof->json('data.has_payment_proof'))->toBeTrue();

    // Refund #2 without payment_proof
    $rfdWithoutProof = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p2-rfdproof-req2',
    ])->postJson("https://app.japra.com/api/sales/customers/{$ctx['customer_id']}/refunds", [
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'amount' => 50000,
        'refund_date' => '2026-12-10',
        'transfer_reference' => 'RFD-NOPROOF-002',
        'reason' => 'Overpayment refund without file',
    ])->assertCreated();

    $rfdWithoutProofId = (string) $rfdWithoutProof->json('data.id');
    expect($rfdWithoutProof->json('data.has_payment_proof'))->toBeFalse();

    // Credit ledger reflects has_payment_proof accurately
    $ledgerRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/customers/{$ctx['customer_id']}/credit-ledger")
        ->assertOk();
    $refundRows = collect($ledgerRes->json('data.refunds'))->keyBy('id');
    expect($refundRows->get($rfdWithProofId)['has_payment_proof'])->toBeTrue();
    expect($refundRows->get($rfdWithoutProofId)['has_payment_proof'])->toBeFalse();

    // Download succeeds for refund with proof and returns 404 when none attached
    $dlRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/sales/customers/{$ctx['customer_id']}/refunds/{$rfdWithProofId}/payment-proof")
        ->assertOk();
    expect((string) $dlRes->headers->get('Content-Disposition'))->toContain('attachment');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/customers/{$ctx['customer_id']}/refunds/{$rfdWithoutProofId}/payment-proof")
        ->assertNotFound()
        ->assertJsonPath('error', 'PAYMENT_PROOF_NOT_FOUND');
});
