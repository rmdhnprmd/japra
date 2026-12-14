<?php

declare(strict_types=1);

use App\Models\BranchProductStock;
use App\Models\JournalEntry;
use App\Models\StockMovement;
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

function loginDnUser(mixed $test, string $email, ?string $mfaSecret = null): void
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
 * Bootstraps an ACTIVE BUSINESS STRICT tenant with Branch A (BM, PUR, WHS, ACC),
 * Branch B (Solo BM), COA, Bank Account, Supplier, Product, and 10 units received via GRN + verified Bill.
 *
 * @return array<string, string>
 */
function bootstrapDebitNoteWorkspace(mixed $test, string $prefix = 'dn'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'DN TA',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT DN Test',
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
        'legal_name' => 'PT DN Test',
        'display_name' => 'DN Test',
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

    loginDnUser($test, $accEmail);
    $bankRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
        'branch_id' => $branchAId,
        'account_id' => $bankCoaId,
        'name' => 'BCA Operasional JKT',
        'account_type' => 'BANK',
        'opening_balance' => 10000000,
    ])->assertStatus(201);
    $bankId = (string) $bankRes->json('data.id');
    $obApprovalId = (string) $bankRes->json('opening_balance_approval_item_id');

    loginDnUser($test, $taEmail, $taMfaSecret);
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$obApprovalId}/approve", [
        'version' => 1,
        'decision_notes' => 'Approve opening balance',
    ])->assertStatus(200);

    loginDnUser($test, $whsEmail);
    $prodRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/inventory/products', [
        'sku' => 'KOPI-DN-01',
        'name' => 'Kopi Arabika 1Kg',
        'base_uom' => 'Pack',
        'default_sell_price' => 100000,
        'tax_rate' => 0.11,
        'min_reorder_level' => 2,
    ])->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    loginDnUser($test, $purEmail);
    $supRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/suppliers', [
        'code' => 'SUP-DN-01',
        'name' => 'PT Pemasok DN',
        'pic_name' => 'Budi Santoso',
        'address' => 'Jl. Sudirman No. 10, Jakarta',
        'payment_terms_days' => 30,
        'bank_code' => 'BCA',
        'bank_account_number' => '1234567890',
        'bank_account_holder' => 'PT Pemasok DN',
    ])->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $poRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/orders', [
        'supplier_id' => $supplierId,
        'lines' => [
            ['product_id' => $productId, 'uom_name' => 'Pack', 'ordered_qty' => 10, 'unit_price' => 50000, 'tax_rate' => 0.11],
        ],
    ])->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    $poLineId = (string) $poRes->json('data.lines.0.id');

    $poSubmit = $test->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit")->assertStatus(200);
    $poApprovalId = (string) $poSubmit->json('approval_item_id');

    loginDnUser($test, $bmEmail);
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$poApprovalId}/approve", ['version' => 1])->assertStatus(200);

    loginDnUser($test, $whsEmail);
    $grnRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/grn', [
        'purchase_order_id' => $poId,
        'vendor_delivery_no' => 'SJ-DN-01',
        'lines' => [
            ['purchase_order_line_id' => $poLineId, 'received_qty' => 10, 'damaged_qty' => 0],
        ],
    ])->assertStatus(201);
    $grnId = (string) $grnRes->json('data.id');

    loginDnUser($test, $purEmail);
    $billRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/bills', [
        'supplier_id' => $supplierId,
        'purchase_order_id' => $poId,
        'vendor_invoice_no' => 'INV-DN-01',
        'due_date' => now()->addDays(30)->toDateString(),
        'lines' => [
            ['purchase_order_line_id' => $poLineId, 'product_id' => $productId, 'description' => 'Kopi Arabika 1Kg', 'qty' => 10, 'unit_price' => 50000, 'tax_rate' => 0.11],
        ],
    ])->assertStatus(201);
    $billId = (string) $billRes->json('data.id');
    $billLineId = (string) $billRes->json('data.lines.0.id');
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/bills/{$billId}/submit")->assertStatus(200);

    loginDnUser($test, $accEmail);
    $verifyRes = $test->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/finance/ap/{$billId}/verify-3way")->assertStatus(200);
    $billApprovalId = (string) $verifyRes->json('approval_item_id');

    loginDnUser($test, $bmEmail);
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$billApprovalId}/approve", ['version' => 1])->assertStatus(200);

    return [
        'tenant_id' => $tenantId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'bank_id' => $bankId,
        'supplier_id' => $supplierId,
        'product_id' => $productId,
        'grn_id' => $grnId,
        'bill_id' => $billId,
        'bill_line_id' => $billLineId,
        'ta_email' => $taEmail,
        'ta_mfa_secret' => $taMfaSecret,
        'bm_email' => $bmEmail,
        'bm_b_email' => $bmBEmail,
        'pur_email' => $purEmail,
        'whs_email' => $whsEmail,
        'acc_email' => $accEmail,
    ];
}

it('executes full PHYSICAL_RETURN Debit Note flow, SoD guards, stock & GL postings, PayApAction sync, PDF & CSV', function (): void {
    $env = bootstrapDebitNoteWorkspace($this, 'dnphys');

    // 1. PUR creates draft PHYSICAL_RETURN Debit Note (2 packs @ 50,000 + 11% VAT = 111,000)
    loginDnUser($this, $env['pur_email']);
    $createRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/debit-notes', [
        'supplier_id' => $env['supplier_id'],
        'supplier_bill_id' => $env['bill_id'],
        'goods_received_note_id' => $env['grn_id'],
        'return_type' => 'PHYSICAL_RETURN',
        'reason' => 'Damaged packaging on arrival',
        'lines' => [[
            'product_id' => $env['product_id'],
            'supplier_bill_line_id' => $env['bill_line_id'],
            'description' => 'Kopi Arabika 1Kg',
            'uom' => 'Pack',
            'qty' => 2,
            'unit_price' => 50000,
            'tax_rate' => 0.11,
        ]],
    ])->assertStatus(201);
    $dnId = (string) $createRes->json('data.id');
    expect((float) $createRes->json('data.total_amount'))->toBe(111000.0);

    // Update draft
    $this->withHeaders(['Host' => 'app.japra.com'])->patchJson("https://app.japra.com/api/purchasing/debit-notes/{$dnId}", [
        'supplier_id' => $env['supplier_id'],
        'supplier_bill_id' => $env['bill_id'],
        'goods_received_note_id' => $env['grn_id'],
        'return_type' => 'PHYSICAL_RETURN',
        'reason' => 'Damaged seal - return 2 packs',
        'notes' => 'Updated return reason',
        'lines' => [[
            'product_id' => $env['product_id'],
            'supplier_bill_line_id' => $env['bill_line_id'],
            'description' => 'Kopi Arabika 1Kg',
            'uom' => 'Pack',
            'qty' => 2,
            'unit_price' => 50000,
            'tax_rate' => 0.11,
        ]],
    ])->assertStatus(200);

    // Submit for approval
    $submitRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/debit-notes/{$dnId}/submit")->assertStatus(200);
    $approvalItemId = (string) $submitRes->json('approval_item_id');

    // Cross-branch isolation check: BM Bandung gets 404 & empty list
    loginDnUser($this, $env['bm_b_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->getJson("https://app.japra.com/api/purchasing/debit-notes/{$dnId}")->assertStatus(404);
    expect($this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/purchasing/debit-notes')->assertStatus(200)->json('data'))->toBeEmpty();

    // BM Jakarta approves
    loginDnUser($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$approvalItemId}/approve", ['version' => 1])->assertStatus(200);

    // ACC cannot post BEFORE WHS dispatches physical return
    loginDnUser($this, $env['acc_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/debit-notes/{$dnId}/post")
        ->assertStatus(422)
        ->assertJsonPath('error', 'RETURN_DISPATCH_REQUIRED');

    // PUR (creator) cannot dispatch return (SoD)
    loginDnUser($this, $env['pur_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/debit-notes/{$dnId}/dispatch-return")
        ->assertStatus(403);

    // WHS dispatches return
    loginDnUser($this, $env['whs_email']);
    $dispatchRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/debit-notes/{$dnId}/dispatch-return")->assertStatus(200);
    expect((float) $dispatchRes->json('data.inventory_value_removed'))->toBe(100000.0);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    $stock = BranchProductStock::query()->where('tenant_id', $env['tenant_id'])->where('branch_id', $env['branch_a_id'])->where('product_id', $env['product_id'])->firstOrFail();
    expect((float) $stock->on_hand_qty)->toBe(8.0);
    expect(StockMovement::query()->where('tenant_id', $env['tenant_id'])->where('reference_id', $dnId)->where('movement_type', 'PURCHASE_RETURN')->exists())->toBeTrue();

    // ACC posts AP adjustment
    loginDnUser($this, $env['acc_email']);
    $postRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/debit-notes/{$dnId}/post")->assertStatus(200);
    expect($postRes->json('data.status'))->toBe('POSTED');
    expect((float) $postRes->json('data.ap_debited_amount'))->toBe(111000.0);
    expect((float) $postRes->json('data.supplier_credit_amount'))->toBe(0.0);

    // Verify balanced GL journal on DEBIT_NOTE
    $je = JournalEntry::query()->with('lines.account')->where('tenant_id', $env['tenant_id'])->where('source_type', 'DEBIT_NOTE')->where('source_id', $dnId)->firstOrFail();
    expect((float) $je->lines->sum('debit'))->toBe((float) $je->lines->sum('credit'));

    // PayApAction enforces reduced open AP (555,000 - 111,000 = 444,000)
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/finance/ap/{$env['bill_id']}/pay", [
        'cash_bank_account_id' => $env['bank_id'],
        'amount' => 555000,
        'payment_date' => now()->toDateString(),
        'transfer_reference' => 'TRF-OVER-01',
    ])->assertStatus(422)->assertJsonPath('error', 'INVALID_AP_PAYMENT_AMOUNT');

    $payRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/finance/ap/{$env['bill_id']}/pay", [
        'cash_bank_account_id' => $env['bank_id'],
        'amount' => 444000,
        'payment_date' => now()->toDateString(),
        'transfer_reference' => 'TRF-NET-01',
    ])->assertStatus(200);
    expect($payRes->json('data.status'))->toBe('PAID');

    // PDF & CSV export
    $pdfRes = $this->withHeaders(['Host' => 'app.japra.com'])->get("https://app.japra.com/api/purchasing/debit-notes/{$dnId}/pdf")->assertStatus(200);
    expect($pdfRes->headers->get('Content-Type'))->toContain('application/pdf');
    expect(str_starts_with((string) $pdfRes->getContent(), '%PDF-'))->toBeTrue();

    $csvRes = $this->withHeaders(['Host' => 'app.japra.com'])->get('https://app.japra.com/api/purchasing/debit-notes/export')->assertStatus(200);
    expect($csvRes->headers->get('Content-Type'))->toContain('text/csv');
    expect((string) $csvRes->getContent())->toContain($postRes->json('data.dn_number'));
});

it('handles PRICE_ADJUSTMENT on PAID bill into Supplier Credit Receivable (1125), draft cancel, and insufficient stock guard', function (): void {
    $env = bootstrapDebitNoteWorkspace($this, 'dnadj');

    // Pay the bill in full first (555,000)
    loginDnUser($this, $env['acc_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/finance/ap/{$env['bill_id']}/pay", [
        'cash_bank_account_id' => $env['bank_id'],
        'amount' => 555000,
        'payment_date' => now()->toDateString(),
        'transfer_reference' => 'TRF-FULL-01',
    ])->assertStatus(200);

    // 1. Draft + Cancel flow
    loginDnUser($this, $env['pur_email']);
    $draftCancelRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/debit-notes', [
        'supplier_id' => $env['supplier_id'],
        'return_type' => 'PRICE_ADJUSTMENT',
        'reason' => 'Disposable draft',
        'lines' => [['description' => 'Overcharge', 'qty' => 1, 'unit_price' => 10000, 'tax_rate' => 0]],
    ])->assertStatus(201);
    $cancelId = (string) $draftCancelRes->json('data.id');
    $cancelled = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/debit-notes/{$cancelId}/cancel", ['reason' => 'No longer needed'])->assertStatus(200);
    expect($cancelled->json('data.status'))->toBe('CANCELLED');

    // 2. PRICE_ADJUSTMENT on PAID bill -> creates SUPPLIER_OVERPAYMENT_RECEIVABLE (1125) credit
    $adjRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/debit-notes', [
        'supplier_id' => $env['supplier_id'],
        'supplier_bill_id' => $env['bill_id'],
        'return_type' => 'PRICE_ADJUSTMENT',
        'reason' => 'Post-payment price rebate',
        'lines' => [['description' => 'Rebate 1 pack', 'qty' => 1, 'unit_price' => 50000, 'tax_rate' => 0.11]],
    ])->assertStatus(201);
    $adjId = (string) $adjRes->json('data.id');
    $adjSubmit = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/debit-notes/{$adjId}/submit")->assertStatus(200);

    loginDnUser($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$adjSubmit->json('approval_item_id')}/approve", ['version' => 1])->assertStatus(200);

    loginDnUser($this, $env['acc_email']);
    $postedAdj = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/debit-notes/{$adjId}/post")->assertStatus(200);
    expect((float) $postedAdj->json('data.ap_debited_amount'))->toBe(0.0);
    expect((float) $postedAdj->json('data.supplier_credit_amount'))->toBe(55500.0);
    expect((float) $postedAdj->json('data.supplier_credit_remaining'))->toBe(55500.0);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    $je = JournalEntry::query()->with('lines.account')->where('tenant_id', $env['tenant_id'])->where('source_type', 'DEBIT_NOTE')->where('source_id', $adjId)->firstOrFail();
    expect($je->lines->contains(static fn ($l): bool => $l->account?->code === '1125' && (float) $l->debit === 55500.0))->toBeTrue();

    // 3. Insufficient stock guard on PHYSICAL_RETURN
    loginDnUser($this, $env['pur_email']);
    $overReturn = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/purchasing/debit-notes', [
        'supplier_id' => $env['supplier_id'],
        'return_type' => 'PHYSICAL_RETURN',
        'reason' => 'Exceeds on-hand stock',
        'lines' => [['product_id' => $env['product_id'], 'description' => 'Kopi Arabika 1Kg', 'uom' => 'Pack', 'qty' => 20, 'unit_price' => 50000, 'tax_rate' => 0]],
    ])->assertStatus(201);
    $overId = (string) $overReturn->json('data.id');
    $overSub = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/debit-notes/{$overId}/submit")->assertStatus(200);

    loginDnUser($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$overSub->json('approval_item_id')}/approve", ['version' => 1])->assertStatus(200);

    loginDnUser($this, $env['whs_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/purchasing/debit-notes/{$overId}/dispatch-return")
        ->assertStatus(422)
        ->assertJsonPath('error', 'DN_INSUFFICIENT_STOCK');
});
