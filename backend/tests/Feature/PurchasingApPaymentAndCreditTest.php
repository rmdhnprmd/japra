<?php

declare(strict_types=1);

use App\Models\JournalEntry;
use App\Services\Auth\TotpService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function loginApPayUser(mixed $test, string $email, ?string $mfaSecret = null): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    $res = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])->assertStatus(200);

    if ($res->json('status') === 'mfa_required' && $mfaSecret !== null) {
        $totp = app(TotpService::class);
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/mfa/verify', [
                'code' => $totp->generateCode($mfaSecret),
            ])->assertStatus(200);
    }
}

/**
 * Bootstraps an ACTIVE BUSINESS STRICT tenant with Branch A (BM, PUR, WHS, ACC), Branch B (BM),
 * COA, Bank Account (10M), Supplier, Product, approved PO, GRN, and 2 approved Supplier Bills.
 *
 * @return array<string, string>
 */
function bootstrapApPayWorkspace(mixed $test, string $prefix = 'appay'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'AP Pay TA',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT AP Pay Test',
        ])->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = strtolower($prefix.'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-1', [
        'entity_type' => 'PT',
        'sod_profile' => 'STRICT',
        'legal_name' => 'PT AP Pay Test',
        'display_name' => 'AP Pay Test',
        'slug' => $slug,
        'default_timezone' => 'Asia/Jakarta',
        'online_pin' => '739154',
    ])->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-2', [
        'name' => 'Retail Unit',
        'unit_type' => 'RETAIL',
    ])->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-3', [
        'name' => 'Cabang Jakarta',
        'code' => 'JKT-01',
        'timezone' => 'Asia/Jakarta',
        'load_sample_data' => false,
    ])->assertStatus(200);
    $branchAId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-4', [
        'active_modules' => ['POS'],
        'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'WAREHOUSE_STAFF', 'ACCOUNTANT'],
    ])->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/onboarding/launch')->assertStatus(200);

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

    $totp = app(TotpService::class);
    $taMfaSecret = $totp->generateSecret();
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $taUserId)
        ->update(['is_mfa_enabled' => true, 'mfa_secret' => $taMfaSecret]);

    $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/branches', [
        'business_unit_id' => (string) $step2->json('business_unit.id'),
        'name' => 'Cabang Bandung',
        'code' => 'BDG-02',
        'timezone' => 'Asia/Jakarta',
    ])->assertStatus(201);
    $branchBId = (string) $branchBRes->json('branch.id');

    $roleIdsByCode = collect($test->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/workspace/roles')->assertStatus(200)->json('roles'))
        ->pluck('id', 'code')
        ->all();

    $createMember = function (string $name, string $email, string $roleCode, string $branchId) use ($test, $roleIdsByCode): void {
        $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => $name,
            'credential_method' => 'EMAIL',
            'email' => $email,
            'branch_id' => $branchId,
            'role_ids' => [$roleIdsByCode[$roleCode]],
            'password' => 'StrongPass#2026',
        ])->assertStatus(201);
    };

    $bmEmail = "{$prefix}.bm@example.test";
    $bmBEmail = "{$prefix}.bmb@example.test";
    $purEmail = "{$prefix}.pur@example.test";
    $whsEmail = "{$prefix}.whs@example.test";
    $accEmail = "{$prefix}.acc@example.test";

    $createMember('BM JKT', $bmEmail, 'BRANCH_MANAGER', $branchAId);
    $createMember('BM BDG', $bmBEmail, 'BRANCH_MANAGER', $branchBId);
    $createMember('PUR JKT', $purEmail, 'PURCHASING', $branchAId);
    $createMember('WHS JKT', $whsEmail, 'WAREHOUSE_STAFF', $branchAId);
    $createMember('ACC JKT', $accEmail, 'ACCOUNTANT', $branchAId);

    $coaRes = $test->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/finance/coa')->assertStatus(200);
    $bankCoaId = (string) collect($coaRes->json('data'))->firstWhere('code', '1102')['id'];

    loginApPayUser($test, $accEmail);
    $bankRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
        'branch_id' => $branchAId,
        'account_id' => $bankCoaId,
        'name' => 'BCA Operasional JKT',
        'account_type' => 'BANK',
        'opening_balance' => 10000000,
    ])->assertStatus(201);
    $bankId = (string) $bankRes->json('data.id');
    $obApprovalId = (string) $bankRes->json('opening_balance_approval_item_id');

    loginApPayUser($test, $taEmail, $taMfaSecret);
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$obApprovalId}/approve", [
        'version' => 1,
        'decision_notes' => 'Approve opening balance',
    ])->assertStatus(200);

    loginApPayUser($test, $whsEmail);
    $prodRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/inventory/products', [
        'sku' => 'KOPI-AP-01',
        'name' => 'Kopi Arabika 1Kg',
        'base_uom' => 'Pack',
        'default_sell_price' => 100000,
        'tax_rate' => 0.11,
        'min_reorder_level' => 2,
    ])->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    loginApPayUser($test, $purEmail);
    $supRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/suppliers', [
        'code' => 'SUP-AP-01',
        'name' => 'PT Pemasok AP',
        'pic_name' => 'Budi Santoso',
        'address' => 'Jl. Sudirman No. 10, Jakarta',
        'payment_terms_days' => 30,
        'bank_code' => 'BCA',
        'bank_account_number' => '1234567890',
        'bank_account_holder' => 'PT Pemasok AP',
    ])->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $poRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/orders', [
        'supplier_id' => $supplierId,
        'lines' => [
            ['product_id' => $productId, 'uom_name' => 'Pack', 'ordered_qty' => 20, 'unit_price' => 50000, 'tax_rate' => 0.11],
        ],
    ])->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    $poLineId = (string) $poRes->json('data.lines.0.id');

    $poSubmit = $test->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit")->assertStatus(200);
    $poApprovalId = (string) $poSubmit->json('approval_item_id');

    loginApPayUser($test, $bmEmail);
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$poApprovalId}/approve", ['version' => 1])->assertStatus(200);

    loginApPayUser($test, $whsEmail);
    $grnRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/grn', [
        'purchase_order_id' => $poId,
        'vendor_delivery_no' => 'SJ-AP-01',
        'lines' => [
            ['purchase_order_line_id' => $poLineId, 'received_qty' => 20, 'damaged_qty' => 0],
        ],
    ])->assertStatus(201);
    $grnId = (string) $grnRes->json('data.id');

    $createAndApproveBill = function (int $qty, string $invNo) use ($test, $purEmail, $accEmail, $bmEmail, $supplierId, $poId, $poLineId, $productId): array {
        loginApPayUser($test, $purEmail);
        $billRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'purchase_order_id' => $poId,
            'vendor_invoice_no' => $invNo,
            'due_date' => now()->addDays(30)->toDateString(),
            'lines' => [
                ['purchase_order_line_id' => $poLineId, 'product_id' => $productId, 'description' => 'Kopi Arabika 1Kg', 'qty' => $qty, 'unit_price' => 50000, 'tax_rate' => 0.11],
            ],
        ])->assertStatus(201);
        $billId = (string) $billRes->json('data.id');
        $lineId = (string) $billRes->json('data.lines.0.id');
        $test->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/bills/{$billId}/submit")->assertStatus(200);

        loginApPayUser($test, $accEmail);
        $verifyRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/finance/ap/{$billId}/verify-3way")->assertStatus(200);
        $approvalId = (string) $verifyRes->json('approval_item_id');

        loginApPayUser($test, $bmEmail);
        $test->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", ['version' => 1])->assertStatus(200);

        return ['id' => $billId, 'line_id' => $lineId];
    };

    $bill1 = $createAndApproveBill(10, 'INV-AP-01');
    $bill2 = $createAndApproveBill(10, 'INV-AP-02');

    return [
        'tenant_id' => $tenantId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'bank_id' => $bankId,
        'supplier_id' => $supplierId,
        'product_id' => $productId,
        'po_id' => $poId,
        'grn_id' => $grnId,
        'bill_1_id' => $bill1['id'],
        'bill_1_line_id' => $bill1['line_id'],
        'bill_2_id' => $bill2['id'],
        'ta_email' => $taEmail,
        'ta_mfa_secret' => $taMfaSecret,
        'bm_email' => $bmEmail,
        'bm_b_email' => $bmBEmail,
        'pur_email' => $purEmail,
        'whs_email' => $whsEmail,
        'acc_email' => $accEmail,
    ];
}

it('records a Supplier Deposit (DP PO) to COA 1125, deducts bank balance, and exposes ledger, context, PDF, and CSV', function (): void {
    $ctx = bootstrapApPayWorkspace($this, 'dp');
    loginApPayUser($this, $ctx['acc_email']);

    // Without SUPPLIER_DEPOSIT / allow_overpayment confirmation, empty allocations must fail
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-dp-block'])
        ->postJson('https://app.japra.com/api/purchasing/payments', [
            'supplier_id' => $ctx['supplier_id'],
            'cash_bank_account_id' => $ctx['bank_id'],
            'purchase_order_id' => $ctx['po_id'],
            'transfer_reference' => 'DP-PO-001',
            'paid_amount' => 300000,
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'DEPOSIT_CONFIRMATION_REQUIRED');

    $depRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-dp-ok'])
        ->postJson('https://app.japra.com/api/purchasing/payments', [
            'supplier_id' => $ctx['supplier_id'],
            'cash_bank_account_id' => $ctx['bank_id'],
            'purchase_order_id' => $ctx['po_id'],
            'payment_type' => 'SUPPLIER_DEPOSIT',
            'transfer_reference' => 'DP-PO-001',
            'paid_amount' => 300000,
            'notes' => 'DP 30% PO Kopi',
        ])
        ->assertStatus(201);

    $paymentId = (string) $depRes->json('data.id');
    expect($depRes->json('data.payment_type'))->toBe('SUPPLIER_DEPOSIT')
        ->and((float) $depRes->json('data.paid_amount'))->toBe(300000.0)
        ->and((float) $depRes->json('data.allocated_amount'))->toBe(0.0)
        ->and((float) $depRes->json('data.unallocated_amount'))->toBe(300000.0);

    // Check GL journal balanced: Dr 1125 (300,000) / Cr 1102 (300,000)
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $journalId = (string) $depRes->json('data.journal_entry_id');
    $journal = JournalEntry::with('lines.account')->findOrFail($journalId);
    expect($journal->source_type)->toBe('AP_PAYMENT');
    $dr1125 = $journal->lines->first(fn ($l) => $l->account?->code === '1125');
    $cr1102 = $journal->lines->first(fn ($l) => $l->account?->code === '1102');
    expect((float) $dr1125->debit)->toBe(300000.0)
        ->and((float) $cr1102->credit)->toBe(300000.0);

    // Check bank balance deducted from 10,000,000 -> 9,700,000
    $bankAfter = (float) DB::connection('pgsql_super_admin')->table('cash_bank_accounts')->where('id', $ctx['bank_id'])->value('balance');
    expect($bankAfter)->toBe(9700000.0);

    // Supplier credit ledger + supplier detail + supplier-context reflect 300,000 credit
    $ledgerRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/suppliers/{$ctx['supplier_id']}/credit-ledger")
        ->assertStatus(200);
    expect((float) $ledgerRes->json('data.available_credit_balance'))->toBe(300000.0)
        ->and($ledgerRes->json('data.sources.0.source_type'))->toBe('AP_PAYMENT')
        ->and(count($ledgerRes->json('data.open_bills')))->toBe(2);

    $supDetail = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/suppliers/{$ctx['supplier_id']}")
        ->assertStatus(200);
    expect((float) $supDetail->json('data.summary.available_credit_balance'))->toBe(300000.0);

    $ctxRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/payments/supplier-context?supplier_id={$ctx['supplier_id']}")
        ->assertStatus(200);
    expect((float) $ctxRes->json('data.available_credit_balance'))->toBe(300000.0)
        ->and(count($ctxRes->json('data.open_bills')))->toBe(2)
        ->and(count($ctxRes->json('data.active_purchase_orders')))->toBe(1);

    // PDF & CSV exports succeed
    $pdfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/purchasing/payments/{$paymentId}/pdf")
        ->assertStatus(200);
    expect(str_starts_with((string) $pdfRes->getContent(), '%PDF-'))->toBeTrue();

    $csvRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/purchasing/payments/export')
        ->assertStatus(200);
    expect((string) $csvRes->getContent())->toContain('SUPPLIER_DEPOSIT');
});

it('applies unified FIFO Supplier Credit across PO Deposit and Posted Debit Note onto a Supplier Bill', function (): void {
    $ctx = bootstrapApPayWorkspace($this, 'fifo');

    // 1. Create a PO Deposit (200,000) dated 2026-12-10
    loginApPayUser($this, $ctx['acc_email']);
    $depRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-fifo-dp'])
        ->postJson('https://app.japra.com/api/purchasing/payments', [
            'supplier_id' => $ctx['supplier_id'],
            'cash_bank_account_id' => $ctx['bank_id'],
            'purchase_order_id' => $ctx['po_id'],
            'payment_type' => 'SUPPLIER_DEPOSIT',
            'payment_date' => '2026-12-10',
            'transfer_reference' => 'DP-FIFO-01',
            'paid_amount' => 200000,
        ])->assertStatus(201);
    $depositId = (string) $depRes->json('data.id');

    // 2. Pay bill_1 fully first via AP pay, then post a Price Adjustment Debit Note (111,000) so DN becomes SUPPLIER CREDIT (1125)
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-pay-bill1'])
        ->postJson("https://app.japra.com/api/finance/ap/{$ctx['bill_1_id']}/pay", [
            'cash_bank_account_id' => $ctx['bank_id'],
            'transfer_reference' => 'TRX-FULL-B1',
            'amount' => 555000,
        ])->assertStatus(200);

    loginApPayUser($this, $ctx['pur_email']);
    $dnRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-fifo-dn'])
        ->postJson('https://app.japra.com/api/purchasing/debit-notes', [
            'supplier_id' => $ctx['supplier_id'],
            'supplier_bill_id' => $ctx['bill_1_id'],
            'return_type' => 'PRICE_ADJUSTMENT',
            'reason' => 'Rebate post-payment',
            'lines' => [
                ['product_id' => $ctx['product_id'], 'description' => 'Price rebate', 'qty' => 2, 'unit_price' => 50000, 'tax_rate' => 0.11],
            ],
        ])->assertStatus(201);
    $dnId = (string) $dnRes->json('data.id');
    $subDn = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-fifo-dn-sub'])
        ->postJson("https://app.japra.com/api/purchasing/debit-notes/{$dnId}/submit")->assertStatus(200);
    $dnApprovalId = (string) $subDn->json('approval_item_id');

    loginApPayUser($this, $ctx['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$dnApprovalId}/approve", ['version' => 1])->assertStatus(200);

    loginApPayUser($this, $ctx['acc_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-fifo-dn-post'])
        ->postJson("https://app.japra.com/api/purchasing/debit-notes/{$dnId}/post")
        ->assertStatus(200);

    // Combined credit pool should be 200,000 + 111,000 = 311,000
    $ledgerBefore = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/suppliers/{$ctx['supplier_id']}/credit-ledger")
        ->assertStatus(200);
    expect((float) $ledgerBefore->json('data.available_credit_balance'))->toBe(311000.0);

    // Reject applying more than available credit (e.g. 400,000)
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-aca-excess'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$ctx['bill_2_id']}/apply-credit", [
            'amount' => 400000,
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INSUFFICIENT_SUPPLIER_CREDIT');

    // Apply 250,000 FIFO to bill_2 (total 555,000): consumes 200,000 from AP_PAYMENT + 50,000 from DEBIT_NOTE
    $applyRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-aca-ok'])
        ->postJson("https://app.japra.com/api/purchasing/bills/{$ctx['bill_2_id']}/apply-credit", [
            'amount' => 250000,
            'notes' => 'Offset DP and DN rebate',
        ])
        ->assertStatus(200);

    expect((float) $applyRes->json('applied_amount'))->toBe(250000.0)
        ->and($applyRes->json('data.status'))->toBe('PARTIALLY_PAID')
        ->and((float) $applyRes->json('data.paid_amount'))->toBe(250000.0)
        ->and((float) $applyRes->json('data.open_amount'))->toBe(305000.0)
        ->and($applyRes->json('slices.0.source_type'))->toBe('AP_PAYMENT')
        ->and((float) $applyRes->json('slices.0.amount'))->toBe(200000.0)
        ->and($applyRes->json('slices.1.source_type'))->toBe('DEBIT_NOTE')
        ->and((float) $applyRes->json('slices.1.amount'))->toBe(50000.0);

    // Remaining supplier credit should be 311,000 - 250,000 = 61,000; deposit credit applications logged on payment detail
    $ledgerAfter = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/suppliers/{$ctx['supplier_id']}/credit-ledger")
        ->assertStatus(200);
    expect((float) $ledgerAfter->json('data.available_credit_balance'))->toBe(61000.0);

    $depositDetail = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/payments/{$depositId}")
        ->assertStatus(200);
    expect((float) $depositDetail->json('data.unallocated_amount'))->toBe(0.0)
        ->and((float) $depositDetail->json('data.allocated_amount'))->toBe(200000.0)
        ->and(count($depositDetail->json('data.credit_applications')))->toBe(1);
});

it('executes Multi-Bill AP Disbursement with optional overpayment and enforces SoD & branch isolation', function (): void {
    $ctx = bootstrapApPayWorkspace($this, 'multi');

    // Branch B BM cannot access Branch A payments or bills (branch isolation)
    loginApPayUser($this, $ctx['bm_b_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-multi-branch-block'])
        ->postJson('https://app.japra.com/api/purchasing/payments', [
            'branch_id' => $ctx['branch_a_id'],
            'supplier_id' => $ctx['supplier_id'],
            'cash_bank_account_id' => $ctx['bank_id'],
            'transfer_reference' => 'TRX-CROSS',
            'paid_amount' => 555000,
            'allocations' => [
                ['supplier_bill_id' => $ctx['bill_1_id'], 'amount' => 555000],
            ],
        ])
        ->assertStatus(403);

    loginApPayUser($this, $ctx['acc_email']);

    // Insufficient bank balance guard (> 10,000,000)
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-multi-insuff-bank'])
        ->postJson('https://app.japra.com/api/purchasing/payments', [
            'supplier_id' => $ctx['supplier_id'],
            'cash_bank_account_id' => $ctx['bank_id'],
            'transfer_reference' => 'TRX-INSUFF',
            'paid_amount' => 20000000,
            'allow_overpayment' => true,
            'allocations' => [
                ['supplier_bill_id' => $ctx['bill_1_id'], 'amount' => 555000],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INSUFFICIENT_CASH_BANK_BALANCE');

    // Creator (PUR) cannot pay their own bill even if given permission / SoD check
    loginApPayUser($this, $ctx['pur_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-multi-pur-sod'])
        ->postJson('https://app.japra.com/api/purchasing/payments', [
            'supplier_id' => $ctx['supplier_id'],
            'cash_bank_account_id' => $ctx['bank_id'],
            'transfer_reference' => 'TRX-SELF-PAY',
            'paid_amount' => 555000,
            'allocations' => [
                ['supplier_bill_id' => $ctx['bill_1_id'], 'amount' => 555000],
            ],
        ])
        ->assertStatus(403);

    loginApPayUser($this, $ctx['acc_email']);

    // Overpayment without allow_overpayment = true must fail explicitly
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-multi-overpay-block'])
        ->postJson('https://app.japra.com/api/purchasing/payments', [
            'supplier_id' => $ctx['supplier_id'],
            'cash_bank_account_id' => $ctx['bank_id'],
            'transfer_reference' => 'TRX-MULTI-01',
            'paid_amount' => 1200000,
            'allocations' => [
                ['supplier_bill_id' => $ctx['bill_1_id'], 'amount' => 555000],
                ['supplier_bill_id' => $ctx['bill_2_id'], 'amount' => 555000],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'OVERPAYMENT_CONFIRMATION_REQUIRED');

    // Execute multi-bill batch payment (555k + 555k) + 90k overpayment = 1,200,000 total
    $res = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => 'idem-multi-ok'])
        ->postJson('https://app.japra.com/api/purchasing/payments', [
            'supplier_id' => $ctx['supplier_id'],
            'cash_bank_account_id' => $ctx['bank_id'],
            'transfer_reference' => 'TRX-MULTI-01',
            'paid_amount' => 1200000,
            'allow_overpayment' => true,
            'allocations' => [
                ['supplier_bill_id' => $ctx['bill_1_id'], 'amount' => 555000],
                ['supplier_bill_id' => $ctx['bill_2_id'], 'amount' => 555000],
            ],
        ])
        ->assertStatus(201);

    expect($res->json('data.payment_type'))->toBe('MULTI_BILL')
        ->and((float) $res->json('data.allocated_amount'))->toBe(1110000.0)
        ->and((float) $res->json('data.unallocated_amount'))->toBe(90000.0)
        ->and(count($res->json('data.allocations')))->toBe(2);

    // Both bills should now be PAID with open_amount = 0
    $bill1 = $this->withHeaders(['Host' => 'app.japra.com'])->getJson("https://app.japra.com/api/purchasing/bills/{$ctx['bill_1_id']}")->assertStatus(200);
    $bill2 = $this->withHeaders(['Host' => 'app.japra.com'])->getJson("https://app.japra.com/api/purchasing/bills/{$ctx['bill_2_id']}")->assertStatus(200);
    expect($bill1->json('data.status'))->toBe('PAID')
        ->and($bill2->json('data.status'))->toBe('PAID')
        ->and((float) $bill1->json('data.open_amount'))->toBe(0.0);

    // Supplier credit pool should now hold 90,000 unallocated overpayment credit
    $ledger = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/purchasing/suppliers/{$ctx['supplier_id']}/credit-ledger")
        ->assertStatus(200);
    expect((float) $ledger->json('data.available_credit_balance'))->toBe(90000.0);
});
