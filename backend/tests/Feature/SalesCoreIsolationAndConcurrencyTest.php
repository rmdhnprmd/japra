<?php

declare(strict_types=1);

use App\Services\Auth\TotpService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route as RouteFacade;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

it('attaches idempotent middleware to all state-mutating Sales Core POST routes', function (): void {
    $expectedRoutes = [
        'api/sales/quotations/{quotationId}/send-email',
        'api/sales/quotations/{quotationId}/whatsapp-link',
        'api/sales/quotations/{quotationId}/convert',
        'api/sales/quotations/{quotationId}/cancel',
        'api/sales/orders/{soId}/submit',
        'api/sales/orders/{soId}/cancel',
        'api/sales/invoices/{invoiceId}/cancel',
        'api/sales/invoices/{invoiceId}/request-ar-verification',
        'api/sales/credit-notes/{cnId}/submit',
        'api/sales/credit-notes/{cnId}/cancel',
    ];

    foreach ($expectedRoutes as $uri) {
        $matched = array_values(array_filter(
            RouteFacade::getRoutes()->getRoutes(),
            static fn ($r): bool => $r->uri() === $uri && in_array('POST', $r->methods(), true),
        ));

        expect($matched)->not->toBeEmpty("Expected POST {$uri} to be registered");
        foreach ($matched as $route) {
            expect($route->gatherMiddleware())->toContain('idempotent');
        }
    }
});

describe('PostgreSQL RLS integration', function (): void {
    beforeEach(function (): void {
        if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
            $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
        }

        Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
        Cache::flush();
    });

    $loginAs = static function (mixed $test, string $email, ?string $mfaSecret = null): void {
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/logout');

        $res = $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/login/email', [
                'email' => $email,
                'password' => 'StrongPass#2026',
            ]);
        $res->assertStatus(200);

        if ($res->json('status') === 'mfa_required' && $mfaSecret !== null) {
            $totp = app(TotpService::class);
            $test->withHeaders(['Host' => 'app.japra.com'])
                ->postJson('https://app.japra.com/api/auth/mfa/verify', [
                    'code' => $totp->generateCode($mfaSecret),
                ])
                ->assertStatus(200);
        }
    };

    it('enforces branch isolation on CustomerController::show, idempotency replay on quotation convert/SO submit, and locked credit-limit checks', function () use ($loginAs): void {
        $taEmail = 'sales.iso.ta@example.test';
        $signup = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/signup', [
                'full_name' => 'Owner Sales Iso',
                'email' => $taEmail,
                'password' => 'StrongPass#2026',
                'company_name' => 'PT Sales Iso Test',
            ]);
        $signup->assertStatus(201);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
                'handoff_code' => $signup->json('handoff_code'),
            ])
            ->assertStatus(200);

        $tenantId = (string) $signup->json('tenant.id');
        $taUserId = (string) $signup->json('user.id');
        $slug = 'siso-'.substr($tenantId, 0, 6);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->putJson('https://app.japra.com/api/onboarding/step-1', [
                'entity_type' => 'PT',
                'sod_profile' => 'STRICT',
                'legal_name' => 'PT Sales Iso Test',
                'display_name' => 'PT Sales Iso Test',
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
                'code' => 'BDG-02',
                'timezone' => 'Asia/Jakarta',
            ])
            ->assertStatus(201)
            ->json('branch.id');

        $roleIdsByCode = collect(
            $this->withHeaders(['Host' => 'app.japra.com'])
                ->getJson('https://app.japra.com/api/workspace/roles')
                ->assertStatus(200)
                ->json('roles'),
        )->pluck('id', 'code')->all();

        $createMember = function (string $name, string $email, string $roleCode, string $branchId) use ($roleIdsByCode): void {
            $this->withHeaders(['Host' => 'app.japra.com'])
                ->postJson('https://app.japra.com/api/workspace/members', [
                    'full_name' => $name,
                    'credential_method' => 'EMAIL',
                    'email' => $email,
                    'branch_id' => $branchId,
                    'role_ids' => [$roleIdsByCode[$roleCode]],
                    'password' => 'StrongPass#2026',
                ])
                ->assertStatus(201);
        };

        $whEmail = 'siso.wh@example.test';
        $salesAEmail = 'siso.salesa@example.test';
        $salesBEmail = 'siso.salesb@example.test';

        $createMember('WH Jakarta', $whEmail, 'WAREHOUSE_STAFF', $branchAId);
        $createMember('Sales Jakarta', $salesAEmail, 'SALES_STAFF', $branchAId);
        $createMember('Sales Bandung', $salesBEmail, 'SALES_STAFF', $branchBId);

        // Seed product & stock in Branch A
        $loginAs($this, $whEmail);
        $productId = (string) $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
            ->postJson('https://app.japra.com/api/inventory/products', [
                'sku' => 'KPI-ISO-01',
                'name' => 'Kopi Iso',
                'base_uom' => 'Pack',
                'default_sell_price' => 100000,
                'tax_rate' => 0.11,
            ])
            ->assertStatus(201)
            ->json('data.id');

        DB::connection('pgsql_super_admin')->table('branch_product_stocks')
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchAId)
            ->where('product_id', $productId)
            ->update([
                'on_hand_qty' => '50.0000',
                'committed_qty' => '0.0000',
                'avg_unit_cost' => '50000.0000',
            ]);

        // Branch A Sales creates customer with Rp 300,000 credit limit
        $loginAs($this, $salesAEmail);
        $customerId = (string) $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
            ->postJson('https://app.japra.com/api/sales/customers', [
                'code' => 'CUST-ISO-01',
                'name' => 'PT Customer Iso',
                'pic_name' => 'Sari',
                'contact_email' => 'sari@iso.test',
                'phone_number' => '081234567890',
                'payment_terms_days' => 30,
                'credit_limit' => 300000,
            ])
            ->assertStatus(201)
            ->json('data.id');

        // 1. B-15 + S-03: Quotation convert idempotency replay & double-convert protection
        $quotationId = (string) $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
            ->postJson('https://app.japra.com/api/sales/quotations', [
                'customer_id' => $customerId,
                'valid_until' => now()->addDays(7)->toDateString(),
                'lines' => [['product_id' => $productId, 'qty' => 2, 'unit_price' => 100000, 'tax_rate' => 0.11]],
            ])
            ->assertStatus(201)
            ->json('data.id');

        $convertKey = Uuid::v7()->toRfc4122();
        $firstConvert = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $convertKey])
            ->postJson("https://app.japra.com/api/sales/quotations/{$quotationId}/convert", [
                'payment_terms_type' => 'CREDIT',
            ])
            ->assertStatus(201);
        $so1Id = (string) $firstConvert->json('sales_order.id');

        // Replay with identical Idempotency-Key returns cached response without creating a second SO
        $replayConvert = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $convertKey])
            ->postJson("https://app.japra.com/api/sales/quotations/{$quotationId}/convert", [
                'payment_terms_type' => 'CREDIT',
            ])
            ->assertStatus(201)
            ->assertHeader('X-Idempotency-Replay', 'true');
        expect((string) $replayConvert->json('sales_order.id'))->toBe($so1Id);

        // New request without replay key hits locked converted_sales_order_id guard
        $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
            ->postJson("https://app.japra.com/api/sales/quotations/{$quotationId}/convert", [
                'payment_terms_type' => 'CREDIT',
            ])
            ->assertStatus(422)
            ->assertJsonPath('error', 'QUOTATION_ALREADY_CONVERTED');

        expect(DB::connection('pgsql_super_admin')->table('sales_orders')
            ->where('tenant_id', $tenantId)
            ->where('sales_quotation_id', $quotationId)
            ->count())->toBe(1);

        // 2. B-16 + S-03: Submit first CREDIT SO (Rp 222,000 <= Rp 300,000) with idempotency replay
        $submitKey = Uuid::v7()->toRfc4122();
        $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $submitKey])
            ->postJson("https://app.japra.com/api/sales/orders/{$so1Id}/submit")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'PENDING_APPROVAL');

        $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $submitKey])
            ->postJson("https://app.japra.com/api/sales/orders/{$so1Id}/submit")
            ->assertStatus(200)
            ->assertHeader('X-Idempotency-Replay', 'true')
            ->assertJsonPath('data.status', 'PENDING_APPROVAL');

        // Second DRAFT CREDIT SO (Rp 111,000) pushes exposure to Rp 333,000 > Rp 300,000 -> 422 CREDIT_LIMIT_EXCEEDED
        $so2Id = (string) $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
            ->postJson('https://app.japra.com/api/sales/orders', [
                'customer_id' => $customerId,
                'payment_terms_type' => 'CREDIT',
                'lines' => [['product_id' => $productId, 'ordered_qty' => 1, 'unit_price' => 100000, 'tax_rate' => 0.11]],
            ])
            ->assertStatus(201)
            ->json('data.id');

        $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
            ->postJson("https://app.japra.com/api/sales/orders/{$so2Id}/submit")
            ->assertStatus(422)
            ->assertJsonPath('error', 'CREDIT_LIMIT_EXCEEDED');

        // Seed a Branch A invoice directly to verify invoice stats & recent_invoices scoping in CustomerController::show()
        DB::connection('pgsql_super_admin')->table('sales_invoices')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'customer_id' => $customerId,
            'sales_order_id' => $so1Id,
            'invoice_number' => 'INV-ISO-0001',
            'status' => 'ISSUED',
            'due_date' => now()->addDays(30)->toDateString(),
            'total_amount' => '222000.0000',
            'paid_amount' => '100000.0000',
            'credited_amount' => '0.0000',
            'created_by' => $taUserId,
            'created_at' => now(),
        ]);

        // 3. S-07: Branch A Sales sees Branch A activity on CustomerController::show()
        $branchAShow = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/customers/{$customerId}")
            ->assertStatus(200);
        expect($branchAShow->json('data.summary.quotations_count'))->toBe(1)
            ->and($branchAShow->json('data.summary.orders_count'))->toBe(2)
            ->and($branchAShow->json('data.summary.invoices_count'))->toBe(1)
            ->and((float) $branchAShow->json('data.summary.total_invoiced_amount'))->toBe(222000.0)
            ->and((float) $branchAShow->json('data.summary.total_paid_amount'))->toBe(100000.0)
            ->and($branchAShow->json('data.recent_quotations'))->toHaveCount(1)
            ->and($branchAShow->json('data.recent_orders'))->toHaveCount(2)
            ->and($branchAShow->json('data.recent_invoices'))->toHaveCount(1);

        // Branch B Sales sees ZERO Branch A transactional data on CustomerController::show()
        $loginAs($this, $salesBEmail);
        $branchBShow = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/customers/{$customerId}")
            ->assertStatus(200);
        expect($branchBShow->json('data.summary.quotations_count'))->toBe(0)
            ->and($branchBShow->json('data.summary.orders_count'))->toBe(0)
            ->and($branchBShow->json('data.summary.invoices_count'))->toBe(0)
            ->and((float) $branchBShow->json('data.summary.total_invoiced_amount'))->toBe(0.0)
            ->and((float) $branchBShow->json('data.summary.total_paid_amount'))->toBe(0.0)
            ->and($branchBShow->json('data.recent_quotations'))->toBe([])
            ->and($branchBShow->json('data.recent_orders'))->toBe([])
            ->and($branchBShow->json('data.recent_invoices'))->toBe([]);

        // Tenant Admin (tenant-wide oversight) still sees Branch A activity
        $loginAs($this, $taEmail, $taMfaSecret);
        $taShow = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/customers/{$customerId}")
            ->assertStatus(200);
        expect($taShow->json('data.summary.quotations_count'))->toBe(1)
            ->and($taShow->json('data.summary.orders_count'))->toBe(2)
            ->and($taShow->json('data.summary.invoices_count'))->toBe(1);
    });
});
