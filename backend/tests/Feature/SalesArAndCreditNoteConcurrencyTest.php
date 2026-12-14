<?php

declare(strict_types=1);

use App\Actions\Sales\ManageCreditNoteAction;
use App\Actions\Sales\VerifyArAction;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\CreditNote;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\GlTreasuryApprovalOutcomeHandler;
use App\Services\Auth\TotpService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

describe('PostgreSQL RLS integration', function (): void {
    beforeEach(function (): void {
        if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
            $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
        }

        Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
        Cache::flush();
    });

    it('validates AR escalation payloads, guards GlTreasuryApprovalOutcomeHandler, and enforces row locks on AR verify and CN return receipt', function (): void {
        $taEmail = 'sales.arcn.ta@example.test';
        $signup = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/signup', [
                'full_name' => 'Owner AR CN',
                'email' => $taEmail,
                'password' => 'StrongPass#2026',
                'company_name' => 'PT AR CN Test',
            ]);
        $signup->assertStatus(201);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
                'handoff_code' => $signup->json('handoff_code'),
            ])
            ->assertStatus(200);

        $tenantId = (string) $signup->json('tenant.id');
        $taUserId = (string) $signup->json('user.id');
        $slug = 'arcn-'.substr($tenantId, 0, 6);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->putJson('https://app.japra.com/api/onboarding/step-1', [
                'entity_type' => 'PT',
                'sod_profile' => 'STRICT',
                'legal_name' => 'PT AR CN Test',
                'display_name' => 'PT AR CN Test',
                'slug' => $slug,
                'default_timezone' => 'Asia/Jakarta',
                'online_pin' => '739154',
            ])
            ->assertStatus(200);

        $step2 = $this->withHeaders(['Host' => 'app.japra.com'])
            ->putJson('https://app.japra.com/api/onboarding/step-2', [
                'name' => 'Main Unit',
                'unit_type' => 'RETAIL',
            ])
            ->assertStatus(200);
        $unitId = (string) $step2->json('business_unit.id');

        $step3 = $this->withHeaders(['Host' => 'app.japra.com'])
            ->putJson('https://app.japra.com/api/onboarding/step-3', [
                'name' => 'Cabang Jakarta',
                'code' => 'JKT-01',
                'timezone' => 'Asia/Jakarta',
                'load_sample_data' => false,
            ])
            ->assertStatus(200);
        $branchAId = (string) $step3->json('branch.id');

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->putJson('https://app.japra.com/api/onboarding/step-4', [
                'active_modules' => ['POS'],
                'active_roles' => ['BRANCH_MANAGER', 'WAREHOUSE_STAFF', 'SALES_STAFF'],
            ])
            ->assertStatus(200);
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])
            ->assertStatus(200);
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])
            ->assertStatus(200);
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/onboarding/launch')
            ->assertStatus(200);

        DB::connection('pgsql_super_admin')->table('tenants')
            ->where('id', $tenantId)
            ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

        $taMfaSecret = app(TotpService::class)->generateSecret();
        DB::connection('pgsql_super_admin')->table('users')
            ->where('id', $taUserId)
            ->update(['is_mfa_enabled' => true, 'mfa_secret' => $taMfaSecret]);

        $branchBId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/branches', [
                'business_unit_id' => $unitId,
                'name' => 'Cabang Bandung',
                'code' => 'BDG-01',
                'timezone' => 'Asia/Jakarta',
            ])
            ->assertStatus(201)
            ->json('branch.id');

        $makerUserId = Uuid::v7()->toRfc4122();
        $customerId = Uuid::v7()->toRfc4122();
        $productId = Uuid::v7()->toRfc4122();
        $bankAId = Uuid::v7()->toRfc4122();
        $bankBId = Uuid::v7()->toRfc4122();

        $draftInvId = Uuid::v7()->toRfc4122();
        $voidedInvId = Uuid::v7()->toRfc4122();
        $paidInvId = Uuid::v7()->toRfc4122();
        $issuedInvId = Uuid::v7()->toRfc4122();
        $staleVerifyInvId = Uuid::v7()->toRfc4122();
        $cnId = Uuid::v7()->toRfc4122();

        $adminDb = DB::connection('pgsql_super_admin');

        $adminDb->table('users')->insert([
            'id' => $makerUserId,
            'tenant_id' => $tenantId,
            'full_name' => 'Maker Sales Staff',
            'email' => 'maker.arcn@example.test',
            'password_hash' => bcrypt('StrongPass#2026'),
            'status' => 'ACTIVE',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $adminDb->table('customers')->insert([
            'id' => $customerId,
            'tenant_id' => $tenantId,
            'code' => 'CUST-ARCN',
            'name' => 'PT Customer ARCN',
            'credit_limit' => '10000000.0000',
            'payment_terms_days' => 30,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $adminDb->table('products')->insert([
            'id' => $productId,
            'tenant_id' => $tenantId,
            'business_unit_id' => $unitId,
            'sku' => 'SKU-ARCN-01',
            'name' => 'Widget ARCN',
            'base_uom' => 'PCS',
            'default_sell_price' => '100000.0000',
            'is_stock_tracked' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $adminDb->table('branch_product_stocks')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'product_id' => $productId,
            'on_hand_qty' => '10.0000',
            'committed_qty' => '0.0000',
            'avg_unit_cost' => '50000.0000',
            'updated_at' => now(),
        ]);

        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
        app(SystemCoaCatalog::class)->ensureAllSystemAccounts($tenantId);

        $bankCoaId = $adminDb->table('chart_of_accounts')
            ->where('tenant_id', $tenantId)
            ->where('code', SystemCoaCatalog::BANK)
            ->value('id');

        $adminDb->table('cash_bank_accounts')->insert([
            [
                'id' => $bankAId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchAId,
                'coa_id' => $bankCoaId,
                'name' => 'BCA Branch A',
                'account_type' => 'BANK',
                'balance' => '0.0000',
                'is_active' => true,
                'updated_at' => now(),
            ],
            [
                'id' => $bankBId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchBId,
                'coa_id' => $bankCoaId,
                'name' => 'BCA Branch B',
                'account_type' => 'BANK',
                'balance' => '0.0000',
                'is_active' => true,
                'updated_at' => now(),
            ],
        ]);

        $adminDb->table('sales_invoices')->insert([
            [
                'id' => $draftInvId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchAId,
                'customer_id' => $customerId,
                'invoice_number' => 'INV-ARCN-DRAFT',
                'due_date' => now()->addDays(30)->toDateString(),
                'status' => 'DRAFT',
                'total_amount' => '200000.0000',
                'paid_amount' => '0.0000',
                'credited_amount' => '0.0000',
                'created_by' => $makerUserId,
                'created_at' => now(),
            ],
            [
                'id' => $voidedInvId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchAId,
                'customer_id' => $customerId,
                'invoice_number' => 'INV-ARCN-VOID',
                'due_date' => now()->addDays(30)->toDateString(),
                'status' => 'VOIDED',
                'total_amount' => '200000.0000',
                'paid_amount' => '0.0000',
                'credited_amount' => '0.0000',
                'created_by' => $makerUserId,
                'created_at' => now(),
            ],
            [
                'id' => $paidInvId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchAId,
                'customer_id' => $customerId,
                'invoice_number' => 'INV-ARCN-PAID',
                'due_date' => now()->addDays(30)->toDateString(),
                'status' => 'PAID',
                'total_amount' => '200000.0000',
                'paid_amount' => '200000.0000',
                'credited_amount' => '0.0000',
                'created_by' => $makerUserId,
                'created_at' => now(),
            ],
            [
                'id' => $issuedInvId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchAId,
                'customer_id' => $customerId,
                'invoice_number' => 'INV-ARCN-ISSUED',
                'due_date' => now()->addDays(30)->toDateString(),
                'status' => 'ISSUED',
                'total_amount' => '300000.0000',
                'paid_amount' => '0.0000',
                'credited_amount' => '0.0000',
                'created_by' => $makerUserId,
                'created_at' => now(),
            ],
            [
                'id' => $staleVerifyInvId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchAId,
                'customer_id' => $customerId,
                'invoice_number' => 'INV-ARCN-LOCK',
                'due_date' => now()->addDays(30)->toDateString(),
                'status' => 'ISSUED',
                'total_amount' => '400000.0000',
                'paid_amount' => '0.0000',
                'credited_amount' => '0.0000',
                'created_by' => $makerUserId,
                'created_at' => now(),
            ],
        ]);

        $adminDb->table('credit_notes')->insert([
            'id' => $cnId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'sales_invoice_id' => $issuedInvId,
            'cn_number' => 'CN-ARCN-LOCK',
            'reason' => 'Damaged return',
            'status' => 'APPROVED',
            'total_amount' => '200000.0000',
            'created_by' => $makerUserId,
            'approved_by' => $taUserId,
            'created_at' => now(),
        ]);

        $adminDb->table('credit_note_lines')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'credit_note_id' => $cnId,
            'product_id' => $productId,
            'qty' => '2.0000',
            'unit_price' => '100000.0000',
            'tax_rate' => '0.0000',
            'line_total' => '200000.0000',
            'return_condition' => 'AVAILABLE',
        ]);

        $roleIdsByCode = collect(
            $this->withHeaders(['Host' => 'app.japra.com'])
                ->getJson('https://app.japra.com/api/workspace/roles')
                ->assertStatus(200)
                ->json('roles'),
        )->pluck('id', 'code')->all();

        $bmEmail = 'bm.arcn@example.test';
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => 'BM ARCN',
                'credential_method' => 'EMAIL',
                'email' => $bmEmail,
                'branch_id' => $branchAId,
                'role_ids' => [$roleIdsByCode['BRANCH_MANAGER']],
                'password' => 'StrongPass#2026',
            ])
            ->assertStatus(201);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/logout');
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/login/email', [
                'email' => $bmEmail,
                'password' => 'StrongPass#2026',
            ])
            ->assertStatus(200);

        // --- S-08: RequestArVerificationRequest & VerifyArAction::requestEscalatedVerification() ---

        // 1. Negative amount, invalid date, non-UUID account rejected by RequestArVerificationRequest (422)
        $this->withHeaders([
            'Host' => 'app.japra.com',
            'X-Branch-Id' => $branchAId,
            'Idempotency-Key' => 's08-bad-payload-1',
        ])->postJson("https://app.japra.com/api/sales/invoices/{$issuedInvId}/request-ar-verification", [
            'amount' => -500,
            'payment_date' => 'not-a-date',
            'cash_bank_account_id' => 'not-a-uuid',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['amount', 'payment_date', 'cash_bank_account_id']);

        // 2. DRAFT, VOIDED, and PAID invoices rejected with 422 INVOICE_NOT_VERIFIABLE
        foreach ([$draftInvId => 'draft', $voidedInvId => 'void', $paidInvId => 'paid'] as $invId => $tag) {
            $this->withHeaders([
                'Host' => 'app.japra.com',
                'X-Branch-Id' => $branchAId,
                'Idempotency-Key' => "s08-status-{$tag}",
            ])->postJson("https://app.japra.com/api/sales/invoices/{$invId}/request-ar-verification", [
                'amount' => 100000,
                'cash_bank_account_id' => $bankAId,
            ])->assertStatus(422)
                ->assertJsonPath('error', 'INVOICE_NOT_VERIFIABLE');
        }

        // 3. Amount exceeding open balance rejected with 422 INVALID_AR_AMOUNT
        $this->withHeaders([
            'Host' => 'app.japra.com',
            'X-Branch-Id' => $branchAId,
            'Idempotency-Key' => 's08-over-balance',
        ])->postJson("https://app.japra.com/api/sales/invoices/{$issuedInvId}/request-ar-verification", [
            'amount' => 350000,
            'cash_bank_account_id' => $bankAId,
        ])->assertStatus(422)
            ->assertJsonPath('error', 'INVALID_AR_AMOUNT');

        // 4. Cross-branch cash_bank_account_id rejected with 422 INVALID_CASH_BANK_ACCOUNT
        $this->withHeaders([
            'Host' => 'app.japra.com',
            'X-Branch-Id' => $branchAId,
            'Idempotency-Key' => 's08-cross-branch-bank',
        ])->postJson("https://app.japra.com/api/sales/invoices/{$issuedInvId}/request-ar-verification", [
            'amount' => 150000,
            'cash_bank_account_id' => $bankBId,
        ])->assertStatus(422)
            ->assertJsonPath('error', 'INVALID_CASH_BANK_ACCOUNT');

        // 5. Valid escalation on ISSUED invoice succeeds (200 ESCALATED)
        $escalateOk = $this->withHeaders([
            'Host' => 'app.japra.com',
            'X-Branch-Id' => $branchAId,
            'Idempotency-Key' => 's08-valid-escalate',
        ])->postJson("https://app.japra.com/api/sales/invoices/{$issuedInvId}/request-ar-verification", [
            'amount' => 150000,
            'cash_bank_account_id' => $bankAId,
            'transfer_reference' => '  TRF-S08-001  ',
        ])->assertStatus(200)
            ->assertJsonPath('status', 'ESCALATED');

        $approvalItemId = (string) $escalateOk->json('approval_item_id');

        // --- S-08 (Outcome Handler): GlTreasuryApprovalOutcomeHandler::handleArVerification() ---
        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
        $handler = app(GlTreasuryApprovalOutcomeHandler::class);
        $taUser = User::query()->findOrFail($taUserId);
        $item = ApprovalItem::query()->where('tenant_id', $tenantId)->findOrFail($approvalItemId);

        // Over-balance settlement amount in input must throw InvalidArgumentException
        expect(static fn () => $handler->handleArVerification($item, 'APPROVED', $taUser, [
            'settlement' => ['amount' => 999999, 'cash_bank_account_id' => $bankAId],
        ], '127.0.0.1'))->toThrow(InvalidArgumentException::class);

        // Transition invoice to VOIDED before TA approval -> must throw InvalidArgumentException
        $adminDb->table('sales_invoices')->where('id', $issuedInvId)->update(['status' => 'VOIDED']);

        expect(static fn () => $handler->handleArVerification($item, 'APPROVED', $taUser, [
            'settlement' => ['amount' => 150000, 'cash_bank_account_id' => $bankAId],
        ], '127.0.0.1'))->toThrow(InvalidArgumentException::class);

        // --- B-21: VerifyArAction::verify() locks SalesInvoice and rejects stale concurrent balance/status ---
        $verifyAction = app(VerifyArAction::class);
        $tenant = Tenant::query()->findOrFail($tenantId);
        $branch = Branch::query()->findOrFail($branchAId);

        // Load two stale handles to the same ISSUED invoice (simulating two concurrent requests)
        $staleInv1 = SalesInvoice::query()->findOrFail($staleVerifyInvId);
        $staleInv2 = SalesInvoice::query()->findOrFail($staleVerifyInvId);

        // First verification settles 300k of 400k (leaving 100k open)
        $first = $verifyAction->verify($tenant, $branch, $taUser, $staleInv1, [
            'amount' => 300000,
            'cash_bank_account_id' => $bankAId,
            'transfer_reference' => 'TRF-LOCK-1',
        ], '127.0.0.1');
        expect($first['ok'])->toBeTrue();

        // Second verification uses staleInv2 (which still thinks open balance is 400k) and tries to pay 300k
        $second = $verifyAction->verify($tenant, $branch, $taUser, $staleInv2, [
            'amount' => 300000,
            'cash_bank_account_id' => $bankAId,
            'transfer_reference' => 'TRF-LOCK-2',
        ], '127.0.0.1');
        expect($second['ok'])->toBeFalse()
            ->and($second['error'])->toBe('INVALID_AR_AMOUNT');

        // Balance and AR_RECEIPT journal count must reflect only the first 300k settlement
        $bankBalance = (float) CashBankAccount::query()->findOrFail($bankAId)->balance;
        $arReceiptCount = DB::table('journal_entries')
            ->where('tenant_id', $tenantId)
            ->where('source_type', 'AR_RECEIPT')
            ->where('source_id', $staleVerifyInvId)
            ->count();

        expect($bankBalance)->toBe(300000.0)
            ->and($arReceiptCount)->toBe(1);

        // --- B-22: ManageCreditNoteAction::receiveReturn() locks CreditNote and blocks duplicate receipt ---
        $cnAction = app(ManageCreditNoteAction::class);

        // Load two stale handles to the same APPROVED CreditNote (simulating concurrent receipt requests)
        $staleCn1 = CreditNote::query()->findOrFail($cnId);
        $staleCn2 = CreditNote::query()->findOrFail($cnId);

        $firstCn = $cnAction->receiveReturn($tenant, $branch, $taUser, $staleCn1, '127.0.0.1');
        expect($firstCn['ok'])->toBeTrue();

        // Second call uses staleCn2 (still has return_received_at === null in PHP memory)
        $secondCn = $cnAction->receiveReturn($tenant, $branch, $taUser, $staleCn2, '127.0.0.1');
        expect($secondCn['ok'])->toBeFalse()
            ->and($secondCn['error'])->toBe('CN_RETURN_ALREADY_RECEIVED');

        // Stock must be 10 + 2 = 12 (not 14) and only 1 CREDIT_NOTE_RETURN journal posted
        $onHand = (float) DB::table('branch_product_stocks')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchAId)
            ->where('product_id', $productId)
            ->value('on_hand_qty');

        $returnJeCount = DB::table('journal_entries')
            ->where('tenant_id', $tenantId)
            ->where('source_type', 'CREDIT_NOTE_RETURN')
            ->where('source_id', $cnId)
            ->count();

        expect($onHand)->toBe(12.0)
            ->and($returnJeCount)->toBe(1);

        // --- B-23: GlTreasuryApprovalOutcomeHandler defaults payment_date in workspace timezone ---
        $adminDb->table('branches')->where('id', $branchAId)->update(['timezone' => 'Asia/Makassar']);

        $utcMoment = Carbon::now('UTC')->startOfMonth()->addDays(7)->setTime(17, 30, 0);
        $expectedWitaDate = $utcMoment->copy()->timezone('Asia/Makassar')->toDateString();

        Carbon::setTestNow($utcMoment);
        try {
            $tzItem = new ApprovalItem([
                'tenant_id' => $tenantId,
                'subject_type' => 'AR_VERIFICATION',
                'subject_id' => $staleVerifyInvId,
                'action_payload' => [
                    'amount' => 100000,
                    'cash_bank_account_id' => $bankAId,
                    'transfer_reference' => 'TRF-W210A-TZ',
                ],
            ]);

            $handled = DB::transaction(
                static fn (): bool => $handler->handleArVerification($tzItem, 'APPROVED', $taUser, [], '127.0.0.1'),
            );

            expect($handled)->toBeTrue();
        } finally {
            Carbon::setTestNow();
        }

        $postedDate = DB::table('journal_entries')
            ->where('tenant_id', $tenantId)
            ->where('source_type', 'AR_RECEIPT')
            ->where('source_id', $staleVerifyInvId)
            ->where('description', 'like', '%TRF-W210A-TZ%')
            ->value('posting_date');

        expect($postedDate)->toBe($expectedWitaDate);

        // --- W2.10b (B-23): VerifyArAction::verify() & requestEscalatedVerification() default payment_date in workspace timezone ---
        $w210bInvId = Uuid::v7()->toRfc4122();
        $adminDb->table('sales_invoices')->insert([
            'id' => $w210bInvId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'customer_id' => $customerId,
            'invoice_number' => 'INV-ARCN-W210B',
            'due_date' => now()->addDays(30)->toDateString(),
            'status' => 'ISSUED',
            'total_amount' => '200000.0000',
            'paid_amount' => '0.0000',
            'credited_amount' => '0.0000',
            'created_by' => $makerUserId,
            'created_at' => now(),
        ]);

        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
        $bmUser = User::query()->where('tenant_id', $tenantId)->where('email', $bmEmail)->firstOrFail();
        $w210bBranch = Branch::query()->findOrFail($branchAId);
        $w210bInv = SalesInvoice::query()->findOrFail($w210bInvId);
        $boundaryUtc = Carbon::now('UTC')->startOfMonth()->addDays(7)->setTime(16, 30, 0);
        $expectedBoundaryWita = $boundaryUtc->copy()->timezone('Asia/Makassar')->toDateString();

        Carbon::setTestNow($boundaryUtc);
        try {
            $verifiedRes = $verifyAction->verify($tenant, $w210bBranch, $taUser, $w210bInv, [
                'amount' => 100000,
                'cash_bank_account_id' => $bankAId,
                'transfer_reference' => 'TRF-W210B-VERIFY',
            ], '127.0.0.1');
            expect($verifiedRes['ok'])->toBeTrue();

            $escalatedRes = $verifyAction->requestEscalatedVerification($tenant, $w210bBranch, $bmUser, $w210bInv->fresh(), [
                'amount' => 100000,
                'cash_bank_account_id' => $bankAId,
                'transfer_reference' => 'TRF-W210B-ESCALATE',
            ], '127.0.0.1');
            expect($escalatedRes['ok'])->toBeTrue()
                ->and($escalatedRes['approval_item']->action_payload['payment_date'] ?? null)->toBe($expectedBoundaryWita);
        } finally {
            Carbon::setTestNow();
        }

        $verifyPostedDate = DB::table('journal_entries')
            ->where('tenant_id', $tenantId)
            ->where('source_type', 'AR_RECEIPT')
            ->where('source_id', $w210bInvId)
            ->where('description', 'like', '%TRF-W210B-VERIFY%')
            ->value('posting_date');

        expect($verifyPostedDate)->toBe($expectedBoundaryWita);
    });
});
