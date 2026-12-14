<?php

declare(strict_types=1);

use App\Http\Requests\Sales\StoreCreditNoteRequest;
use App\Http\Requests\Sales\StoreSalesInvoiceRequest;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\Role;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

function setupW26aTenant(): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-w26a-{$run}@japra-test.id";

    $signup = test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT W26a Parity Test {$run}",
            'full_name' => 'Admin W26a',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'w26a-'.substr($tenantId, 0, 6);

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT W26a Parity Test {$run}",
            'display_name' => "PT W26a Parity Test {$run}",
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertOk();

    $step2 = test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
            'unit_type' => 'RETAIL',
        ])
        ->assertOk();
    $businessUnitId = (string) $step2->json('business_unit.id');

    $step3 = test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])
        ->assertOk();
    $branchAId = (string) $step3->json('branch.id');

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
            'sku' => 'SKU-W26A-01',
            'name' => 'Produk W26a',
            'base_uom' => 'PCS',
            'default_sell_price' => 100000,
        ]);
    $productRes->assertCreated();
    $productId = (string) $productRes->json('data.id');

    $customerRes = test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-W26A',
            'name' => 'PT Customer W26a',
            'pic_name' => 'Budi W26a',
            'phone_number' => '081234567890',
            'contact_email' => "cust-w26a-{$run}@japra-test.id",
            'payment_terms_days' => 30,
            'credit_limit' => 10000000,
        ]);
    $customerRes->assertCreated();
    $customerId = (string) $customerRes->json('data.id');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);

    $branchB = Branch::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $businessUnitId,
        'code' => 'BDG-02',
        'name' => 'Cabang Bandung',
        'timezone' => 'Asia/Jakarta',
        'is_active' => true,
    ]);

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

    return [
        'run' => $run,
        'tenant_id' => $tenantId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchB->id,
        'product_id' => $productId,
        'customer_id' => $customerId,
    ];
}

function createW26aUser(string $tenantId, string $branchId, string $email, string $roleCode): User
{
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);

    $user = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => ucfirst(strtolower($roleCode)).' User',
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

function loginW26aUser(string $email): void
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

test('StoreSalesInvoiceRequest and StoreCreditNoteRequest enforce max:100 on lines (B-24)', function (): void {
    $tooManyLines = array_fill(0, 101, [
        'description' => 'Bulk line item',
        'return_condition' => 'PRICE_ADJUSTMENT',
        'qty' => 1,
        'unit_price' => 1000,
    ]);

    $invoiceValidator = Validator::make([
        'customer_id' => Uuid::v7()->toRfc4122(),
        'due_date' => '2026-12-31',
        'lines' => $tooManyLines,
    ], (new StoreSalesInvoiceRequest)->rules());

    expect($invoiceValidator->fails())->toBeTrue();
    expect($invoiceValidator->errors()->has('lines'))->toBeTrue();

    $cnValidator = Validator::make([
        'sales_invoice_id' => Uuid::v7()->toRfc4122(),
        'reason' => 'Bulk adjustment',
        'lines' => $tooManyLines,
    ], (new StoreCreditNoteRequest)->rules());

    expect($cnValidator->fails())->toBeTrue();
    expect($cnValidator->errors()->has('lines'))->toBeTrue();
});

describe('PostgreSQL RLS integration', function (): void {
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

    test('ar-reference-context isolates recent references and matches to invoice branch (S-10)', function (): void {
        $ctx = setupW26aTenant();
        $accAEmail = "acc-a-{$ctx['run']}@japra-test.id";
        $accA = createW26aUser($ctx['tenant_id'], $ctx['branch_a_id'], $accAEmail, 'ACCOUNTANT');

        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);

        $invA1 = SalesInvoice::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $ctx['branch_a_id'],
            'customer_id' => $ctx['customer_id'],
            'invoice_number' => 'INV-JKT-0001',
            'status' => 'ISSUED',
            'total_amount' => '100000.0000',
            'paid_amount' => '0.0000',
            'credited_amount' => '0.0000',
            'due_date' => '2026-12-31',
            'created_by' => $accA->id,
            'is_sample_data' => false,
        ]);

        SalesInvoice::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $ctx['branch_a_id'],
            'customer_id' => $ctx['customer_id'],
            'invoice_number' => 'INV-JKT-0002',
            'status' => 'PAID',
            'total_amount' => '150000.0000',
            'paid_amount' => '150000.0000',
            'credited_amount' => '0.0000',
            'due_date' => '2026-12-20',
            'ar_payment_reference' => 'TRF-SHARED-001',
            'ar_verified_at' => now(),
            'created_by' => $accA->id,
            'is_sample_data' => false,
        ]);

        SalesInvoice::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $ctx['branch_b_id'],
            'customer_id' => $ctx['customer_id'],
            'invoice_number' => 'INV-BDG-SECRET',
            'status' => 'PAID',
            'total_amount' => '999000.0000',
            'paid_amount' => '999000.0000',
            'credited_amount' => '0.0000',
            'due_date' => '2026-12-20',
            'ar_payment_reference' => 'TRF-SHARED-001',
            'ar_verified_at' => now(),
            'created_by' => $accA->id,
            'is_sample_data' => false,
        ]);

        SalesInvoice::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $ctx['branch_b_id'],
            'customer_id' => $ctx['customer_id'],
            'invoice_number' => 'INV-BDG-ONLY',
            'status' => 'PAID',
            'total_amount' => '555000.0000',
            'paid_amount' => '555000.0000',
            'credited_amount' => '0.0000',
            'due_date' => '2026-12-20',
            'ar_payment_reference' => 'TRF-BDG-ONLY',
            'ar_verified_at' => now(),
            'created_by' => $accA->id,
            'is_sample_data' => false,
        ]);

        loginW26aUser($accAEmail);

        $res = test()->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/invoices/{$invA1->id}/ar-reference-context?reference=TRF-SHARED-001&include_recent=1");

        $res->assertOk();
        $matches = $res->json('data.reference_matches');
        $recent = $res->json('data.recent_customer_references');

        expect($matches)->toHaveCount(1);
        expect($matches[0]['invoice_number'])->toBe('INV-JKT-0002');
        expect(collect($recent)->pluck('reference')->all())->toBe(['TRF-SHARED-001']);
        expect($recent[0]['invoice_numbers'])->toBe(['INV-JKT-0002']);
        expect((float) $recent[0]['total_paid'])->toBe(150000.0);
    });

    test('invoice and credit note creation reject invalid delivery_order_id and unknown product_id with 422 (B-24)', function (): void {
        $ctx = setupW26aTenant();
        $accEmail = "acc-b24-{$ctx['run']}@japra-test.id";
        $salesEmail = "sales-b24-{$ctx['run']}@japra-test.id";
        createW26aUser($ctx['tenant_id'], $ctx['branch_a_id'], $accEmail, 'ACCOUNTANT');
        createW26aUser($ctx['tenant_id'], $ctx['branch_a_id'], $salesEmail, 'SALES_STAFF');

        loginW26aUser($accEmail);

        // Invalid delivery_order_id -> 422
        test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_a_id'],
            'customer_id' => $ctx['customer_id'],
            'delivery_order_id' => Uuid::v7()->toRfc4122(),
            'due_date' => '2026-12-31',
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'description' => 'Manual line',
                'qty' => 1,
                'unit_price' => 100000,
                'tax_rate' => 0.11,
            ]],
        ])->assertStatus(422)
            ->assertJsonPath('error', 'INVALID_DELIVERY_ORDER');

        // Unknown product_id on manual invoice -> 422 (not 500 FK error)
        test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_a_id'],
            'customer_id' => $ctx['customer_id'],
            'due_date' => '2026-12-31',
            'lines' => [[
                'product_id' => Uuid::v7()->toRfc4122(),
                'description' => 'Bogus product line',
                'qty' => 1,
                'unit_price' => 100000,
                'tax_rate' => 0.11,
            ]],
        ])->assertStatus(422)
            ->assertJsonPath('error', 'INVALID_PRODUCT');

        // Valid invoice creation returns consistent serialized payload (B-26)
        $validInv = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_a_id'],
            'customer_id' => $ctx['customer_id'],
            'due_date' => '2026-12-31',
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'description' => 'Valid line',
                'qty' => 1,
                'unit_price' => 100000,
                'tax_rate' => 0.11,
            ]],
        ]);
        $validInv->assertCreated();
        expect($validInv->json('data.customer_name'))->toBe('PT Customer W26a');
        expect((float) $validInv->json('data.remaining_balance'))->toBe(111000.0);
        $invoiceId = (string) $validInv->json('data.id');

        // Unknown product_id on Credit Note -> 422 (not 500 FK error)
        loginW26aUser($salesEmail);
        test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/credit-notes', [
            'branch_id' => $ctx['branch_a_id'],
            'sales_invoice_id' => $invoiceId,
            'reason' => 'Price correction',
            'lines' => [[
                'product_id' => Uuid::v7()->toRfc4122(),
                'return_condition' => 'PRICE_ADJUSTMENT',
                'qty' => 1,
                'unit_price' => 10000,
                'tax_rate' => 0.11,
            ]],
        ])->assertStatus(422)
            ->assertJsonPath('error', 'INVALID_PRODUCT');
    });

    test('posting Credit Note that settles SO-linked invoice syncs SalesOrder status to PAID (B-25)', function (): void {
        $ctx = setupW26aTenant();
        $salesEmail = "sales-b25-{$ctx['run']}@japra-test.id";
        $bmEmail = "bm-b25-{$ctx['run']}@japra-test.id";
        $accEmail = "acc-b25-{$ctx['run']}@japra-test.id";
        createW26aUser($ctx['tenant_id'], $ctx['branch_a_id'], $salesEmail, 'SALES_STAFF');
        createW26aUser($ctx['tenant_id'], $ctx['branch_a_id'], $bmEmail, 'BRANCH_MANAGER');
        createW26aUser($ctx['tenant_id'], $ctx['branch_a_id'], $accEmail, 'ACCOUNTANT');

        DB::connection('pgsql_super_admin')->table('branch_product_stocks')
            ->where('tenant_id', $ctx['tenant_id'])
            ->where('branch_id', $ctx['branch_a_id'])
            ->where('product_id', $ctx['product_id'])
            ->update([
                'on_hand_qty' => '10.0000',
                'committed_qty' => '0.0000',
                'avg_unit_cost' => '50000.0000',
                'updated_at' => now(),
            ]);

        // 1. Sales Staff creates and submits CASH Sales Order (auto-confirmed)
        loginW26aUser($salesEmail);
        $soRes = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/orders', [
            'branch_id' => $ctx['branch_a_id'],
            'customer_id' => $ctx['customer_id'],
            'payment_mode' => 'CASH',
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'ordered_qty' => 1,
                'unit_price' => 100000,
                'discount_amount' => 0,
                'tax_rate' => 0.11,
            ]],
        ])->assertCreated();
        $soId = (string) $soRes->json('data.id');

        test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson("https://app.japra.com/api/sales/orders/{$soId}/submit", [])->assertOk();

        // 2. Accountant creates & issues invoice from SO -> SO becomes INVOICED
        loginW26aUser($accEmail);
        $invRes = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_a_id'],
            'sales_order_id' => $soId,
            'due_date' => '2026-12-31',
        ])->assertCreated();
        $invoiceId = (string) $invRes->json('data.id');

        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
        expect(SalesOrder::query()->findOrFail($soId)->status)->toBe('INVOICED');

        // 3. Sales Staff creates & submits full PRICE_ADJUSTMENT Credit Note
        loginW26aUser($salesEmail);
        $cnRes = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/credit-notes', [
            'branch_id' => $ctx['branch_a_id'],
            'sales_invoice_id' => $invoiceId,
            'reason' => 'Full price adjustment settlement',
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'return_condition' => 'PRICE_ADJUSTMENT',
                'qty' => 1,
                'unit_price' => 100000,
                'tax_rate' => 0.11,
            ]],
        ])->assertCreated();
        expect($cnRes->json('data.invoice_number'))->not->toBeNull();
        $cnId = (string) $cnRes->json('data.id');

        $submitRes = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson("https://app.japra.com/api/sales/credit-notes/{$cnId}/submit", [])->assertOk();
        $approvalId = (string) $submitRes->json('approval_item_id');

        // 4. Branch Manager approves CN
        loginW26aUser($bmEmail);
        test()->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", [
                'version' => 1,
                'decision_note' => 'Approved full price adjustment',
            ])->assertOk();

        // 5. Accountant posts CN reversal -> Invoice & linked SO both transition to PAID
        loginW26aUser($accEmail);
        $postRes = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson("https://app.japra.com/api/sales/credit-notes/{$cnId}/post", [])->assertOk();
        expect($postRes->json('data.status'))->toBe('POSTED');

        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
        expect(SalesInvoice::query()->findOrFail($invoiceId)->status)->toBe('PAID');
        expect(SalesOrder::query()->findOrFail($soId)->status)->toBe('PAID');
        expect(CreditNote::query()->findOrFail($cnId)->status)->toBe('POSTED');
    });

    test('RBAC parity on invoice PDF & CN index, duplicate channel connection returns 409, and channel orders paginate (B-26)', function (): void {
        $ctx = setupW26aTenant();
        $salesEmail = "sales-b26-{$ctx['run']}@japra-test.id";
        $accEmail = "acc-b26-{$ctx['run']}@japra-test.id";
        $bmEmail = "bm-b26-{$ctx['run']}@japra-test.id";
        createW26aUser($ctx['tenant_id'], $ctx['branch_a_id'], $salesEmail, 'SALES_STAFF');
        createW26aUser($ctx['tenant_id'], $ctx['branch_a_id'], $accEmail, 'ACCOUNTANT');
        createW26aUser($ctx['tenant_id'], $ctx['branch_a_id'], $bmEmail, 'BRANCH_MANAGER');

        // Accountant creates an invoice
        loginW26aUser($accEmail);
        $invRes = test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_a_id'],
            'customer_id' => $ctx['customer_id'],
            'due_date' => '2026-12-31',
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'description' => 'PDF test item',
                'qty' => 1,
                'unit_price' => 50000,
                'tax_rate' => 0.11,
            ]],
        ])->assertCreated();
        $invoiceId = (string) $invRes->json('data.id');

        // Sales Staff can download Invoice PDF (has sales.view / sales.create_order)
        loginW26aUser($salesEmail);
        test()->withHeaders(['Host' => 'app.japra.com'])
            ->get("https://app.japra.com/api/sales/invoices/{$invoiceId}/pdf")
            ->assertOk()
            ->assertHeader('content-type', 'application/pdf');

        // Finance-only user (custom role with only finance.view) can list Credit Notes
        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
        $finRole = Role::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $ctx['tenant_id'],
            'code' => 'FIN_VIEWER_W26A',
            'name' => 'Finance Viewer W26a',
            'is_built_in' => false,
        ]);
        $finViewPermId = DB::table('permissions')->where('code', 'finance.view')->value('id');
        $finRole->permissions()->attach($finViewPermId);
        $finEmail = "fin-viewer-{$ctx['run']}@japra-test.id";
        createW26aUser($ctx['tenant_id'], $ctx['branch_a_id'], $finEmail, 'FIN_VIEWER_W26A');

        loginW26aUser($finEmail);
        test()->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/sales/credit-notes')
            ->assertOk();

        // Channel duplicate connection returns 409 Conflict instead of 500, and orders endpoint returns pagination meta
        loginW26aUser($bmEmail);
        $connPayload = [
            'branch_id' => $ctx['branch_a_id'],
            'provider' => 'SHOPEE',
            'external_shop_id' => 'SHOP-W26A-DUP',
            'shop_name' => 'Japra Official Store',
            'access_token' => 'secret-access-token-123',
        ];

        test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/channels/connections', $connPayload)
            ->assertCreated();

        test()->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/channels/connections', $connPayload)
            ->assertStatus(409)
            ->assertJsonPath('error', 'CHANNEL_CONNECTION_ALREADY_EXISTS');

        test()->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/channels/orders?page=1&per_page=10')
            ->assertOk()
            ->assertJsonStructure([
                'orders',
                'meta' => ['current_page', 'per_page', 'total', 'last_page'],
            ])
            ->assertJsonPath('meta.current_page', 1)
            ->assertJsonPath('meta.per_page', 10);
    });
});
