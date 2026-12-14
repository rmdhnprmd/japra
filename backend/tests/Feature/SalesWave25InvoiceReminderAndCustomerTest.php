<?php

declare(strict_types=1);

use App\Actions\Sales\UpsertCustomerAction;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\Customer;
use App\Models\Role;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    Cache::flush();
});

function w25EnsurePostgresReady(mixed $test): void
{
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $test->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
}

/**
 * @return array{tenant_id: string, business_unit_id: string, branch_jkt_id: string, branch_bdg_id: string, admin_email: string}
 */
function w25SetupTenant(mixed $test): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-w25-{$run}@japra-test.id";

    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT W25 Test {$run}",
            'full_name' => 'Admin W25',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'w25-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT W25 Test {$run}",
            'display_name' => "PT W25 Test {$run}",
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertOk();

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
            'unit_type' => 'RETAIL',
        ]);
    $step2->assertOk();
    $buId = (string) $step2->json('business_unit.id');

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'SALES', 'FINANCE', 'HR'],
            'active_roles' => ['BRANCH_MANAGER', 'SALES_STAFF', 'ACCOUNTANT', 'HR_PAYROLL'],
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', [
            'preset' => 'MODERATE',
        ])
        ->assertOk();

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
    $bdgBranch = Branch::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'code' => 'BDG-01',
        'name' => 'Cabang Bandung',
        'timezone' => 'Asia/Jakarta',
        'status' => 'ACTIVE',
        'is_head_office' => false,
    ]);

    return [
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'branch_jkt_id' => (string) $step3->json('branch.id'),
        'branch_bdg_id' => $bdgBranch->id,
        'admin_email' => $adminEmail,
    ];
}

function w25CreateUser(string $tenantId, string $branchId, string $email, string $roleCode, string $fullName): User
{
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
    $role = Role::query()->where('tenant_id', $tenantId)->where('code', $roleCode)->firstOrFail();

    $user = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => $fullName,
        'email' => $email,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);

    $user->roles()->attach($role->id, ['tenant_id' => $tenantId]);

    return $user;
}

function w25Login(mixed $test, string $email): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout', []);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])
        ->assertOk();
}

test('sales invoice endpoints and sales reminder resolver authorize before fetching by UUID (S-02 part 2)', function (): void {
    w25EnsurePostgresReady($this);
    $ctx = w25SetupTenant($this);

    $hrUser = w25CreateUser($ctx['tenant_id'], $ctx['branch_jkt_id'], 'hr-w25@japra-test.id', 'HR_PAYROLL', 'HR User');
    $slsUser = w25CreateUser($ctx['tenant_id'], $ctx['branch_jkt_id'], 'sls-w25@japra-test.id', 'SALES_STAFF', 'Sales User');
    w25CreateUser($ctx['tenant_id'], $ctx['branch_jkt_id'], 'bm-jkt-w25@japra-test.id', 'BRANCH_MANAGER', 'BM Jakarta');
    w25CreateUser($ctx['tenant_id'], $ctx['branch_bdg_id'], 'bm-bdg-w25@japra-test.id', 'BRANCH_MANAGER', 'BM Bandung');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'code' => 'CUST-W25-SEC',
        'name' => 'PT Keamanan Faktur',
        'credit_limit' => 50000000,
        'payment_terms_days' => 30,
        'credit_limit_change_status' => 'NONE',
        'is_sample_data' => false,
    ]);

    $sq = SalesQuotation::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'customer_id' => $customer->id,
        'quotation_number' => 'SQ-W25-SEC-01',
        'valid_until' => now()->addDays(14)->toDateString(),
        'status' => 'SENT',
        'total_amount' => 555000,
        'created_by' => $slsUser->id,
    ]);

    $so = SalesOrder::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'customer_id' => $customer->id,
        'so_number' => 'SO-W25-SEC-01',
        'status' => 'PENDING_APPROVAL',
        'payment_terms_type' => 'CREDIT',
        'total_amount' => 555000,
        'created_by' => $slsUser->id,
    ]);

    $inv = SalesInvoice::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'sales_order_id' => $so->id,
        'customer_id' => $customer->id,
        'invoice_number' => 'INV-W25-SEC-01',
        'invoice_date' => now()->toDateString(),
        'due_date' => now()->addDays(30)->toDateString(),
        'status' => 'ISSUED',
        'subtotal' => 500000,
        'tax_amount' => 55000,
        'total_amount' => 555000,
        'paid_amount' => 0,
        'created_by' => $slsUser->id,
    ]);

    $cn = CreditNote::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'sales_invoice_id' => $inv->id,
        'cn_number' => 'CN-W25-SEC-01',
        'reason' => 'Retur uji W25',
        'status' => 'DRAFT',
        'total_amount' => 111000,
        'created_by' => $slsUser->id,
    ]);

    $missingId = Uuid::v7()->toRfc4122();
    $dummyAccountId = Uuid::v7()->toRfc4122();

    // 1. STRICT Tenant Admin: cross-branch read 200, mutations blocked 403 pre-fetch
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$inv->id}")
        ->assertOk();

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/invoices/{$missingId}/issue")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'STRICT_TA_CREATE_BLOCKED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/invoices/{$missingId}/cancel")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'STRICT_TA_CREATE_BLOCKED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/invoices/{$missingId}/verify-ar", [
            'cash_bank_account_id' => $dummyAccountId,
            'transfer_reference' => 'TRF-STRICT-01',
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'STRICT_TA_CREATE_BLOCKED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/invoices/{$missingId}/request-ar-verification", [])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'STRICT_TA_CREATE_BLOCKED');

    // 2. Unauthorized role (HR_PAYROLL): 403 before 404 on both real and non-existent UUIDs
    w25Login($this, $hrUser->email);

    foreach ([$inv->id, $missingId] as $targetInvoiceId) {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/invoices/{$targetInvoiceId}")
            ->assertStatus(403)
            ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->get("https://app.japra.com/api/sales/invoices/{$targetInvoiceId}/pdf")
            ->assertStatus(403)
            ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/invoices/{$targetInvoiceId}/ar-reference-context")
            ->assertStatus(403)
            ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/sales/invoices/{$targetInvoiceId}/issue")
            ->assertStatus(403)
            ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/sales/invoices/{$targetInvoiceId}/cancel")
            ->assertStatus(403)
            ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/sales/invoices/{$targetInvoiceId}/verify-ar", [
                'cash_bank_account_id' => $dummyAccountId,
                'transfer_reference' => 'TRF-HR-01',
            ])
            ->assertStatus(403)
            ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/sales/invoices/{$targetInvoiceId}/request-ar-verification", [])
            ->assertStatus(403)
            ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');
    }

    foreach ([
        ['SALES_QUOTATION', $sq->id, 'quotation'],
        ['SALES_QUOTATION', $missingId, 'quotation'],
        ['SALES_ORDER', $so->id, 'so'],
        ['SALES_ORDER', $missingId, 'so'],
        ['SALES_INVOICE', $inv->id, 'ar_settlement'],
        ['SALES_INVOICE', $missingId, 'ar_settlement'],
        ['CREDIT_NOTE', $cn->id, 'cn_approval'],
        ['CREDIT_NOTE', $missingId, 'cn_approval'],
    ] as [$docType, $docId, $stageKey]) {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/documents/reminders', [
                'document_type' => $docType,
                'document_id' => $docId,
                'stage_key' => $stageKey,
            ])
            ->assertStatus(403)
            ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');
    }

    // 3. Cross-branch isolation (BM-BDG querying JKT invoices/reminders -> uniform 404; explicit JKT branch_id -> 403)
    w25Login($this, 'bm-bdg-w25@japra-test.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$inv->id}")
        ->assertStatus(404)
        ->assertJsonPath('error', 'INVOICE_NOT_FOUND');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/sales/invoices/{$inv->id}/pdf")
        ->assertStatus(404)
        ->assertJsonPath('error', 'INVOICE_NOT_FOUND');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$inv->id}/ar-reference-context")
        ->assertStatus(404)
        ->assertJsonPath('error', 'INVOICE_NOT_FOUND');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$inv->id}?branch_id={$ctx['branch_jkt_id']}")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'BRANCH_CONTEXT_MISMATCH');

    foreach ([
        ['SALES_QUOTATION', $sq->id, 'quotation'],
        ['SALES_QUOTATION', $missingId, 'quotation'],
        ['SALES_ORDER', $so->id, 'so'],
        ['SALES_ORDER', $missingId, 'so'],
        ['SALES_INVOICE', $inv->id, 'ar_settlement'],
        ['SALES_INVOICE', $missingId, 'ar_settlement'],
        ['CREDIT_NOTE', $cn->id, 'cn_approval'],
        ['CREDIT_NOTE', $missingId, 'cn_approval'],
    ] as [$docType, $docId, $stageKey]) {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/documents/reminders', [
                'document_type' => $docType,
                'document_id' => $docId,
                'stage_key' => $stageKey,
            ])
            ->assertStatus(404)
            ->assertJsonPath('error', 'DOCUMENT_NOT_FOUND');
    }
});

test('sales invoice index escapes SQL LIKE wildcards (O-01 part 3)', function (): void {
    w25EnsurePostgresReady($this);
    $ctx = w25SetupTenant($this);
    $slsUser = w25CreateUser($ctx['tenant_id'], $ctx['branch_jkt_id'], 'sls-like-w25@japra-test.id', 'SALES_STAFF', 'Sales Like');
    w25CreateUser($ctx['tenant_id'], $ctx['branch_jkt_id'], 'bm-like-w25@japra-test.id', 'BRANCH_MANAGER', 'BM Like');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'code' => 'CUST-W25-LIKE',
        'name' => 'PT Uji Search',
        'credit_limit' => 25000000,
        'payment_terms_days' => 30,
        'credit_limit_change_status' => 'NONE',
        'is_sample_data' => false,
    ]);

    $so = SalesOrder::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'customer_id' => $customer->id,
        'so_number' => 'SO-W25-LIKE',
        'status' => 'CONFIRMED',
        'payment_terms_type' => 'CREDIT',
        'total_amount' => 111000,
        'created_by' => $slsUser->id,
    ]);

    SalesInvoice::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'sales_order_id' => $so->id,
        'customer_id' => $customer->id,
        'invoice_number' => 'INV-W25-PCT',
        'invoice_date' => now()->toDateString(),
        'due_date' => now()->addDays(30)->toDateString(),
        'status' => 'ISSUED',
        'notes' => 'Promo khusus 50%_paket',
        'subtotal' => 100000,
        'tax_amount' => 11000,
        'total_amount' => 111000,
        'paid_amount' => 0,
        'created_by' => $slsUser->id,
    ]);

    SalesInvoice::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'sales_order_id' => $so->id,
        'customer_id' => $customer->id,
        'invoice_number' => 'INV-W25-DECOY',
        'invoice_date' => now()->toDateString(),
        'due_date' => now()->addDays(30)->toDateString(),
        'status' => 'ISSUED',
        'notes' => 'Promo khusus 5099Xpaket',
        'subtotal' => 100000,
        'tax_amount' => 11000,
        'total_amount' => 111000,
        'paid_amount' => 0,
        'created_by' => $slsUser->id,
    ]);

    w25Login($this, 'bm-like-w25@japra-test.id');

    $res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/invoices?q=50%25_paket')
        ->assertOk();

    $numbers = collect($res->json('data'))->pluck('invoice_number')->all();
    expect($numbers)->toBe(['INV-W25-PCT']);
});

test('customer show excludes VOIDED and DRAFT invoices and UpsertCustomerAction enforces integrity and Rp summary (B-21 & B-07)', function (): void {
    w25EnsurePostgresReady($this);
    $ctx = w25SetupTenant($this);
    $slsUser = w25CreateUser($ctx['tenant_id'], $ctx['branch_jkt_id'], 'sls-cust-w25@japra-test.id', 'SALES_STAFF', 'Sales Customer');
    w25CreateUser($ctx['tenant_id'], $ctx['branch_jkt_id'], 'bm-cust-w25@japra-test.id', 'BRANCH_MANAGER', 'BM Customer');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);

    w25Login($this, 'bm-cust-w25@japra-test.id');

    // 1. Create customer & verify duplicate code returns 409 CUSTOMER_CODE_ALREADY_EXISTS
    $createRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v4()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/sales/customers', [
        'branch_id' => $ctx['branch_jkt_id'],
        'code' => 'CUST-W25-B21',
        'name' => 'PT Integritas Pelanggan',
        'pic_name' => 'Budi',
        'contact_email' => 'budi@integritas.test',
        'phone_number' => '081200001111',
        'credit_limit' => 1000000,
        'payment_terms_days' => 30,
    ]);
    $createRes->assertCreated();
    $customerId = (string) $createRes->json('data.id');

    $dupRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v4()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/sales/customers', [
        'branch_id' => $ctx['branch_jkt_id'],
        'code' => 'cust-w25-b21',
        'name' => 'PT Duplikat',
        'pic_name' => 'Andi',
        'contact_email' => 'andi@duplikat.test',
        'phone_number' => '081200002222',
        'credit_limit' => 500000,
        'payment_terms_days' => 30,
    ]);
    $dupRes->assertStatus(409)
        ->assertJsonPath('error', 'CUSTOMER_CODE_ALREADY_EXISTS');

    // 2. Seed ISSUED, VOIDED, and DRAFT invoices -> total_invoiced_amount counts ISSUED only (excludes VOIDED & DRAFT)
    $so = SalesOrder::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'customer_id' => $customerId,
        'so_number' => 'SO-W25-STAT',
        'status' => 'PAID',
        'payment_terms_type' => 'CREDIT',
        'total_amount' => 1110000,
        'created_by' => $slsUser->id,
    ]);

    foreach ([
        ['INV-W25-ISS', 'ISSUED', 1110000],
        ['INV-W25-VOID', 'VOIDED', 9990000],
        ['INV-W25-DRFT', 'DRAFT', 5550000],
    ] as [$num, $status, $amount]) {
        SalesInvoice::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $ctx['branch_jkt_id'],
            'sales_order_id' => $so->id,
            'customer_id' => $customerId,
            'invoice_number' => $num,
            'invoice_date' => now()->toDateString(),
            'due_date' => now()->addDays(30)->toDateString(),
            'status' => $status,
            'subtotal' => $amount,
            'tax_amount' => 0,
            'total_amount' => $amount,
            'paid_amount' => 0,
            'created_by' => $slsUser->id,
        ]);
    }

    $showRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/customers/{$customerId}")
        ->assertOk();
    expect((float) $showRes->json('data.summary.total_invoiced_amount'))->toBe(1110000.0);

    // Clear invoices so credit limit pending-approval guards can be tested cleanly on delete()
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    SalesInvoice::query()->where('customer_id', $customerId)->delete();

    // 3. Credit limit change emits "Rp %s -> Rp %s" (B-07), sets PENDING_APPROVAL, blocks duplicate proposal & delete (B-21)
    $limitRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/customers/{$customerId}", [
            'branch_id' => $ctx['branch_jkt_id'],
            'credit_limit' => 2500000,
        ])
        ->assertOk();

    $approvalItemId = (string) $limitRes->json('approval_item_id');
    $approvalItem = ApprovalItem::query()->where('tenant_id', $ctx['tenant_id'])->findOrFail($approvalItemId);
    expect($approvalItem->subject_summary)->toBe('Credit limit change for PT Integritas Pelanggan (Rp 1.000.000 -> Rp 2.500.000)');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/customers/{$customerId}", [
            'branch_id' => $ctx['branch_jkt_id'],
            'credit_limit' => 3000000,
        ])
        ->assertStatus(409)
        ->assertJsonPath('error', 'CUSTOMER_CREDIT_LIMIT_CHANGE_PENDING');

    // Non-limit edits remain allowed while approval is pending
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/customers/{$customerId}", [
            'branch_id' => $ctx['branch_jkt_id'],
            'phone_number' => '081234567890',
        ])
        ->assertOk()
        ->assertJsonPath('data.phone_number', '081234567890');

    // Deleting customer while PENDING_APPROVAL is blocked with 409
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/sales/customers/{$customerId}?branch_id={$ctx['branch_jkt_id']}")
        ->assertStatus(409)
        ->assertJsonPath('error', 'CUSTOMER_CREDIT_LIMIT_CHANGE_PENDING');

    // 4. Delete is blocked by active SalesQuotation or unposted CreditNote (B-21)
    $sqCustomer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'code' => 'CUST-W25-SQBLK',
        'name' => 'PT Quotation Aktif',
        'credit_limit' => 0,
        'payment_terms_days' => 30,
        'credit_limit_change_status' => 'NONE',
        'is_sample_data' => false,
    ]);
    SalesQuotation::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'customer_id' => $sqCustomer->id,
        'quotation_number' => 'SQ-W25-BLK-01',
        'valid_until' => now()->addDays(14)->toDateString(),
        'status' => 'DRAFT',
        'total_amount' => 111000,
        'created_by' => $slsUser->id,
    ]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/sales/customers/{$sqCustomer->id}?branch_id={$ctx['branch_jkt_id']}")
        ->assertStatus(409)
        ->assertJsonPath('error', 'CUSTOMER_HAS_ACTIVE_TRANSACTIONS');

    $cnCustomer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'code' => 'CUST-W25-CNBLK',
        'name' => 'PT Credit Note Unposted',
        'credit_limit' => 0,
        'payment_terms_days' => 30,
        'credit_limit_change_status' => 'NONE',
        'is_sample_data' => false,
    ]);
    $settledInv = SalesInvoice::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'customer_id' => $cnCustomer->id,
        'invoice_number' => 'INV-W25-CNBLK',
        'invoice_date' => now()->toDateString(),
        'due_date' => now()->addDays(30)->toDateString(),
        'status' => 'PAID',
        'subtotal' => 100000,
        'tax_amount' => 0,
        'total_amount' => 100000,
        'paid_amount' => 100000,
        'created_by' => $slsUser->id,
    ]);
    CreditNote::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'sales_invoice_id' => $settledInv->id,
        'cn_number' => 'CN-W25-BLK-01',
        'reason' => 'Retur unposted',
        'status' => 'DRAFT',
        'total_amount' => 50000,
        'created_by' => $slsUser->id,
    ]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/sales/customers/{$cnCustomer->id}?branch_id={$ctx['branch_jkt_id']}")
        ->assertStatus(409)
        ->assertJsonPath('error', 'CUSTOMER_HAS_ACTIVE_TRANSACTIONS');

    // 5. Direct action check with branch audit context on update()
    $tenant = Tenant::query()->findOrFail($ctx['tenant_id']);
    $branch = Branch::query()->findOrFail($ctx['branch_jkt_id']);
    /** @var UpsertCustomerAction $upsert */
    $upsert = app(UpsertCustomerAction::class);
    $dupAction = $upsert->create($tenant, $slsUser, [
        'code' => 'CUST-W25-B21',
        'name' => 'PT Race Duplicate',
        'credit_limit' => 0,
        'payment_terms_days' => 30,
    ]);
    expect($dupAction['ok'])->toBeFalse();
    expect($dupAction['status'])->toBe(409);

    $cleanUpdate = $upsert->update($tenant, $branch, $slsUser, $sqCustomer, ['address' => 'Jl. Sudirman']);
    expect($cleanUpdate['ok'])->toBeTrue();
});
