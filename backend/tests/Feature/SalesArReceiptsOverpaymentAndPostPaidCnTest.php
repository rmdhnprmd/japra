<?php

declare(strict_types=1);

use App\Models\ArAllocation;
use App\Models\ArReceipt;
use App\Models\CashBankAccount;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Role;
use App\Models\User;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Auth\TotpService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    Cache::flush();
});

function phase1Ar_ensurePostgresReady(mixed $test): void
{
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $test->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
}

function phase1Ar_loginAs(mixed $test, string $email, ?string $mfaSecret = null): void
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
 *     admin_email: string,
 *     admin_mfa_secret: string,
 *     accountant_email: string,
 *     accountant2_email: string,
 *     sales_email: string,
 *     bm_email: string,
 *     customer_id: string,
 *     product_id: string,
 *     cash_bank_id: string,
 * }
 */
function phase1Ar_bootstrapWorkspace(mixed $test, string $tag = 'p1'): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-{$tag}-{$run}@japra-test.id";

    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT AR Phase1 {$tag} {$run}",
            'full_name' => 'Tenant Admin AR',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = strtolower("p1-{$tag}-".substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT AR Phase1 {$tag} {$run}",
            'display_name' => "PT AR Phase1 {$tag} {$run}",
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
        'name' => 'PT Sinar Utama',
        'pic_name' => 'Budi',
        'contact_email' => 'budi@sinar.test',
        'phone_number' => '081234567890',
        'address' => 'Jl. Sudirman No. 1',
        'payment_terms_days' => 30,
        'credit_limit' => '10000000.0000',
    ]);

    $product = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'sku' => "SKU-{$tag}-{$run}",
        'name' => 'Espresso House Blend 1kg',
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

    $bank = CashBankAccount::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'coa_id' => $bankCoaId,
        'name' => 'Bank BCA Operasional',
        'account_type' => 'BANK',
        'balance' => '0.0000',
        'is_active' => true,
    ]);

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'admin_email' => $adminEmail,
        'admin_mfa_secret' => $taMfaSecret,
        'accountant_email' => $accEmail,
        'accountant2_email' => $acc2Email,
        'sales_email' => $salesEmail,
        'bm_email' => $bmEmail,
        'customer_id' => $customer->id,
        'product_id' => $product->id,
        'cash_bank_id' => $bank->id,
    ];
}

test('AR receipts preserve multi-partial history and split confirmed direct overpayments to COA 2115', function (): void {
    phase1Ar_ensurePostgresReady($this);
    $ctx = phase1Ar_bootstrapWorkspace($this, 'dir');

    // Invoice created by Maker Accountant (so Accountant JKT can verify directly without SoD maker guard)
    phase1Ar_loginAs($this, $ctx['accountant2_email']);
    $inv1Res = $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id']])
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $ctx['customer_id'],
            'due_date' => '2026-12-30',
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'description' => 'Espresso House Blend 1kg',
                'qty' => 3,
                'unit_price' => 220000,
                'tax_rate' => 0.11,
            ]],
        ])
        ->assertCreated();
    $inv1Id = (string) $inv1Res->json('data.id'); // Total: 732.600

    $inv2Res = $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id']])
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $ctx['customer_id'],
            'due_date' => '2026-12-30',
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'description' => 'Espresso House Blend 1kg',
                'qty' => 3,
                'unit_price' => 220000,
                'tax_rate' => 0.11,
            ]],
        ])
        ->assertCreated();
    $inv2Id = (string) $inv2Res->json('data.id'); // Total: 732.600

    // 1. Multi-partial payment on inv1 preserves 2 distinct AR receipts and allocations
    phase1Ar_loginAs($this, $ctx['accountant_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id'], 'Idempotency-Key' => 'p1-partial-1'])
        ->postJson("https://app.japra.com/api/sales/invoices/{$inv1Id}/verify-ar", [
            'amount' => 300000,
            'cash_bank_account_id' => $ctx['cash_bank_id'],
            'transfer_reference' => 'TRF-PARTIAL-001',
        ])
        ->assertOk()
        ->assertJsonPath('data.status', 'PARTIALLY_PAID');

    $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id'], 'Idempotency-Key' => 'p1-partial-2'])
        ->postJson("https://app.japra.com/api/sales/invoices/{$inv1Id}/verify-ar", [
            'amount' => 432600,
            'cash_bank_account_id' => $ctx['cash_bank_id'],
            'transfer_reference' => 'TRF-PARTIAL-002',
        ])
        ->assertOk()
        ->assertJsonPath('data.status', 'PAID');

    $inv1Detail = $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id']])
        ->getJson("https://app.japra.com/api/sales/invoices/{$inv1Id}")
        ->assertOk();
    $receipts1 = $inv1Detail->json('data.ar_receipts');
    expect($receipts1)->toHaveCount(2)
        ->and(collect($receipts1)->pluck('transfer_reference')->all())->toContain('TRF-PARTIAL-001', 'TRF-PARTIAL-002')
        ->and((float) $inv1Detail->json('data.customer_credit_generated'))->toBe(0.0);

    // 2. Direct overpayment on inv2: simulate CN 222.000 already posted so open balance is 510.600
    DB::connection('pgsql_super_admin')->table('sales_invoices')
        ->where('id', $inv2Id)
        ->update(['credited_amount' => '222000.0000']);

    // Without allow_overpayment: must reject 422 INVALID_AR_AMOUNT
    $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id'], 'Idempotency-Key' => 'p1-over-blocked'])
        ->postJson("https://app.japra.com/api/sales/invoices/{$inv2Id}/verify-ar", [
            'amount' => 732600,
            'cash_bank_account_id' => $ctx['cash_bank_id'],
            'transfer_reference' => 'TRF-OVER-001',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_AR_AMOUNT');

    // With allow_overpayment: true -> Bank +732.600, 1120 CR 510.600, 2115 CR 222.000
    $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id'], 'Idempotency-Key' => 'p1-over-ok'])
        ->postJson("https://app.japra.com/api/sales/invoices/{$inv2Id}/verify-ar", [
            'amount' => 732600,
            'cash_bank_account_id' => $ctx['cash_bank_id'],
            'transfer_reference' => 'TRF-OVER-001',
            'allow_overpayment' => true,
        ])
        ->assertOk()
        ->assertJsonPath('data.status', 'PAID')
        ->assertJsonPath('data.paid_amount', 510600)
        ->assertJsonPath('data.remaining_balance', 0);

    $inv2Detail = $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id']])
        ->getJson("https://app.japra.com/api/sales/invoices/{$inv2Id}")
        ->assertOk();

    expect((float) $inv2Detail->json('data.customer_credit_generated'))->toBe(222000.0)
        ->and($inv2Detail->json('data.ar_receipts.0.received_amount'))->toBe(732600)
        ->and($inv2Detail->json('data.ar_receipts.0.allocated_amount'))->toBe(510600)
        ->and($inv2Detail->json('data.ar_receipts.0.unallocated_amount'))->toBe(222000);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $arCoaId = DB::table('chart_of_accounts')->where('tenant_id', $ctx['tenant_id'])->where('code', SystemCoaCatalog::AR)->value('id');
    $liabilityCoaId = DB::table('chart_of_accounts')->where('tenant_id', $ctx['tenant_id'])->where('code', SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY)->value('id');
    $bankCoaId = DB::table('chart_of_accounts')->where('tenant_id', $ctx['tenant_id'])->where('code', SystemCoaCatalog::BANK)->value('id');

    $jeId = DB::table('ar_receipts')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('transfer_reference', 'TRF-OVER-001')
        ->value('journal_entry_id');
    expect($jeId)->not->toBeNull();
    expect((float) DB::table('journal_entry_lines')->where('journal_entry_id', $jeId)->where('coa_id', $bankCoaId)->sum('debit'))->toBe(732600.0);
    expect((float) DB::table('journal_entry_lines')->where('journal_entry_id', $jeId)->where('coa_id', $arCoaId)->sum('credit'))->toBe(510600.0);
    expect((float) DB::table('journal_entry_lines')->where('journal_entry_id', $jeId)->where('coa_id', $liabilityCoaId)->sum('credit'))->toBe(222000.0);
});

test('escalated AR verification exposes live split preview after mid-flight CN and requires confirm_overpayment', function (): void {
    phase1Ar_ensurePostgresReady($this);
    $ctx = phase1Ar_bootstrapWorkspace($this, 'esc');

    phase1Ar_loginAs($this, $ctx['accountant_email']);
    $invRes = $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id']])
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $ctx['customer_id'],
            'due_date' => '2026-12-30',
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'description' => 'Espresso House Blend 1kg',
                'qty' => 3,
                'unit_price' => 220000,
                'tax_rate' => 0.11,
            ]],
        ])
        ->assertCreated();
    $invoiceId = (string) $invRes->json('data.id');

    // BM escalates AR verification for full 732.600
    phase1Ar_loginAs($this, $ctx['bm_email']);
    $escRes = $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id'], 'Idempotency-Key' => 'p1-esc-1'])
        ->postJson("https://app.japra.com/api/sales/invoices/{$invoiceId}/request-ar-verification", [
            'amount' => 732600,
            'cash_bank_account_id' => $ctx['cash_bank_id'],
            'transfer_reference' => 'TRF-MIDFLIGHT-CN',
        ])
        ->assertOk();
    $approvalId = (string) $escRes->json('approval_item_id');

    // Meanwhile Sales creates CN (222.000), BM approves, Accountant posts CN -> open AR drops to 510.600
    phase1Ar_loginAs($this, $ctx['sales_email']);
    $cnId = (string) $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id']])
        ->postJson('https://app.japra.com/api/sales/credit-notes', [
            'branch_id' => $ctx['branch_id'],
            'sales_invoice_id' => $invoiceId,
            'reason' => 'Mid-flight damaged pack',
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'qty' => 1,
                'unit_price' => 200000,
                'tax_rate' => 0.11,
                'return_condition' => 'PRICE_ADJUSTMENT',
            ]],
        ])
        ->assertCreated()
        ->json('data.id');
    $cnApprovalId = (string) $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id']])
        ->postJson("https://app.japra.com/api/sales/credit-notes/{$cnId}/submit")
        ->assertOk()
        ->json('approval_item_id');

    phase1Ar_loginAs($this, $ctx['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$cnApprovalId}/approve", ['version' => 1, 'decision_notes' => 'ok'])
        ->assertOk();

    phase1Ar_loginAs($this, $ctx['accountant_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id'], 'Idempotency-Key' => 'p1-esc-cn-post'])
        ->postJson("https://app.japra.com/api/sales/credit-notes/{$cnId}/post", [])
        ->assertOk();

    // Tenant Admin opens Approval Drawer -> gets live AR_VERIFICATION split preview!
    phase1Ar_loginAs($this, $ctx['admin_email'], $ctx['admin_mfa_secret']);
    $showRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/approvals/{$approvalId}")
        ->assertOk();

    $details = $showRes->json('item.subject_details');
    expect($details['kind'])->toBe('AR_VERIFICATION')
        ->and((float) $details['current_open_balance'])->toBe(510600.0)
        ->and((float) $details['requested_amount'])->toBe(732600.0)
        ->and((float) $details['will_allocate_to_ar'])->toBe(510600.0)
        ->and((float) $details['overpayment_amount'])->toBe(222000.0)
        ->and($details['requires_overpayment_confirmation'])->toBeTrue()
        ->and($details['cash_bank_account_name'])->toBe('Bank BCA Operasional')
        ->and($details['credit_notes'])->toHaveCount(1);

    $version = (int) $showRes->json('item.version');

    // Approve WITHOUT confirm_overpayment -> blocked safely (never silently posts 2115!)
    $noConfirmRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'p1-esc-approve-no-confirm'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", [
            'version' => $version,
            'decision_notes' => 'Try without confirm',
        ]);
    $noConfirmRes->assertStatus(422);
    expect((string) $noConfirmRes->json('message'))->toContain('Confirm overpayment');

    // Approve WITH confirm_overpayment: true -> succeeds cleanly!
    $approveOk = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'p1-esc-approve-confirm'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", [
            'version' => $version,
            'decision_notes' => 'Confirmed customer overpaid',
            'confirm_overpayment' => true,
        ]);
    expect($approveOk->status())->toBe(200, json_encode($approveOk->json()));

    $invDetail = $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_id']])
        ->getJson("https://app.japra.com/api/sales/invoices/{$invoiceId}")
        ->assertOk()
        ->assertJsonPath('data.status', 'PAID')
        ->assertJsonPath('data.paid_amount', 510600)
        ->assertJsonPath('data.credited_amount', 222000)
        ->assertJsonPath('data.remaining_balance', 0);

    expect((float) $invDetail->json('data.customer_credit_generated'))->toBe(222000.0)
        ->and($invDetail->json('data.ar_receipts.0.received_amount'))->toBe(732600);
});

test('post-paid Credit Note on PAID invoice routes reversal credit to COA 2115 without negative AR and isolates RLS', function (): void {
    phase1Ar_ensurePostgresReady($this);
    $ctxA = phase1Ar_bootstrapWorkspace($this, 'cnA');
    $ctxB = phase1Ar_bootstrapWorkspace($this, 'cnB');

    phase1Ar_loginAs($this, $ctxA['accountant2_email']);
    $invoiceId = (string) $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctxA['branch_id']])
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctxA['branch_id'],
            'customer_id' => $ctxA['customer_id'],
            'due_date' => '2026-12-30',
            'lines' => [[
                'product_id' => $ctxA['product_id'],
                'description' => 'Espresso House Blend 1kg',
                'qty' => 3,
                'unit_price' => 220000,
                'tax_rate' => 0.11,
            ]],
        ])
        ->assertCreated()
        ->json('data.id');

    // Invoice fully paid first -> status PAID, paid_amount 732.600
    phase1Ar_loginAs($this, $ctxA['accountant_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctxA['branch_id'], 'Idempotency-Key' => 'p1-paid-full'])
        ->postJson("https://app.japra.com/api/sales/invoices/{$invoiceId}/verify-ar", [
            'amount' => 732600,
            'cash_bank_account_id' => $ctxA['cash_bank_id'],
            'transfer_reference' => 'TRF-FULL-BEFORE-CN',
        ])
        ->assertOk()
        ->assertJsonPath('data.status', 'PAID');

    // Verify creditable_balance remains 732.600 on PAID invoice
    $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctxA['branch_id']])
        ->getJson("https://app.japra.com/api/sales/invoices/{$invoiceId}")
        ->assertOk()
        ->assertJsonPath('data.creditable_balance', 732600)
        ->assertJsonPath('data.remaining_balance', 0);

    // Create + submit CN 222.000 (200k + 22k PPN) AFTER invoice is PAID
    phase1Ar_loginAs($this, $ctxA['sales_email']);
    $cnId = (string) $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctxA['branch_id']])
        ->postJson('https://app.japra.com/api/sales/credit-notes', [
            'branch_id' => $ctxA['branch_id'],
            'sales_invoice_id' => $invoiceId,
            'reason' => 'Post-paid rebate/return',
            'lines' => [[
                'product_id' => $ctxA['product_id'],
                'qty' => 1,
                'unit_price' => 200000,
                'tax_rate' => 0.11,
                'return_condition' => 'PRICE_ADJUSTMENT',
            ]],
        ])
        ->assertCreated()
        ->json('data.id');

    $cnApprovalId = (string) $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctxA['branch_id']])
        ->postJson("https://app.japra.com/api/sales/credit-notes/{$cnId}/submit")
        ->assertOk()
        ->json('approval_item_id');

    phase1Ar_loginAs($this, $ctxA['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$cnApprovalId}/approve", ['version' => 1, 'decision_notes' => 'Approved post-paid CN'])
        ->assertOk();

    phase1Ar_loginAs($this, $ctxA['accountant_email']);
    $postCn = $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctxA['branch_id'], 'Idempotency-Key' => 'p1-paid-cn-post'])
        ->postJson("https://app.japra.com/api/sales/credit-notes/{$cnId}/post", [])
        ->assertOk();

    expect((float) $postCn->json('data.ar_credited_amount'))->toBe(0.0)
        ->and((float) $postCn->json('data.credit_liability_amount'))->toBe(222000.0);

    // GL check: DR 4102 200.000 + DR 2110 22.000 / CR 2115 222.000 (0 on 1120)
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctxA['tenant_id']]);
    $jeId = DB::table('credit_notes')->where('id', $cnId)->value('reversal_journal_entry_id');
    $salesRetCoa = DB::table('chart_of_accounts')->where('tenant_id', $ctxA['tenant_id'])->where('code', SystemCoaCatalog::SALES_RETURNS)->value('id');
    $vatOutCoa = DB::table('chart_of_accounts')->where('tenant_id', $ctxA['tenant_id'])->where('code', SystemCoaCatalog::VAT_OUTPUT)->value('id');
    $arCoa = DB::table('chart_of_accounts')->where('tenant_id', $ctxA['tenant_id'])->where('code', SystemCoaCatalog::AR)->value('id');
    $liabilityCoa = DB::table('chart_of_accounts')->where('tenant_id', $ctxA['tenant_id'])->where('code', SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY)->value('id');

    expect((float) DB::table('journal_entry_lines')->where('journal_entry_id', $jeId)->where('coa_id', $salesRetCoa)->sum('debit'))->toBe(200000.0)
        ->and((float) DB::table('journal_entry_lines')->where('journal_entry_id', $jeId)->where('coa_id', $vatOutCoa)->sum('debit'))->toBe(22000.0)
        ->and((float) DB::table('journal_entry_lines')->where('journal_entry_id', $jeId)->where('coa_id', $arCoa)->sum('credit'))->toBe(0.0)
        ->and((float) DB::table('journal_entry_lines')->where('journal_entry_id', $jeId)->where('coa_id', $liabilityCoa)->sum('credit'))->toBe(222000.0);

    // Invoice detail reports remaining_balance = 0 and customer_credit_generated = 222.000
    $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctxA['branch_id']])
        ->getJson("https://app.japra.com/api/sales/invoices/{$invoiceId}")
        ->assertOk()
        ->assertJsonPath('data.remaining_balance', 0)
        ->assertJsonPath('data.customer_credit_generated', 222000);

    // RLS isolation: Tenant B context cannot read Tenant A's ar_receipts or ar_allocations
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctxB['tenant_id']]);
    expect(ArReceipt::query()->count())->toBe(0)
        ->and(ArAllocation::query()->count())->toBe(0);
});
