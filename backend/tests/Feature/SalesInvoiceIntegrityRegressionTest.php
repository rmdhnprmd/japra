<?php

declare(strict_types=1);

use App\Http\Requests\Sales\StoreSalesInvoiceRequest;
use App\Models\BranchProductStock;
use App\Models\Role;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

function setupB24IntegrityTenant(): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-b24-{$run}@japra-test.id";

    $signup = test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT B24 Integrity {$run}",
            'full_name' => 'Admin B24',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();

    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'b24-'.substr($tenantId, 0, 6);

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT B24 Integrity {$run}",
            'display_name' => "PT B24 Integrity {$run}",
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertOk();

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
            'unit_type' => 'RETAIL',
        ])
        ->assertOk();

    $step3 = test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])
        ->assertOk();
    $branchId = (string) $step3->json('branch.id');

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'SALES_CHANNELS'],
            'active_roles' => ['BRANCH_MANAGER', 'SALES_STAFF', 'ACCOUNTANT', 'WAREHOUSE_STAFF'],
        ])
        ->assertOk();

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', [
            'preset' => 'MODERATE',
        ])
        ->assertOk();

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-6', [
            'members' => [],
        ])
        ->assertOk();

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch', [])
        ->assertOk();

    $productRes = test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-B24-01',
            'name' => 'Produk B24 Integrity',
            'base_uom' => 'PCS',
            'default_sell_price' => 100,
        ]);
    $productRes->assertCreated();
    $productId = (string) $productRes->json('data.id');

    $customerRes = test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-B24',
            'name' => 'PT Customer B24',
            'pic_name' => 'Budi B24',
            'phone_number' => '081234567890',
            'contact_email' => "cust-b24-{$run}@japra-test.id",
            'payment_terms_days' => 30,
            'credit_limit' => 10000000,
        ]);
    $customerRes->assertCreated();
    $customerId = (string) $customerRes->json('data.id');

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);

    BranchProductStock::query()->updateOrCreate(
        [
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'product_id' => $productId,
        ],
        [
            'id' => Uuid::v7()->toRfc4122(),
            'on_hand_qty' => '100.0000',
            'committed_qty' => '0.0000',
            'in_transit_qty' => '0.0000',
            'avg_unit_cost' => '50.0000',
        ],
    );

    return [
        'run' => $run,
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'product_id' => $productId,
        'customer_id' => $customerId,
    ];
}

function createB24User(string $tenantId, string $branchId, string $email, string $roleCode): User
{
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);

    $user = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => ucfirst(strtolower($roleCode)).' B24',
        'email' => $email,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
    ]);

    $role = Role::query()
        ->where('tenant_id', $tenantId)
        ->where('code', $roleCode)
        ->firstOrFail();

    $user->roles()->attach($role->id, ['tenant_id' => $tenantId]);

    return $user;
}

function loginB24User(string $email): void
{
    test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout', []);

    $login = test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ]);
    $login->assertOk();

    if ($login->json('handoff_code')) {
        test()->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
                'handoff_code' => $login->json('handoff_code'),
            ])
            ->assertOk();
    }
}

test('StoreSalesInvoiceRequest prohibits manual lines when sales_order_id is provided (B-24)', function (): void {
    $rules = (new StoreSalesInvoiceRequest)->rules();

    $rejected = Validator::make([
        'sales_order_id' => Uuid::v7()->toRfc4122(),
        'due_date' => '2026-12-31',
        'lines' => [[
            'description' => 'Tampered line',
            'qty' => 1,
            'unit_price' => 1,
            'tax_rate' => 0,
        ]],
    ], $rules);
    expect($rejected->fails())->toBeTrue();
    expect($rejected->errors()->has('lines'))->toBeTrue();

    $soOnly = Validator::make([
        'sales_order_id' => Uuid::v7()->toRfc4122(),
        'due_date' => '2026-12-31',
    ], $rules);
    expect($soOnly->fails())->toBeFalse();

    $soWithNullLines = Validator::make([
        'sales_order_id' => Uuid::v7()->toRfc4122(),
        'due_date' => '2026-12-31',
        'lines' => null,
    ], $rules);
    expect($soWithNullLines->fails())->toBeFalse();

    $manualInvoice = Validator::make([
        'customer_id' => Uuid::v7()->toRfc4122(),
        'due_date' => '2026-12-31',
        'lines' => [[
            'description' => 'Manual line',
            'qty' => 1,
            'unit_price' => 100000,
            'tax_rate' => 0.11,
        ]],
    ], $rules);
    expect($manualInvoice->fails())->toBeFalse();
});

describe('PostgreSQL RLS integration (B-24)', function (): void {
    beforeEach(function (): void {
        if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
            $this->markTestSkipped('PostgreSQL RLS test database is not available.');
        }

        Artisan::call('migrate:fresh', [
            '--database' => 'pgsql_migrator',
            '--force' => true,
        ]);
        Cache::flush();
    });

    test('LedgerPostingService rejects 0.0001 unbalanced journal entries before hitting DB trigger (B-24)', function (): void {
        $ctx = setupB24IntegrityTenant();
        $acc = createB24User($ctx['tenant_id'], $ctx['branch_id'], "acc-ledger-{$ctx['run']}@japra-test.id", 'ACCOUNTANT');

        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);

        expect(fn () => app(LedgerPostingService::class)->post(
            tenantId: $ctx['tenant_id'],
            branchId: $ctx['branch_id'],
            actorId: $acc->id,
            sourceType: 'SALES_INVOICE',
            sourceId: Uuid::v7()->toRfc4122(),
            description: '0.0001 unbalanced test',
            lines: [
                ['coa_code' => SystemCoaCatalog::AR, 'debit' => 200.0000, 'memo' => 'AR'],
                ['coa_code' => SystemCoaCatalog::SALES_REVENUE, 'credit' => 200.0001, 'memo' => 'Revenue'],
            ],
        ))->toThrow(InvalidArgumentException::class, 'Unbalanced journal entry: debit 200.0000 != credit 200.0001.');
    });

    test('blocks manual lines on SO invoice, prevents duplicate active draft/issued SO invoices, and issues discounted 0%-tax and taxed SO drafts with exact-zero JE balance (B-24)', function (): void {
        $ctx = setupB24IntegrityTenant();
        $salesEmail = "sales-b24-{$ctx['run']}@japra-test.id";
        $bmEmail = "bm-b24-{$ctx['run']}@japra-test.id";
        $accEmail = "acc-b24-{$ctx['run']}@japra-test.id";

        createB24User($ctx['tenant_id'], $ctx['branch_id'], $salesEmail, 'SALES_STAFF');
        createB24User($ctx['tenant_id'], $ctx['branch_id'], $bmEmail, 'BRANCH_MANAGER');
        createB24User($ctx['tenant_id'], $ctx['branch_id'], $accEmail, 'ACCOUNTANT');

        // 1. Create & approve CASH SO with discounted 0%-tax line (3 * 100 - 100 = 200.0000 -> effectiveUnitPrice 66.6667 * 3 = 200.0001)
        loginB24User($salesEmail);
        $soZeroTaxRes = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/orders', [
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $ctx['customer_id'],
            'payment_terms_type' => 'CASH',
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'ordered_qty' => 3,
                'unit_price' => 100,
                'discount_amount' => 100,
                'tax_rate' => 0,
            ]],
        ]);
        $soZeroTaxRes->assertCreated();
        $soZeroTaxId = (string) $soZeroTaxRes->json('data.id');

        $soZeroSub = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson("https://app.japra.com/api/sales/orders/{$soZeroTaxId}/submit");
        $soZeroSub->assertOk()->assertJsonPath('data.status', 'PENDING_APPROVAL');
        $soZeroApprovalId = (string) $soZeroSub->json('approval_item_id');

        loginB24User($bmEmail);
        test()->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/approvals/{$soZeroApprovalId}/approve", [
                'version' => 1,
                'decision_notes' => 'Approve zero-tax discounted SO for B-24',
            ])
            ->assertOk();

        // 2. Manual lines together with sales_order_id must fail validation (422 on lines)
        loginB24User($accEmail);
        test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_id'],
            'sales_order_id' => $soZeroTaxId,
            'due_date' => now()->addDays(14)->toDateString(),
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'description' => 'Bypassed manual line',
                'qty' => 1,
                'unit_price' => 1,
                'tax_rate' => 0,
            ]],
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['lines']);

        // 3. Create Draft invoice from SO -> 201 DRAFT
        $draft1Res = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_id'],
            'sales_order_id' => $soZeroTaxId,
            'due_date' => now()->addDays(14)->toDateString(),
            'save_as_draft' => true,
        ]);
        $draft1Res->assertCreated()->assertJsonPath('data.status', 'DRAFT');
        $draft1Id = (string) $draft1Res->json('data.id');

        // 4. Duplicate Draft and direct Issued invoice for same SO -> 422 SO_INVOICE_ALREADY_EXISTS
        test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_id'],
            'sales_order_id' => $soZeroTaxId,
            'due_date' => now()->addDays(14)->toDateString(),
            'save_as_draft' => true,
        ])->assertStatus(422)
            ->assertJsonPath('error', 'SO_INVOICE_ALREADY_EXISTS');

        test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_id'],
            'sales_order_id' => $soZeroTaxId,
            'due_date' => now()->addDays(14)->toDateString(),
        ])->assertStatus(422)
            ->assertJsonPath('error', 'SO_INVOICE_ALREADY_EXISTS');

        // 5. Void Draft 1 -> replacement Draft 2 succeeds -> Issue Draft 2 succeeds with exact balanced JE (no 500 trigger crash)
        test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson("https://app.japra.com/api/sales/invoices/{$draft1Id}/cancel")
            ->assertOk()
            ->assertJsonPath('data.status', 'VOIDED');

        $draft2Res = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_id'],
            'sales_order_id' => $soZeroTaxId,
            'due_date' => now()->addDays(14)->toDateString(),
            'save_as_draft' => true,
        ]);
        $draft2Res->assertCreated()->assertJsonPath('data.status', 'DRAFT');
        $draft2Id = (string) $draft2Res->json('data.id');

        $issuedZeroRes = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson("https://app.japra.com/api/sales/invoices/{$draft2Id}/issue");
        $issuedZeroRes->assertOk()->assertJsonPath('data.status', 'ISSUED');
        expect((float) $issuedZeroRes->json('data.total_amount'))->toBe(200.0);

        $jeZeroLines = RlsAndSodTestHarness::runAsRole('pgsql_read', $ctx['tenant_id'], function ($conn) use ($draft2Id) {
            return $conn->table('journal_entry_lines as jel')
                ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
                ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
                ->where('je.source_type', 'SALES_INVOICE')
                ->where('je.source_id', $draft2Id)
                ->select('coa.code as coa_code', 'jel.debit', 'jel.credit')
                ->get();
        });

        expect($jeZeroLines)->toHaveCount(2);
        $debitSumZero = round($jeZeroLines->sum(fn (object $l): float => (float) $l->debit), 4);
        $creditSumZero = round($jeZeroLines->sum(fn (object $l): float => (float) $l->credit), 4);
        expect($debitSumZero)->toBe(200.0);
        expect($creditSumZero)->toBe(200.0);
        expect($jeZeroLines->pluck('coa_code')->all())->not->toContain(SystemCoaCatalog::VAT_OUTPUT);

        // 6. Another invoice on now-INVOICED SO fails cleanly with SO_NOT_INVOICABLE
        test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_id'],
            'sales_order_id' => $soZeroTaxId,
            'due_date' => now()->addDays(14)->toDateString(),
        ])->assertStatus(422)
            ->assertJsonPath('error', 'SO_NOT_INVOICABLE');

        // 7. Second SO: discounted taxed line (200.0000 + 22.0000 = 222.0000) -> Draft -> Issue succeeds with exact JE parity
        loginB24User($salesEmail);
        $soTaxedRes = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/orders', [
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $ctx['customer_id'],
            'payment_terms_type' => 'CASH',
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'ordered_qty' => 3,
                'unit_price' => 100,
                'discount_amount' => 100,
                'tax_rate' => 0.11,
            ]],
        ]);
        $soTaxedRes->assertCreated();
        $soTaxedId = (string) $soTaxedRes->json('data.id');

        $soTaxedSub = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson("https://app.japra.com/api/sales/orders/{$soTaxedId}/submit");
        $soTaxedSub->assertOk()->assertJsonPath('data.status', 'PENDING_APPROVAL');

        loginB24User($bmEmail);
        test()->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/approvals/{$soTaxedSub->json('approval_item_id')}/approve", [
                'version' => 1,
                'decision_notes' => 'Approve taxed discounted SO for B-24',
            ])
            ->assertOk();

        loginB24User($accEmail);
        $taxedDraftRes = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_id'],
            'sales_order_id' => $soTaxedId,
            'due_date' => now()->addDays(14)->toDateString(),
            'save_as_draft' => true,
        ]);
        $taxedDraftRes->assertCreated();
        $taxedInvId = (string) $taxedDraftRes->json('data.id');

        $issuedTaxedRes = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson("https://app.japra.com/api/sales/invoices/{$taxedInvId}/issue");
        $issuedTaxedRes->assertOk()->assertJsonPath('data.status', 'ISSUED');
        expect((float) $issuedTaxedRes->json('data.total_amount'))->toBe(222.0);

        $jeTaxedLines = RlsAndSodTestHarness::runAsRole('pgsql_read', $ctx['tenant_id'], function ($conn) use ($taxedInvId) {
            return $conn->table('journal_entry_lines as jel')
                ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
                ->where('je.source_type', 'SALES_INVOICE')
                ->where('je.source_id', $taxedInvId)
                ->select('jel.debit', 'jel.credit')
                ->get();
        });

        expect($jeTaxedLines)->toHaveCount(3);
        expect(round($jeTaxedLines->sum(fn (object $l): float => (float) $l->debit), 4))->toBe(222.0);
        expect(round($jeTaxedLines->sum(fn (object $l): float => (float) $l->credit), 4))->toBe(222.0);
    });
});
