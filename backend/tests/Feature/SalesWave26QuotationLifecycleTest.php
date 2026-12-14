<?php

declare(strict_types=1);

use App\Actions\Sales\ManageSalesQuotationAction;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Role;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use Carbon\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    Cache::flush();
});

afterEach(function (): void {
    Carbon::setTestNow();
});

function w26EnsurePostgresReady(mixed $test): void
{
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $test->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
}

/**
 * @return array{tenant_id: string, business_unit_id: string, branch_jkt_id: string, sales_user_id: string, sales_email: string, customer_id: string, product_id: string}
 */
function w26SetupSalesContext(mixed $test): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-w26-{$run}@japra-test.id";

    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT W26 Test {$run}",
            'full_name' => 'Admin W26',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'w26-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT W26 Test {$run}",
            'display_name' => "PT W26 Test {$run}",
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
    $branchId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'SALES', 'FINANCE'],
            'active_roles' => ['BRANCH_MANAGER', 'SALES_STAFF', 'ACCOUNTANT'],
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
    $salesRole = Role::query()->where('tenant_id', $tenantId)->where('code', 'SALES_STAFF')->firstOrFail();

    $salesEmail = "sales-w26-{$run}@japra-test.id";
    $salesUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Sales W26',
        'email' => $salesEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $salesUser->roles()->attach($salesRole->id, ['tenant_id' => $tenantId]);

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'CUST-W26-01',
        'name' => 'PT Customer W26',
        'pic_name' => 'Budi',
        'contact_email' => 'budi@w26.test',
        'phone_number' => '081234567890',
        'payment_terms_days' => 30,
        'credit_limit' => '10000000.0000',
    ]);

    $product = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'sku' => 'SKU-W26-01',
        'name' => 'Barang W26',
        'base_uom' => 'PCS',
        'default_sell_price' => '100000.0000',
        'is_stock_tracked' => true,
        'is_active' => true,
    ]);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout', []);
    $test->flushSession();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $salesEmail,
            'password' => 'StrongPass#2026',
        ])
        ->assertOk();

    return [
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'branch_jkt_id' => $branchId,
        'sales_user_id' => $salesUser->id,
        'sales_email' => $salesEmail,
        'customer_id' => $customer->id,
        'product_id' => $product->id,
    ];
}

it('rejects past valid_until on quotation create and update using workspace branch timezone (B-02)', function (): void {
    w26EnsurePostgresReady($this);
    $ctx = w26SetupSalesContext($this);

    // 2026-12-08 18:00 UTC is already 2026-12-09 01:00 in Asia/Jakarta
    Carbon::setTestNow(Carbon::create(2026, 12, 8, 18, 0, 0, 'UTC'));

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/quotations', [
            'customer_id' => $ctx['customer_id'],
            'valid_until' => '2026-12-08',
            'lines' => [
                ['product_id' => $ctx['product_id'], 'qty' => 2, 'unit_price' => 100000],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'QUOTATION_VALID_UNTIL_IN_PAST');

    $created = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/quotations', [
            'customer_id' => $ctx['customer_id'],
            'valid_until' => '2026-12-09',
            'lines' => [
                ['product_id' => $ctx['product_id'], 'qty' => 2, 'unit_price' => 100000],
            ],
        ])
        ->assertCreated();
    $quotationId = (string) $created->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$quotationId}", [
            'valid_until' => '2026-12-08',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'QUOTATION_VALID_UNTIL_IN_PAST');
});

it('locks and promotes DRAFT quotations to SENT on WhatsApp share so signed public PDF succeeds (B-19)', function (): void {
    w26EnsurePostgresReady($this);
    $ctx = w26SetupSalesContext($this);

    $draftRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/quotations', [
            'customer_id' => $ctx['customer_id'],
            'valid_until' => now('Asia/Jakarta')->addDays(5)->toDateString(),
            'lines' => [
                ['product_id' => $ctx['product_id'], 'qty' => 1, 'unit_price' => 100000],
            ],
        ])
        ->assertCreated();
    $quotationId = (string) $draftRes->json('data.id');
    expect($draftRes->json('data.status'))->toBe('DRAFT');

    // Race protection check: stale DRAFT handle cannot override concurrent cancel()
    $staleDraftRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/quotations', [
            'customer_id' => $ctx['customer_id'],
            'valid_until' => now('Asia/Jakarta')->addDays(5)->toDateString(),
            'lines' => [
                ['product_id' => $ctx['product_id'], 'qty' => 1, 'unit_price' => 100000],
            ],
        ])
        ->assertCreated();
    $cancelledId = (string) $staleDraftRes->json('data.id');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $staleHandle = SalesQuotation::query()->findOrFail($cancelledId);

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/quotations/{$cancelledId}/cancel")
        ->assertOk()
        ->assertJsonPath('data.status', 'CANCELLED');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $tenant = Tenant::query()->findOrFail($ctx['tenant_id']);
    $actor = User::query()->findOrFail($ctx['sales_user_id']);
    $staleWa = app(ManageSalesQuotationAction::class)->createWhatsappLink($tenant, $actor, $staleHandle);
    expect($staleWa['ok'])->toBeFalse();
    expect($staleWa['error'])->toBe('QUOTATION_NOT_SHAREABLE');

    // Happy path: WhatsApp share on DRAFT promotes status -> SENT, sets sent_at, and public PDF returns 200
    $waRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/quotations/{$quotationId}/whatsapp-link")
        ->assertOk()
        ->assertJsonPath('data.status', 'SENT');
    expect($waRes->json('data.sent_at'))->not->toBeNull();
    $signedPdfUrl = (string) $waRes->json('signed_pdf_url');

    $this->postJson('https://app.japra.com/api/auth/logout')->assertOk();
    $this->flushSession();

    $publicRes = $this->withHeaders(['Host' => 'app.japra.com'])->get($signedPdfUrl);
    $publicRes->assertOk();
    expect($publicRes->headers->get('content-type'))->toContain('application/pdf');
    expect($publicRes->getContent())->toStartWith('%PDF-1.4');

    // W2.10b (B-23 & B-27): WhatsApp share resolves branch workspace timezone & sanitizes public PDF filename
    DB::connection('pgsql_super_admin')->table('branches')
        ->where('id', $ctx['branch_jkt_id'])
        ->update(['timezone' => 'Asia/Makassar']);
    DB::connection('pgsql_super_admin')->table('sales_quotations')
        ->where('id', $quotationId)
        ->update(['quotation_number' => 'SQ/2026/12/0888']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $ctx['sales_email'],
            'password' => 'StrongPass#2026',
        ])
        ->assertOk();

    // At 16:30 UTC: Jakarta is 23:30 (Dec 8), Makassar is 00:30 (Dec 9); +1 day -> 10 Dec 2026 in WITA
    $testNow = Carbon::parse('2026-12-08 16:30:00', 'UTC');
    Carbon::setTestNow($testNow);
    try {
        $witaWaRes = $this->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])
            ->postJson("https://app.japra.com/api/sales/quotations/{$quotationId}/whatsapp-link", [
                'expires_in_days' => 1,
            ])
            ->assertOk();

        $expectedSanitized = A4PdfHelper::sanitizePdfFilename('SQ/2026/12/0888', 'sales-quotation');
        expect((string) $witaWaRes->json('message_text'))->toContain('berlaku s.d. 10 Dec 2026')
            ->and($witaWaRes->json('filename'))->toBe($expectedSanitized);

        $witaSignedUrl = (string) $witaWaRes->json('signed_pdf_url');

        $this->postJson('https://app.japra.com/api/auth/logout')->assertOk();
        $this->flushSession();

        $sanitizedPublicRes = $this->withHeaders(['Host' => 'app.japra.com'])->get($witaSignedUrl);
        $sanitizedPublicRes->assertOk();
        expect($sanitizedPublicRes->headers->get('Content-Disposition'))->toBe('inline; filename="'.$expectedSanitized.'"');
    } finally {
        Carbon::setTestNow();
    }
});

it('enforces quotation state transitions, draft field locks, convert validation, and serialized output (B-20)', function (): void {
    w26EnsurePostgresReady($this);
    $ctx = w26SetupSalesContext($this);

    $todayJkt = now('Asia/Jakarta')->toDateString();

    $createQuotation = function (string $validUntil) use ($ctx): string {
        return (string) $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
            ->postJson('https://app.japra.com/api/sales/quotations', [
                'customer_id' => $ctx['customer_id'],
                'valid_until' => $validUntil,
                'lines' => [
                    ['product_id' => $ctx['product_id'], 'qty' => 2, 'unit_price' => 100000, 'tax_rate' => 0.11],
                ],
            ])
            ->assertCreated()
            ->json('data.id');
    };

    // 1. Transition matrix & non-DRAFT content lock
    $quoSentId = $createQuotation(now('Asia/Jakarta')->addDays(7)->toDateString());

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$quoSentId}", ['status' => 'SENT'])
        ->assertOk()
        ->assertJsonPath('data.status', 'SENT');

    // Sending lines, valid_until, or notes on non-DRAFT returns 422 instead of silently ignoring
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$quoSentId}", [
            'lines' => [['product_id' => $ctx['product_id'], 'qty' => 9, 'unit_price' => 100000]],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'QUOTATION_LINES_LOCKED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$quoSentId}", [
            'valid_until' => now('Asia/Jakarta')->addDays(10)->toDateString(),
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'QUOTATION_NOT_EDITABLE');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$quoSentId}", [
            'notes' => 'Should be rejected after SENT',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'QUOTATION_NOT_EDITABLE');

    // Cannot revert SENT -> DRAFT
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$quoSentId}", ['status' => 'DRAFT'])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_QUOTATION_STATUS_TRANSITION');

    // 2. REJECTED and EXPIRED are terminal (cannot be edited or reverted)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$quoSentId}", [
            'status' => 'REJECTED',
            'rejection_reason' => 'Harga tidak cocok',
        ])
        ->assertOk()
        ->assertJsonPath('data.status', 'REJECTED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$quoSentId}", ['status' => 'ACCEPTED'])
        ->assertStatus(422)
        ->assertJsonPath('error', 'QUOTATION_TERMINAL_STATUS');

    $quoExpiredStatusId = $createQuotation(now('Asia/Jakarta')->addDays(7)->toDateString());
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$quoExpiredStatusId}", ['status' => 'EXPIRED'])
        ->assertOk()
        ->assertJsonPath('data.status', 'EXPIRED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$quoExpiredStatusId}", ['status' => 'DRAFT'])
        ->assertStatus(422)
        ->assertJsonPath('error', 'QUOTATION_TERMINAL_STATUS');

    // 3. Invalid payment_terms_type on convert is rejected (422 validation error, not coerced to CASH)
    $quoConvertId = $createQuotation(now('Asia/Jakarta')->addDays(7)->toDateString());
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/quotations/{$quoConvertId}/convert", [
            'payment_terms_type' => 'NET_90',
        ])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['payment_terms_type']);

    // 4. Quotation past valid_until cannot be converted (test by setting DB valid_until to yesterday)
    $quoPastId = $createQuotation($todayJkt);
    DB::connection('pgsql_super_admin')->table('sales_quotations')
        ->where('id', $quoPastId)
        ->update(['valid_until' => now('Asia/Jakarta')->subDay()->toDateString()]);

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/quotations/{$quoPastId}/convert", [
            'payment_terms_type' => 'CASH',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'QUOTATION_EXPIRED');

    // 5. Valid convert returns serialized quotation & sales_order (no raw User email/tenant_id leakage)
    $convertRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/quotations/{$quoConvertId}/convert", [
            'payment_terms_type' => 'credit',
        ])
        ->assertCreated();

    expect($convertRes->json('quotation.status'))->toBe('ACCEPTED');
    expect($convertRes->json('quotation.customer_name'))->toBe('PT Customer W26');
    expect($convertRes->json('quotation.total_amount'))->toBe(222000);
    expect($convertRes->json('sales_order.payment_terms_type'))->toBe('CREDIT');
    expect($convertRes->json('sales_order.quotation_number'))->toBe($convertRes->json('quotation.quotation_number'));
    expect($convertRes->json('sales_order.customer_name'))->toBe('PT Customer W26');
    expect($convertRes->json('sales_order.created_by_name'))->toBe('Sales W26');
    expect($convertRes->json('sales_order'))->not->toHaveKey('tenant_id');
    expect($convertRes->json('sales_order'))->not->toHaveKey('creator');

    // 6. Quotation for soft-deleted customer cannot be converted
    $quoDeletedCustId = $createQuotation(now('Asia/Jakarta')->addDays(7)->toDateString());
    DB::connection('pgsql_super_admin')->table('customers')
        ->where('id', $ctx['customer_id'])
        ->update(['deleted_at' => now()]);

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/quotations/{$quoDeletedCustId}/convert", [
            'payment_terms_type' => 'CASH',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'CUSTOMER_DELETED');
});
