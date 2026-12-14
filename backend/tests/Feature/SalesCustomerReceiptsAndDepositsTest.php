<?php

declare(strict_types=1);

use App\Models\ArReceipt;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Role;
use App\Models\SalesOrder;
use App\Models\SalesOrderLine;
use App\Models\User;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Auth\TotpService;
use App\Services\Sales\CustomerCreditPoolService;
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

function phase3_ensurePostgresReady(mixed $test): void
{
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $test->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
}

function phase3_loginAs(mixed $test, string $email, ?string $mfaSecret = null): void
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
 *     accountant_id: string,
 *     accountant2_email: string,
 *     accountant2_id: string,
 *     accountant_b2_email: string,
 *     customer_id: string,
 *     customer2_id: string,
 *     product_id: string,
 *     cash_bank_id: string,
 *     cash_bank_b2_id: string,
 * }
 */
function phase3_bootstrapWorkspace(mixed $test, string $tag = 'p3'): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-{$tag}-{$run}@japra-test.id";

    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT Receipt Phase3 {$tag} {$run}",
            'full_name' => 'Tenant Admin P3',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = strtolower("p3-{$tag}-".substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT Receipt Phase3 {$tag} {$run}",
            'display_name' => "PT Receipt Phase3 {$tag} {$run}",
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

    $accEmail = "acc-{$tag}-{$run}@japra-test.id";
    $accUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Accountant Verifier JKT',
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

    $customer1 = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => "CUST1-{$tag}-{$run}",
        'name' => 'PT Nusantara Prima',
        'pic_name' => 'Budi',
        'contact_email' => 'budi@nusantara.test',
        'phone_number' => '081234567890',
        'address' => 'Jl. Sudirman No. 1',
        'payment_terms_days' => 30,
        'credit_limit' => '25000000.0000',
    ]);

    $customer2 = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => "CUST2-{$tag}-{$run}",
        'name' => 'PT Lainnya',
        'pic_name' => 'Andi',
        'contact_email' => 'andi@lainnya.test',
        'phone_number' => '081987654321',
        'address' => 'Jl. Gatot Subroto No. 2',
        'payment_terms_days' => 30,
        'credit_limit' => '10000000.0000',
    ]);

    $product = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'sku' => "SKU-{$tag}-{$run}",
        'name' => 'Espresso Roast 1kg',
        'category' => 'GOODS',
        'base_uom' => 'PACK',
        'cost_price' => '100000.0000',
        'sell_price' => '200000.0000',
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
        'balance' => '1000000.0000',
        'is_active' => true,
    ]);

    $bankBdg = CashBankAccount::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branch2->id,
        'coa_id' => $bankCoaId,
        'name' => 'Bank BCA BDG',
        'account_type' => 'BANK',
        'balance' => '500000.0000',
        'is_active' => true,
    ]);

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'branch2_id' => $branch2->id,
        'admin_email' => $adminEmail,
        'admin_mfa_secret' => $taMfaSecret,
        'accountant_email' => $accEmail,
        'accountant_id' => $accUser->id,
        'accountant2_email' => $acc2Email,
        'accountant2_id' => $acc2User->id,
        'accountant_b2_email' => $accB2Email,
        'customer_id' => $customer1->id,
        'customer2_id' => $customer2->id,
        'product_id' => $product->id,
        'cash_bank_id' => $bankJkt->id,
        'cash_bank_b2_id' => $bankBdg->id,
    ];
}

function phase3_createAndIssueInvoice(
    mixed $test,
    string $makerEmail,
    string $customerId,
    string $productId,
    float $amount,
    string $keyPrefix,
    ?string $branchId = null,
): array {
    phase3_loginAs($test, $makerEmail);
    $payload = [
        'customer_id' => $customerId,
        'due_date' => '2027-01-20',
        'save_as_draft' => true,
        'lines' => [
            [
                'product_id' => $productId,
                'description' => 'Coffee Beans Pack',
                'qty' => 1,
                'unit_price' => $amount,
                'tax_rate' => 0,
            ],
        ],
    ];
    if ($branchId !== null) {
        $payload['branch_id'] = $branchId;
    }

    $invRes = $test->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => "{$keyPrefix}-create",
    ])->postJson('https://app.japra.com/api/sales/invoices', $payload)
        ->assertCreated();

    $invoiceId = (string) $invRes->json('data.id');

    $test->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => "{$keyPrefix}-issue",
    ])->postJson("https://app.japra.com/api/sales/invoices/{$invoiceId}/issue", [])
        ->assertOk();

    return [
        'id' => $invoiceId,
        'invoice_number' => (string) $invRes->json('data.invoice_number'),
        'total_amount' => (float) $invRes->json('data.total_amount'),
    ];
}

it('records a multi-invoice lump-sum receipt with explicit overpayment confirmation, balanced GL, and detail views', function (): void {
    phase3_ensurePostgresReady($this);
    $ctx = phase3_bootstrapWorkspace($this, 'multi');

    $inv1 = phase3_createAndIssueInvoice($this, $ctx['accountant2_email'], $ctx['customer_id'], $ctx['product_id'], 600000, 'p3-multi-1');
    $inv2 = phase3_createAndIssueInvoice($this, $ctx['accountant2_email'], $ctx['customer_id'], $ctx['product_id'], 700000, 'p3-multi-2');

    phase3_loginAs($this, $ctx['accountant_email']);

    // Without allow_overpayment when 1,500k > 1,300k => 422 OVERPAYMENT_CONFIRMATION_REQUIRED
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p3-multi-blocked',
    ])->postJson('https://app.japra.com/api/sales/receipts', [
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $ctx['customer_id'],
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'payment_date' => '2026-12-09',
        'transfer_reference' => 'BCA-BATCH-001',
        'received_amount' => 1500000,
        'allow_overpayment' => false,
        'allocations' => [
            ['sales_invoice_id' => $inv1['id'], 'amount' => 600000],
            ['sales_invoice_id' => $inv2['id'], 'amount' => 700000],
        ],
    ])->assertStatus(422)
        ->assertJsonPath('error', 'OVERPAYMENT_CONFIRMATION_REQUIRED');

    // Confirm overpayment => 201 Created
    $res = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p3-multi-ok',
    ])->postJson('https://app.japra.com/api/sales/receipts', [
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $ctx['customer_id'],
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'payment_date' => '2026-12-09',
        'transfer_reference' => 'BCA-BATCH-001',
        'received_amount' => 1500000,
        'allow_overpayment' => true,
        'notes' => 'Batch Dec transfer + advance',
        'allocations' => [
            ['sales_invoice_id' => $inv1['id'], 'amount' => 600000],
            ['sales_invoice_id' => $inv2['id'], 'amount' => 700000],
        ],
    ])->assertCreated();

    $receiptId = (string) $res->json('data.id');
    expect($res->json('data.receipt_type'))->toBe('MULTI_INVOICE');
    expect((float) $res->json('data.received_amount'))->toEqual(1500000.0);
    expect((float) $res->json('data.allocated_amount'))->toEqual(1300000.0);
    expect((float) $res->json('data.unallocated_amount'))->toEqual(200000.0);
    expect($res->json('data.allocations'))->toHaveCount(2);

    // Cash/Bank incremented by full 1.500.000
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $bankBalance = (float) DB::table('cash_bank_accounts')->where('id', $ctx['cash_bank_id'])->value('balance');
    expect($bankBalance)->toEqual(2500000.0);

    // One balanced GL journal (source_type = CUSTOMER_RECEIPT, source_id = receiptId)
    $journalId = (string) $res->json('data.journal_entry_id');
    $journal = DB::table('journal_entries')->where('id', $journalId)->first();
    expect($journal)->not->toBeNull();
    expect($journal->source_type)->toBe('CUSTOMER_RECEIPT');
    expect($journal->source_id)->toBe($receiptId);

    $lines = DB::table('journal_entry_lines')
        ->join('chart_of_accounts', 'chart_of_accounts.id', '=', 'journal_entry_lines.coa_id')
        ->where('journal_entry_id', $journalId)
        ->get(['chart_of_accounts.code', 'journal_entry_lines.debit', 'journal_entry_lines.credit']);

    expect((float) $lines->where('code', SystemCoaCatalog::BANK)->sum('debit'))->toEqual(1500000.0);
    expect((float) $lines->where('code', SystemCoaCatalog::AR)->sum('credit'))->toEqual(1300000.0);
    expect((float) $lines->where('code', SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY)->sum('credit'))->toEqual(200000.0);

    // Receipts list & detail return both allocations
    $listRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/receipts?page=1&per_page=10&unallocated_only=1')
        ->assertOk();
    expect($listRes->json('data'))->toHaveCount(1);
    expect($listRes->json('unallocated_count'))->toBe(1);

    $detailRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/receipts/{$receiptId}")
        ->assertOk();
    expect($detailRes->json('data.allocations'))->toHaveCount(2);

    // Both invoices are PAID and reference this shared receipt with their individual allocation amounts
    $inv1Show = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$inv1['id']}")
        ->assertOk();
    expect($inv1Show->json('data.status'))->toBe('PAID');
    expect((float) $inv1Show->json('data.ar_receipts.0.allocated_amount'))->toEqual(600000.0);
    expect((float) $inv1Show->json('data.ar_receipts.0.received_amount'))->toEqual(1500000.0);

    $inv2Show = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$inv2['id']}")
        ->assertOk();
    expect($inv2Show->json('data.status'))->toBe('PAID');
    expect((float) $inv2Show->json('data.ar_receipts.0.allocated_amount'))->toEqual(700000.0);
});

it('records a Sales Order Customer Deposit (DP) and later consumes it via Phase 2 Apply Credit', function (): void {
    phase3_ensurePostgresReady($this);
    $ctx = phase3_bootstrapWorkspace($this, 'deposit');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);

    $so = SalesOrder::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $ctx['customer_id'],
        'so_number' => 'SO-202612-9001',
        'status' => 'CONFIRMED',
        'payment_terms_type' => 'CREDIT',
        'discount_amount' => '0.0000',
        'has_special_discount' => false,
        'total_amount' => '800000.0000',
        'created_by' => $ctx['accountant2_id'],
        'confirmed_at' => now(),
        'is_sample_data' => false,
    ]);
    SalesOrderLine::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'sales_order_id' => $so->id,
        'product_id' => $ctx['product_id'],
        'uom_name' => 'PACK',
        'conversion_to_base' => '1.0000',
        'ordered_qty' => '4.0000',
        'delivered_qty' => '0.0000',
        'unit_price' => '200000.0000',
        'discount_amount' => '0.0000',
        'tax_rate' => '0.0000',
        'line_total' => '800000.0000',
    ]);

    phase3_loginAs($this, $ctx['accountant_email']);

    // Check customer-context endpoint lists confirmed SO
    $ctxRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/receipts/customer-context?customer_id={$ctx['customer_id']}&branch_id={$ctx['branch_id']}")
        ->assertOk();
    expect(collect($ctxRes->json('data.active_sales_orders'))->pluck('so_number')->all())
        ->toContain('SO-202612-9001');

    // Record Customer Deposit Rp 500.000 linked to SO
    $dpRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p3-dp-create',
    ])->postJson('https://app.japra.com/api/sales/receipts', [
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $ctx['customer_id'],
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'payment_date' => '2026-12-09',
        'transfer_reference' => 'BCA-DP-9001',
        'received_amount' => 500000,
        'receipt_type' => 'CUSTOMER_DEPOSIT',
        'sales_order_id' => $so->id,
        'notes' => 'DP 500k before delivery',
        'allocations' => [],
    ])->assertCreated();

    $dpId = (string) $dpRes->json('data.id');
    expect($dpRes->json('data.receipt_type'))->toBe('CUSTOMER_DEPOSIT');
    expect($dpRes->json('data.sales_order_id'))->toBe($so->id);
    expect($dpRes->json('data.so_number'))->toBe('SO-202612-9001');
    expect((float) $dpRes->json('data.unallocated_amount'))->toEqual(500000.0);

    // Verify GL DR Bank 500k / CR 2115 500k
    $dpJournalId = (string) $dpRes->json('data.journal_entry_id');
    $dpLines = DB::table('journal_entry_lines')
        ->join('chart_of_accounts', 'chart_of_accounts.id', '=', 'journal_entry_lines.coa_id')
        ->where('journal_entry_id', $dpJournalId)
        ->get(['chart_of_accounts.code', 'journal_entry_lines.debit', 'journal_entry_lines.credit']);
    expect((float) $dpLines->where('code', SystemCoaCatalog::BANK)->sum('debit'))->toEqual(500000.0);
    expect((float) $dpLines->where('code', SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY)->sum('credit'))->toEqual(500000.0);

    // Verify CustomerCreditPoolService surfaces receipt_type & so_number
    $summary = app(CustomerCreditPoolService::class)->creditSummaryForCustomer($ctx['tenant_id'], $ctx['customer_id'], $ctx['branch_id']);
    expect((float) $summary['available_credit_balance'])->toEqual(500000.0);
    expect($summary['sources'][0]['receipt_type'])->toBe('CUSTOMER_DEPOSIT');
    expect($summary['sources'][0]['so_number'])->toBe('SO-202612-9001');

    // Issue Rp 800.000 invoice & apply Rp 500.000 deposit credit via Phase 2 Apply Credit
    $inv = phase3_createAndIssueInvoice($this, $ctx['accountant2_email'], $ctx['customer_id'], $ctx['product_id'], 800000, 'p3-dp-inv');

    phase3_loginAs($this, $ctx['accountant_email']);
    $applyRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p3-dp-apply',
    ])->postJson("https://app.japra.com/api/sales/invoices/{$inv['id']}/apply-credit", [
        'amount' => 500000,
        'application_date' => '2026-12-09',
        'notes' => 'Consume SO deposit',
    ])->assertOk();

    expect($applyRes->json('data.status'))->toBe('PARTIALLY_PAID');
    expect((float) $applyRes->json('data.remaining_balance'))->toEqual(300000.0);

    // Deposit receipt now reflects allocated=500k, unallocated=0, and lists credit_applications
    $dpShow = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/receipts/{$dpId}")
        ->assertOk();
    expect((float) $dpShow->json('data.allocated_amount'))->toEqual(500000.0);
    expect((float) $dpShow->json('data.unallocated_amount'))->toEqual(0.0);
    expect($dpShow->json('data.credit_applications'))->toHaveCount(1);
    expect((float) $dpShow->json('data.credit_applications.0.applied_amount'))->toEqual(500000.0);
});

it('enforces strict SoD, cross-customer, cross-branch, and allocation amount guards on receipts', function (): void {
    phase3_ensurePostgresReady($this);
    $ctx = phase3_bootstrapWorkspace($this, 'guards');

    // Invoice created by Accountant 2, and another by Customer 2, and another in Branch 2
    $invSelf = phase3_createAndIssueInvoice($this, $ctx['accountant2_email'], $ctx['customer_id'], $ctx['product_id'], 300000, 'p3-grd-self');
    $invOtherCust = phase3_createAndIssueInvoice($this, $ctx['accountant2_email'], $ctx['customer2_id'], $ctx['product_id'], 400000, 'p3-grd-c2');
    $invB2 = phase3_createAndIssueInvoice($this, $ctx['accountant_b2_email'], $ctx['customer_id'], $ctx['product_id'], 350000, 'p3-grd-b2', $ctx['branch2_id']);

    // 1. Self-approval guard: Accountant 2 cannot verify own invoice inside standalone receipt (403 SOD_SELF_APPROVAL)
    phase3_loginAs($this, $ctx['accountant2_email']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p3-grd-sod',
    ])->postJson('https://app.japra.com/api/sales/receipts', [
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $ctx['customer_id'],
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'transfer_reference' => 'REF-SOD',
        'received_amount' => 300000,
        'allocations' => [
            ['sales_invoice_id' => $invSelf['id'], 'amount' => 300000],
        ],
    ])->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    // 2. Switch to independent Accountant Verifier for remaining guards
    phase3_loginAs($this, $ctx['accountant_email']);

    // Cross-customer invoice allocation rejected (422)
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p3-grd-cust',
    ])->postJson('https://app.japra.com/api/sales/receipts', [
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $ctx['customer_id'],
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'transfer_reference' => 'REF-CUST',
        'received_amount' => 400000,
        'allocations' => [
            ['sales_invoice_id' => $invOtherCust['id'], 'amount' => 400000],
        ],
    ])->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_INVOICE_ALLOCATION');

    // Cross-branch invoice allocation rejected (403 BRANCH_CONTEXT_MISMATCH)
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p3-grd-branch',
    ])->postJson('https://app.japra.com/api/sales/receipts', [
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $ctx['customer_id'],
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'transfer_reference' => 'REF-BR',
        'received_amount' => 350000,
        'allocations' => [
            ['sales_invoice_id' => $invB2['id'], 'amount' => 350000],
        ],
    ])->assertStatus(403);

    // Allocations sum > received_amount rejected (422 ALLOCATION_EXCEEDS_RECEIPT)
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p3-grd-sum',
    ])->postJson('https://app.japra.com/api/sales/receipts', [
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $ctx['customer_id'],
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'transfer_reference' => 'REF-SUM',
        'received_amount' => 200000,
        'allocations' => [
            ['sales_invoice_id' => $invSelf['id'], 'amount' => 300000],
        ],
    ])->assertStatus(422)
        ->assertJsonPath('error', 'ALLOCATION_EXCEEDS_RECEIPT');

    // Empty allocations without receipt_type=CUSTOMER_DEPOSIT or allow_overpayment=true rejected (422 DEPOSIT_CONFIRMATION_REQUIRED)
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p3-grd-empty',
    ])->postJson('https://app.japra.com/api/sales/receipts', [
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $ctx['customer_id'],
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'transfer_reference' => 'REF-EMPTY',
        'received_amount' => 250000,
        'receipt_type' => 'INVOICE_PAYMENT',
        'allocations' => [],
    ])->assertStatus(422)
        ->assertJsonPath('error', 'DEPOSIT_CONFIRMATION_REQUIRED');
});

it('downloads Customer Receipt Kwitansi PDF and exports all Sales CSV endpoints', function (): void {
    phase3_ensurePostgresReady($this);
    $ctx = phase3_bootstrapWorkspace($this, 'p3csv');

    phase3_loginAs($this, $ctx['accountant_email']);

    $receiptRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p3-csv-pdf-rcv',
    ])->postJson('https://app.japra.com/api/sales/receipts', [
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $ctx['customer_id'],
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'receipt_type' => 'CUSTOMER_DEPOSIT',
        'transfer_reference' => 'TRF-KWITANSI-01',
        'received_amount' => 500000,
        'notes' => 'Deposit Kwitansi test',
        'allocations' => [],
    ])->assertCreated();

    $receiptId = (string) $receiptRes->json('data.id');

    $pdfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/sales/receipts/{$receiptId}/pdf")
        ->assertOk();
    expect($pdfRes->headers->get('Content-Type'))->toContain('application/pdf')
        ->and($pdfRes->getContent())->toStartWith('%PDF-1.4');

    $endpoints = [
        '/api/sales/customers/export' => 'code,name,pic_name',
        '/api/sales/quotations/export' => 'quotation_number,branch_name',
        '/api/sales/orders/export' => 'so_number,branch_name',
        '/api/sales/invoices/export' => 'invoice_number,branch_name',
        '/api/sales/receipts/export' => 'receipt_number,receipt_type',
        '/api/sales/credit-notes/export' => 'cn_number,branch_name',
    ];

    foreach ($endpoints as $path => $expectedHeader) {
        $csvRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->get("https://app.japra.com{$path}")
            ->assertOk();
        expect($csvRes->headers->get('Content-Type'))->toContain('text/csv')
            ->and((string) $csvRes->getContent())->toStartWith("\xEF\xBB\xBF")
            ->and((string) $csvRes->getContent())->toContain($expectedHeader);
    }

    $receiptsCsv = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/sales/receipts/export')
        ->assertOk()
        ->getContent();
    expect($receiptsCsv)->toContain('TRF-KWITANSI-01');
});

it('supports optional payment proof upload and download across receipts, verify AR, and escalated AR', function (): void {
    phase3_ensurePostgresReady($this);
    Storage::fake('local');
    $ctx = phase3_bootstrapWorkspace($this, 'p3proof');

    $invVerify = phase3_createAndIssueInvoice(
        $this,
        $ctx['accountant2_email'],
        $ctx['customer_id'],
        $ctx['product_id'],
        300000,
        'p3-proof-inv1',
    );
    $invEscalate = phase3_createAndIssueInvoice(
        $this,
        $ctx['accountant_email'],
        $ctx['customer_id'],
        $ctx['product_id'],
        250000,
        'p3-proof-inv2',
    );

    phase3_loginAs($this, $ctx['accountant_email']);

    // 1. Standalone receipt with PDF payment_proof
    $proofPdf = UploadedFile::fake()->create('bca-receipt-proof.pdf', 32, 'application/pdf');
    $receiptWithProof = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Accept' => 'application/json',
        'Idempotency-Key' => 'p3-proof-rcv-yes',
    ])->post('https://app.japra.com/api/sales/receipts', [
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $ctx['customer_id'],
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'receipt_type' => 'CUSTOMER_DEPOSIT',
        'transfer_reference' => 'TRF-PROOF-PDF-01',
        'received_amount' => 400000,
        'payment_proof' => $proofPdf,
    ])->assertCreated();

    $receiptWithProofId = (string) $receiptWithProof->json('data.id');
    expect($receiptWithProof->json('data.has_payment_proof'))->toBeTrue();

    $downloadRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/sales/receipts/{$receiptWithProofId}/payment-proof")
        ->assertOk();
    expect((string) $downloadRes->headers->get('Content-Disposition'))->toContain('attachment');

    // 2. Standalone receipt without payment_proof returns has_payment_proof=false and 404 on download
    $receiptWithoutProof = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p3-proof-rcv-no',
    ])->postJson('https://app.japra.com/api/sales/receipts', [
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $ctx['customer_id'],
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'receipt_type' => 'CUSTOMER_DEPOSIT',
        'transfer_reference' => 'TRF-PROOF-NONE-02',
        'received_amount' => 150000,
    ])->assertCreated();

    $receiptWithoutProofId = (string) $receiptWithoutProof->json('data.id');
    expect($receiptWithoutProof->json('data.has_payment_proof'))->toBeFalse();

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/receipts/{$receiptWithoutProofId}/payment-proof")
        ->assertNotFound()
        ->assertJsonPath('error', 'PAYMENT_PROOF_NOT_FOUND');

    // 3. Reject invalid MIME type with 422
    $badFile = UploadedFile::fake()->create('malware.exe', 16, 'application/x-msdownload');
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Accept' => 'application/json',
        'Idempotency-Key' => 'p3-proof-rcv-bad',
    ])->post('https://app.japra.com/api/sales/receipts', [
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $ctx['customer_id'],
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'receipt_type' => 'CUSTOMER_DEPOSIT',
        'transfer_reference' => 'TRF-PROOF-BAD-03',
        'received_amount' => 100000,
        'payment_proof' => $badFile,
    ])->assertUnprocessable()->assertJsonValidationErrors(['payment_proof']);

    // 4. Direct Verify AR with payment_proof PDF
    $verifyPdf = UploadedFile::fake()->create('verify-ar-proof.pdf', 24, 'application/pdf');
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Accept' => 'application/json',
        'Idempotency-Key' => 'p3-proof-verify-ar',
    ])->post("https://app.japra.com/api/sales/invoices/{$invVerify['id']}/verify-ar", [
        'amount' => 300000,
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'transfer_reference' => 'TRF-VERIFY-PROOF-04',
        'payment_proof' => $verifyPdf,
    ])->assertOk();

    $verifyDetail = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$invVerify['id']}")
        ->assertOk();
    $verifyReceiptId = (string) $verifyDetail->json('data.ar_receipts.0.id');
    expect($verifyDetail->json('data.ar_receipts.0.has_payment_proof'))->toBeTrue();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/sales/receipts/{$verifyReceiptId}/payment-proof")
        ->assertOk();

    // 5. Escalated AR Verification with PNG payment_proof -> approved by Tenant Admin -> ArReceipt inherits proof
    $escalatePng = UploadedFile::fake()->image('escalate-ar-proof.png', 120, 120);
    $escalateRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Accept' => 'application/json',
        'Idempotency-Key' => 'p3-proof-escalate-ar',
    ])->post("https://app.japra.com/api/sales/invoices/{$invEscalate['id']}/request-ar-verification", [
        'amount' => 250000,
        'cash_bank_account_id' => $ctx['cash_bank_id'],
        'transfer_reference' => 'TRF-ESC-PROOF-05',
        'payment_proof' => $escalatePng,
    ])->assertOk();

    $approvalId = (string) $escalateRes->json('approval_item_id');
    phase3_loginAs($this, $ctx['admin_email'], $ctx['admin_mfa_secret']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => 'p3-proof-approve-esc',
    ])->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", [
        'version' => 1,
        'decision_notes' => 'Verified escalated proof',
    ])->assertOk();

    $escDetail = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$invEscalate['id']}")
        ->assertOk();
    $escReceiptId = (string) $escDetail->json('data.ar_receipts.0.id');
    expect($escDetail->json('data.ar_receipts.0.has_payment_proof'))->toBeTrue();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/sales/receipts/{$escReceiptId}/payment-proof")
        ->assertOk();
    expect(ArReceipt::query()->where('tenant_id', $ctx['tenant_id'])->whereKey($escReceiptId)->value('payment_proof_attachment_key'))->not->toBeNull();
});
