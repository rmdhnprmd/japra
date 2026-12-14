<?php

declare(strict_types=1);

use App\Actions\Sales\ManageCreditNoteAction;
use App\Actions\Sales\VerifyArAction;
use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Auth\TotpService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

function bootstrapW22Tenant(): array
{
    $run = substr(str_replace('-', '', Uuid::v7()->toRfc4122()), 0, 8);
    $taEmail = "w22.ta.{$run}@example.test";
    $signup = test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Owner W22',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => "PT W22 Test {$run}",
        ]);
    $signup->assertStatus(201);

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT W22 Test {$run}",
            'display_name' => "PT W22 Test {$run}",
            'slug' => "w22-{$run}",
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])->assertStatus(200);

    $step2 = test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Unit W22',
            'unit_type' => 'RETAIL',
        ])->assertStatus(200);
    $unitId = (string) $step2->json('business_unit.id');

    $step3 = test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])->assertStatus(200);
    $branchId = (string) $step3->json('branch.id');

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT', 'SALES_STAFF', 'WAREHOUSE_STAFF'],
        ])->assertStatus(200);
    test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])
        ->assertStatus(200);
    test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])
        ->assertStatus(200);
    test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertStatus(200);

    $adminDb = DB::connection('pgsql_super_admin');
    $adminDb->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);
    $adminDb->table('users')
        ->where('id', $taUserId)
        ->update(['is_mfa_enabled' => true, 'mfa_secret' => app(TotpService::class)->generateSecret()]);

    $roleIdsByCode = collect(
        test()->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/workspace/roles')
            ->assertStatus(200)
            ->json('roles'),
    )->pluck('id', 'code')->all();

    $createMember = static function (string $prefix, string $roleCode) use ($branchId, $roleIdsByCode, $run): array {
        $email = "w22.{$prefix}.{$run}@example.test";
        $res = test()->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => "User {$prefix}",
                'credential_method' => 'EMAIL',
                'email' => $email,
                'branch_id' => $branchId,
                'role_ids' => [$roleIdsByCode[$roleCode]],
                'password' => 'StrongPass#2026',
            ])->assertStatus(201);

        return ['id' => (string) $res->json('member.id'), 'email' => $email];
    };

    $sales = $createMember('sls', 'SALES_STAFF');
    $bm = $createMember('bm', 'BRANCH_MANAGER');
    $acc = $createMember('acc', 'ACCOUNTANT');
    $wh = $createMember('wh', 'WAREHOUSE_STAFF');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
    app(SystemCoaCatalog::class)->ensureAllSystemAccounts($tenantId);

    $bankCoaId = $adminDb->table('chart_of_accounts')
        ->where('tenant_id', $tenantId)
        ->where('code', SystemCoaCatalog::BANK)
        ->value('id');

    $activeBankId = Uuid::v7()->toRfc4122();
    $inactiveBankId = Uuid::v7()->toRfc4122();
    $adminDb->table('cash_bank_accounts')->insert([
        [
            'id' => $activeBankId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'coa_id' => $bankCoaId,
            'name' => 'BCA Active',
            'account_type' => 'BANK',
            'balance' => '0.0000',
            'is_active' => true,
            'updated_at' => now(),
        ],
        [
            'id' => $inactiveBankId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'coa_id' => $bankCoaId,
            'name' => 'BCA Inactive',
            'account_type' => 'BANK',
            'balance' => '0.0000',
            'is_active' => false,
            'updated_at' => now(),
        ],
    ]);

    $customerId = Uuid::v7()->toRfc4122();
    $adminDb->table('customers')->insert([
        'id' => $customerId,
        'tenant_id' => $tenantId,
        'code' => "CUST-{$run}",
        'name' => 'PT Customer W22',
        'credit_limit' => '10000000.0000',
        'payment_terms_days' => 30,
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    $prodIds = [Uuid::v7()->toRfc4122(), Uuid::v7()->toRfc4122()];
    sort($prodIds);

    foreach ($prodIds as $idx => $pid) {
        $adminDb->table('products')->insert([
            'id' => $pid,
            'tenant_id' => $tenantId,
            'business_unit_id' => $unitId,
            'sku' => "SKU-W22-{$idx}",
            'name' => "Item W22 {$idx}",
            'base_uom' => 'PCS',
            'default_sell_price' => '100000.0000',
            'is_stock_tracked' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $adminDb->table('branch_product_stocks')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'product_id' => $pid,
            'on_hand_qty' => '10.0000',
            'committed_qty' => '0.0000',
            'avg_unit_cost' => '40000.0000',
            'updated_at' => now(),
        ]);
    }

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'ta_id' => $taUserId,
        'sales' => $sales,
        'bm' => $bm,
        'acc' => $acc,
        'wh' => $wh,
        'active_bank_id' => $activeBankId,
        'inactive_bank_id' => $inactiveBankId,
        'customer_id' => $customerId,
        'product_low_id' => $prodIds[0],
        'product_high_id' => $prodIds[1],
    ];
}

describe('PostgreSQL RLS integration', function (): void {
    beforeEach(function (): void {
        if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
            $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
        }

        Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
        Cache::flush();
    });

    it('enforces paid_amount in CN creditable balance, prevents over-crediting GL in postReversal, sorts return stock locks, and enforces postReversal Strict SoD (B-25, S-03)', function (): void {
        $ctx = bootstrapW22Tenant();
        $adminDb = DB::connection('pgsql_super_admin');
        $tenantId = $ctx['tenant_id'];
        $branchId = $ctx['branch_id'];

        $invId = Uuid::v7()->toRfc4122();
        $voidInvId = Uuid::v7()->toRfc4122();
        $adminDb->table('sales_invoices')->insert([
            [
                'id' => $invId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'customer_id' => $ctx['customer_id'],
                'invoice_number' => 'INV-W22-001',
                'due_date' => now()->addDays(30)->toDateString(),
                'status' => 'PARTIALLY_PAID',
                'total_amount' => '300000.0000',
                'paid_amount' => '200000.0000',
                'credited_amount' => '0.0000',
                'created_by' => $ctx['sales']['id'],
                'created_at' => now(),
            ],
            [
                'id' => $voidInvId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'customer_id' => $ctx['customer_id'],
                'invoice_number' => 'INV-W22-VOID',
                'due_date' => now()->addDays(30)->toDateString(),
                'status' => 'VOIDED',
                'total_amount' => '300000.0000',
                'paid_amount' => '0.0000',
                'credited_amount' => '0.0000',
                'created_by' => $ctx['sales']['id'],
                'created_at' => now(),
            ],
        ]);

        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
        $tenant = Tenant::query()->findOrFail($tenantId);
        $branch = Branch::query()->findOrFail($branchId);
        $salesUser = User::query()->findOrFail($ctx['sales']['id']);
        $bmUser = User::query()->findOrFail($ctx['bm']['id']);
        $accUser = User::query()->findOrFail($ctx['acc']['id']);
        $taUser = User::query()->findOrFail($ctx['ta_id']);
        $cnAction = app(ManageCreditNoteAction::class);

        // 1. remainingCreditableBalance caps at invoice total_amount minus already-committed Credit Notes (allows post-paid CNs up to total_amount)
        $overTotal = $cnAction->create($tenant, $branch, $salesUser, [
            'sales_invoice_id' => $invId,
            'reason' => 'Exceeds total invoice amount',
            'lines' => [[
                'product_id' => $ctx['product_low_id'],
                'return_condition' => 'PRICE_ADJUSTMENT',
                'qty' => 1,
                'unit_price' => 350000,
                'tax_rate' => 0,
            ]],
        ], '127.0.0.1');
        expect($overTotal['ok'])->toBeFalse()
            ->and($overTotal['error'])->toBe('CREDIT_NOTE_EXCEEDS_INVOICE_BALANCE');

        // 2. Race: CN approved for 100k when 100k open, then remaining 100k paid via AR -> postReversal splits surplus to Customer Overpayment Liability (2115)
        $okCnRes = $cnAction->create($tenant, $branch, $salesUser, [
            'sales_invoice_id' => $invId,
            'reason' => 'Valid 100k adjustment',
            'lines' => [[
                'product_id' => $ctx['product_low_id'],
                'return_condition' => 'PRICE_ADJUSTMENT',
                'qty' => 1,
                'unit_price' => 100000,
                'tax_rate' => 0,
            ]],
        ], '127.0.0.1');
        expect($okCnRes['ok'])->toBeTrue();
        /** @var CreditNote $approvedCn */
        $approvedCn = $okCnRes['credit_note'];

        $adminDb->table('credit_notes')->where('id', $approvedCn->id)->update([
            'status' => 'APPROVED',
            'approved_by' => $bmUser->id,
        ]);

        // 2a. Strict SoD: approver BM cannot post reversal even directly
        $bmSelfPost = $cnAction->postReversal($tenant, $branch, $bmUser, $approvedCn->fresh(), '127.0.0.1');
        expect($bmSelfPost['ok'])->toBeFalse()
            ->and($bmSelfPost['status'])->toBe(403)
            ->and($bmSelfPost['block']->ruleCode)->toBe(RuleCode::SOD_NO_INDEPENDENT_CHECKER);

        // 2b. Strict SoD: another BM (or BM when Tier-2 TA approved) cannot post if active Accountant exists
        $adminDb->table('credit_notes')->where('id', $approvedCn->id)->update([
            'approved_by' => $taUser->id,
        ]);
        $bmBlockedByAcc = $cnAction->postReversal($tenant, $branch, $bmUser, $approvedCn->fresh(), '127.0.0.1');
        expect($bmBlockedByAcc['ok'])->toBeFalse()
            ->and($bmBlockedByAcc['status'])->toBe(403)
            ->and($bmBlockedByAcc['error'])->toBe('ACCOUNTANT_VERIFIER_REQUIRED');

        // 2c. Maker cannot post own CN even if TA
        $makerPost = $cnAction->postReversal($tenant, $branch, $salesUser, $approvedCn->fresh(), '127.0.0.1');
        expect($makerPost['ok'])->toBeFalse()
            ->and($makerPost['status'])->toBe(403);

        // Now mark invoice fully paid before Accountant posts CN -> succeeds & credits 2115 Customer Overpayment Liability (never negative 1120)
        $adminDb->table('sales_invoices')->where('id', $invId)->update([
            'paid_amount' => '300000.0000',
            'status' => 'PAID',
        ]);
        $postPaidRes = $cnAction->postReversal($tenant, $branch, $accUser, $approvedCn->fresh(), '127.0.0.1');
        expect($postPaidRes['ok'])->toBeTrue()
            ->and($postPaidRes['credit_note']->status)->toBe('POSTED')
            ->and((float) $postPaidRes['credit_note']->ar_credited_amount)->toBe(0.0)
            ->and((float) $postPaidRes['credit_note']->credit_liability_amount)->toBe(100000.0);

        $cnJournal = DB::table('journal_entries')
            ->where('tenant_id', $tenantId)
            ->where('source_type', 'CREDIT_NOTE')
            ->where('source_id', $approvedCn->id)
            ->first();
        expect($cnJournal)->not->toBeNull();

        $liabilityCoaId = DB::table('chart_of_accounts')
            ->where('tenant_id', $tenantId)
            ->where('code', SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY)
            ->value('id');
        expect((float) DB::table('journal_entry_lines')
            ->where('journal_entry_id', $cnJournal->id)
            ->where('coa_id', $liabilityCoaId)
            ->sum('credit'))->toBe(100000.0);

        // 3. Sorted stock locks + return_received_at re-verification on receiveReturn / postReversal
        $returnInvId = Uuid::v7()->toRfc4122();
        $returnCnId = Uuid::v7()->toRfc4122();
        $adminDb->table('sales_invoices')->insert([
            'id' => $returnInvId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'customer_id' => $ctx['customer_id'],
            'invoice_number' => 'INV-W22-RET',
            'due_date' => now()->addDays(30)->toDateString(),
            'status' => 'ISSUED',
            'total_amount' => '500000.0000',
            'paid_amount' => '0.0000',
            'credited_amount' => '0.0000',
            'created_by' => $ctx['sales']['id'],
            'created_at' => now(),
        ]);
        $adminDb->table('credit_notes')->insert([
            'id' => $returnCnId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'sales_invoice_id' => $returnInvId,
            'cn_number' => 'CN-W22-RET',
            'reason' => 'Multi-line physical return',
            'status' => 'APPROVED',
            'total_amount' => '200000.0000',
            'created_by' => $ctx['sales']['id'],
            'approved_by' => $bmUser->id,
            'created_at' => now(),
        ]);
        // Insert high product_id before low product_id to exercise sorting
        $adminDb->table('credit_note_lines')->insert([
            [
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'credit_note_id' => $returnCnId,
                'product_id' => $ctx['product_high_id'],
                'return_condition' => 'AVAILABLE',
                'qty' => '1.0000',
                'unit_price' => '100000.0000',
                'tax_rate' => '0.0000',
                'line_total' => '100000.0000',
            ],
            [
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'credit_note_id' => $returnCnId,
                'product_id' => $ctx['product_low_id'],
                'return_condition' => 'AVAILABLE',
                'qty' => '1.0000',
                'unit_price' => '100000.0000',
                'tax_rate' => '0.0000',
                'line_total' => '100000.0000',
            ],
        ]);

        // Unreceived return cannot post
        $unreceived = $cnAction->postReversal($tenant, $branch, $accUser, CreditNote::query()->findOrFail($returnCnId), '127.0.0.1');
        expect($unreceived['ok'])->toBeFalse()
            ->and($unreceived['error'])->toBe('RETURN_RECEIPT_REQUIRED');

        $whUser = User::query()->findOrFail($ctx['wh']['id']);
        $received = $cnAction->receiveReturn($tenant, $branch, $whUser, CreditNote::query()->findOrFail($returnCnId), '127.0.0.1');
        expect($received['ok'])->toBeTrue();

        foreach ([$ctx['product_low_id'], $ctx['product_high_id']] as $pid) {
            expect((float) DB::table('branch_product_stocks')
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->where('product_id', $pid)
                ->value('on_hand_qty'))->toBe(11.0);
        }

        $posted = $cnAction->postReversal($tenant, $branch, $accUser, CreditNote::query()->findOrFail($returnCnId), '127.0.0.1');
        expect($posted['ok'])->toBeTrue()
            ->and($posted['credit_note']->status)->toBe('POSTED');
    });

    it('rejects inactive CashBankAccount, atomically creates native Tier-2 AR escalation without duplicates, and recomputes multi-invoice SO status (B-25)', function (): void {
        $ctx = bootstrapW22Tenant();
        $adminDb = DB::connection('pgsql_super_admin');
        $tenantId = $ctx['tenant_id'];
        $branchId = $ctx['branch_id'];

        $soId = Uuid::v7()->toRfc4122();
        $inv1Id = Uuid::v7()->toRfc4122();
        $inv2Id = Uuid::v7()->toRfc4122();

        $adminDb->table('sales_orders')->insert([
            'id' => $soId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'customer_id' => $ctx['customer_id'],
            'so_number' => 'SO-W22-MULTI',
            'payment_terms_type' => 'CASH',
            'status' => 'INVOICED',
            'total_amount' => '1000000.0000',
            'created_by' => $ctx['sales']['id'],
            'approved_by' => $ctx['bm']['id'],
            'created_at' => now(),
        ]);

        $adminDb->table('sales_invoices')->insert([
            [
                'id' => $inv1Id,
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'customer_id' => $ctx['customer_id'],
                'sales_order_id' => $soId,
                'invoice_number' => 'INV-W22-M1',
                'due_date' => now()->addDays(30)->toDateString(),
                'status' => 'ISSUED',
                'total_amount' => '400000.0000',
                'paid_amount' => '0.0000',
                'credited_amount' => '0.0000',
                'created_by' => $ctx['sales']['id'],
                'created_at' => now(),
            ],
            [
                'id' => $inv2Id,
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'customer_id' => $ctx['customer_id'],
                'sales_order_id' => $soId,
                'invoice_number' => 'INV-W22-M2',
                'due_date' => now()->addDays(30)->toDateString(),
                'status' => 'ISSUED',
                'total_amount' => '600000.0000',
                'paid_amount' => '0.0000',
                'credited_amount' => '0.0000',
                'created_by' => $ctx['sales']['id'],
                'created_at' => now(),
            ],
        ]);

        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
        $tenant = Tenant::query()->findOrFail($tenantId);
        $branch = Branch::query()->findOrFail($branchId);
        $bmUser = User::query()->findOrFail($ctx['bm']['id']);
        $accUser = User::query()->findOrFail($ctx['acc']['id']);
        $verifyAction = app(VerifyArAction::class);

        // 1. Inactive cash bank account rejected on verify & requestEscalatedVerification
        $inactiveVerify = $verifyAction->verify($tenant, $branch, $accUser, SalesInvoice::query()->findOrFail($inv1Id), [
            'amount' => 400000,
            'cash_bank_account_id' => $ctx['inactive_bank_id'],
            'transfer_reference' => 'TRF-INACTIVE',
        ], '127.0.0.1');
        expect($inactiveVerify['ok'])->toBeFalse()
            ->and($inactiveVerify['error'])->toBe('INVALID_CASH_BANK_ACCOUNT');

        $inactiveEscalate = $verifyAction->requestEscalatedVerification($tenant, $branch, $bmUser, SalesInvoice::query()->findOrFail($inv1Id), [
            'amount' => 400000,
            'cash_bank_account_id' => $ctx['inactive_bank_id'],
        ], '127.0.0.1');
        expect($inactiveEscalate['ok'])->toBeFalse()
            ->and($inactiveEscalate['error'])->toBe('INVALID_CASH_BANK_ACCOUNT');

        // 2. Native Tier-2 AR escalation notifies TA (not BM) & rejects duplicate active escalation with 409
        $escalateOk = $verifyAction->requestEscalatedVerification($tenant, $branch, $accUser, SalesInvoice::query()->findOrFail($inv1Id), [
            'amount' => 400000,
            'cash_bank_account_id' => $ctx['active_bank_id'],
            'transfer_reference' => '  TRF-ESC-W22  ',
        ], '127.0.0.1');
        expect($escalateOk['ok'])->toBeTrue();
        /** @var ApprovalItem $item */
        $item = $escalateOk['approval_item'];
        expect($item->tier_level)->toBe(2)
            ->and($item->status)->toBe('ESCALATED')
            ->and($item->rule_code)->toBe(RuleCode::SOD_NO_INDEPENDENT_CHECKER->value)
            ->and($item->action_payload['transfer_reference'])->toBe('TRF-ESC-W22');

        $bmApprovalNotifCount = DB::table('notifications')
            ->where('tenant_id', $tenantId)
            ->where('user_id', $ctx['bm']['id'])
            ->where('target_id', $item->id)
            ->count();
        $taApprovalNotifCount = DB::table('notifications')
            ->where('tenant_id', $tenantId)
            ->where('user_id', $ctx['ta_id'])
            ->where('target_id', $item->id)
            ->count();
        expect($bmApprovalNotifCount)->toBe(0)
            ->and($taApprovalNotifCount)->toBe(1);

        $dupEscalate = $verifyAction->requestEscalatedVerification($tenant, $branch, $bmUser, SalesInvoice::query()->findOrFail($inv1Id), [
            'amount' => 400000,
            'cash_bank_account_id' => $ctx['active_bank_id'],
        ], '127.0.0.1');
        expect($dupEscalate['ok'])->toBeFalse()
            ->and($dupEscalate['status'])->toBe(409)
            ->and($dupEscalate['error'])->toBe('AR_VERIFICATION_ALREADY_PENDING');

        // 3. Multi-invoice SO status: settling INV-1 leaves SO at PARTIALLY_PAID; settling INV-2 moves SO to PAID
        $verifyInv1 = $verifyAction->verify($tenant, $branch, $accUser, SalesInvoice::query()->findOrFail($inv1Id), [
            'amount' => 400000,
            'cash_bank_account_id' => $ctx['active_bank_id'],
            'transfer_reference' => 'TRF-M1',
        ], '127.0.0.1');
        expect($verifyInv1['ok'])->toBeTrue();
        expect(SalesInvoice::query()->findOrFail($inv1Id)->status)->toBe('PAID');
        expect(SalesOrder::query()->findOrFail($soId)->status)->toBe('PARTIALLY_PAID');

        $verifyInv2 = $verifyAction->verify($tenant, $branch, $accUser, SalesInvoice::query()->findOrFail($inv2Id), [
            'amount' => 600000,
            'cash_bank_account_id' => $ctx['active_bank_id'],
            'transfer_reference' => 'TRF-M2',
        ], '127.0.0.1');
        expect($verifyInv2['ok'])->toBeTrue();
        expect(SalesInvoice::query()->findOrFail($inv2Id)->status)->toBe('PAID');
        expect(SalesOrder::query()->findOrFail($soId)->status)->toBe('PAID');
    });
});
