<?php

declare(strict_types=1);

use App\Actions\Sales\ManageSalesOrderAction;
use App\Actions\Sales\ManageSalesQuotationAction;
use App\Models\SalesOrder;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\TotpService;
use App\Services\Sales\SalesDocumentSupportService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

it('rejects line discount exceeding line subtotal in SalesDocumentSupportService', function (): void {
    $support = new SalesDocumentSupportService;

    expect(fn () => $support->calculateLineTotals(2.0, 85000.0, 200000.0, 0.11))
        ->toThrow(InvalidArgumentException::class, 'Line discount cannot exceed line subtotal.');

    expect(fn () => $support->calculateLineTotals(2.0, 85000.0, -1.0, 0.11))
        ->toThrow(InvalidArgumentException::class, 'Line discount cannot exceed line subtotal.');

    $exact = $support->calculateLineTotals(2.0, 85000.0, 170000.0, 0.11);
    expect($exact)->toBe([
        'subtotal' => 0.0,
        'tax' => 0.0,
        'total' => 0.0,
    ]);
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

    it('enforces B-08 discount bounds, B-09 Converted tab counts/filter, B-11 SO quotation trace, and B-17 locked draft updates', function () use ($loginAs): void {
        $taEmail = 'sales.w25a.ta@example.test';
        $signup = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/signup', [
                'full_name' => 'Owner W25a',
                'email' => $taEmail,
                'password' => 'StrongPass#2026',
                'company_name' => 'PT Sales W25a Test',
            ]);
        $signup->assertStatus(201);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
                'handoff_code' => $signup->json('handoff_code'),
            ])
            ->assertStatus(200);

        $tenantId = (string) $signup->json('tenant.id');
        $slug = 'w25a-'.substr($tenantId, 0, 6);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->putJson('https://app.japra.com/api/onboarding/step-1', [
                'entity_type' => 'PT',
                'sod_profile' => 'STRICT',
                'legal_name' => 'PT Sales W25a Test',
                'display_name' => 'PT Sales W25a Test',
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
                'name' => 'Jakarta Branch',
                'code' => 'JKT-01',
                'timezone' => 'Asia/Jakarta',
                'load_sample_data' => false,
            ])
            ->assertStatus(200);
        $branchId = (string) $step3->json('branch.id');

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->putJson('https://app.japra.com/api/onboarding/step-4', [
                'active_modules' => ['POS'],
                'active_roles' => ['BRANCH_MANAGER', 'SALES_STAFF'],
            ])
            ->assertStatus(200);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->putJson('https://app.japra.com/api/onboarding/step-5', [
                'preset' => 'MODERATE',
            ])
            ->assertStatus(200);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->putJson('https://app.japra.com/api/onboarding/step-6', [
                'members' => [],
            ])
            ->assertStatus(200);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/onboarding/launch')
            ->assertStatus(200);

        DB::connection('pgsql_super_admin')->table('tenants')
            ->where('id', $tenantId)
            ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

        $roleIdsByCode = collect(
            $this->withHeaders(['Host' => 'app.japra.com'])
                ->getJson('https://app.japra.com/api/workspace/roles')
                ->assertStatus(200)
                ->json('roles'),
        )->pluck('id', 'code')->all();

        $salesEmail = 'sales.w25a.staff@example.test';
        $salesRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => 'Sales Staff W25a',
                'credential_method' => 'EMAIL',
                'email' => $salesEmail,
                'password' => 'StrongPass#2026',
                'role_ids' => [$roleIdsByCode['SALES_STAFF']],
                'branch_id' => $branchId,
            ]);
        $salesRes->assertStatus(201);
        $salesUserId = (string) $salesRes->json('member.id');

        $customerId = Uuid::v7()->toRfc4122();
        $productId = Uuid::v7()->toRfc4122();
        $now = now()->toDateTimeString();

        $adminDb = DB::connection('pgsql_super_admin');
        $adminDb->table('customers')->insert([
            'id' => $customerId,
            'tenant_id' => $tenantId,
            'code' => 'CUST-W25A',
            'name' => 'PT Pelanggan W25a',
            'credit_limit' => '10000000.0000',
            'payment_terms_days' => 30,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $adminDb->table('products')->insert([
            'id' => $productId,
            'tenant_id' => $tenantId,
            'business_unit_id' => $unitId,
            'sku' => 'SKU-W25A-01',
            'name' => 'Kopi Gayo 250g',
            'base_uom' => 'PCS',
            'default_sell_price' => '85000.0000',
            'is_stock_tracked' => true,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $adminDb->table('branch_product_stocks')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'product_id' => $productId,
            'on_hand_qty' => '50.0000',
            'committed_qty' => '0.0000',
            'avg_unit_cost' => '45000.0000',
            'updated_at' => $now,
        ]);

        $loginAs($this, $salesEmail);

        // B-08: Quotation create rejects discount_amount > qty * unit_price
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/sales/quotations', [
                'customer_id' => $customerId,
                'valid_until' => now()->addDays(7)->toDateString(),
                'lines' => [[
                    'product_id' => $productId,
                    'qty' => 2,
                    'unit_price' => 85000,
                    'discount_amount' => 200000,
                    'tax_rate' => 0.11,
                ]],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['lines.0.discount_amount']);

        // Create valid quotation
        $quoRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/sales/quotations', [
                'customer_id' => $customerId,
                'valid_until' => now()->addDays(7)->toDateString(),
                'lines' => [[
                    'product_id' => $productId,
                    'qty' => 2,
                    'unit_price' => 85000,
                    'discount_amount' => 5000,
                    'tax_rate' => 0.11,
                ]],
            ])
            ->assertStatus(201);
        $quotationId = (string) $quoRes->json('data.id');

        // B-08: Quotation update rejects discount_amount > qty * unit_price
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->patchJson("https://app.japra.com/api/sales/quotations/{$quotationId}", [
                'lines' => [[
                    'product_id' => $productId,
                    'qty' => 2,
                    'unit_price' => 85000,
                    'discount_amount' => 170001,
                    'tax_rate' => 0.11,
                ]],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['lines.0.discount_amount']);

        // B-08: Sales Order create rejects discount_amount > ordered_qty * unit_price
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/sales/orders', [
                'customer_id' => $customerId,
                'payment_terms_type' => 'CASH',
                'lines' => [[
                    'product_id' => $productId,
                    'ordered_qty' => 1,
                    'unit_price' => 85000,
                    'discount_amount' => 200000,
                    'tax_rate' => 0.11,
                ]],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['lines.0.discount_amount']);

        // Create a second accepted (non-converted) quotation to verify B-09 tab exclusivity
        $acceptedQuoRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/sales/quotations', [
                'customer_id' => $customerId,
                'valid_until' => now()->addDays(7)->toDateString(),
                'lines' => [[
                    'product_id' => $productId,
                    'qty' => 1,
                    'unit_price' => 85000,
                    'discount_amount' => 0,
                    'tax_rate' => 0.11,
                ]],
            ])
            ->assertStatus(201);
        $acceptedQuotationId = (string) $acceptedQuoRes->json('data.id');

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->patchJson("https://app.japra.com/api/sales/quotations/{$acceptedQuotationId}", [
                'status' => 'ACCEPTED',
            ])
            ->assertStatus(200);

        // Capture a stale in-memory copy of $quotationId BEFORE converting (for B-17 test)
        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
        $staleQuotation = SalesQuotation::query()->findOrFail($quotationId);
        expect($staleQuotation->converted_sales_order_id)->toBeNull();

        // Convert $quotationId to Sales Order
        $convertRes = $this->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson("https://app.japra.com/api/sales/quotations/{$quotationId}/convert", [
            'payment_terms_type' => 'CASH',
        ]);
        $convertRes->assertStatus(201);
        $convertedSoId = (string) $convertRes->json('sales_order.id');
        expect($convertedSoId)->not->toBe('');

        // B-08: Sales Order update rejects discount_amount > ordered_qty * unit_price
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->patchJson("https://app.japra.com/api/sales/orders/{$convertedSoId}", [
                'lines' => [[
                    'product_id' => $productId,
                    'ordered_qty' => 2,
                    'unit_price' => 85000,
                    'discount_amount' => 170001,
                    'tax_rate' => 0.11,
                ]],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['lines.0.discount_amount']);

        // B-09: Paginated quotations list reports CONVERTED=1, ACCEPTED=1, ALL=2
        $listAll = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/sales/quotations?page=1&per_page=20')
            ->assertStatus(200);
        expect($listAll->json('status_counts.ALL'))->toBe(2);
        expect($listAll->json('status_counts.CONVERTED'))->toBe(1);
        expect($listAll->json('status_counts.ACCEPTED'))->toBe(1);

        $listConverted = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/sales/quotations?page=1&per_page=20&status=CONVERTED')
            ->assertStatus(200);
        expect($listConverted->json('data'))->toHaveCount(1);
        expect($listConverted->json('data.0.id'))->toBe($quotationId);

        $listAccepted = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/sales/quotations?page=1&per_page=20&status=ACCEPTED')
            ->assertStatus(200);
        expect($listAccepted->json('data'))->toHaveCount(1);
        expect($listAccepted->json('data.0.id'))->toBe($acceptedQuotationId);

        // B-11: Converted Sales Order detail trace renders stage 01 Quotation as Converted (not Unknown)
        $soShow = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/orders/{$convertedSoId}")
            ->assertStatus(200);
        $quotationStep = $soShow->json('data.trace.steps.0');
        expect($quotationStep['key'])->toBe('quotation');
        expect($quotationStep['status'])->toBe('completed');
        expect($quotationStep['status_label'])->toBe('Converted');
        expect($quotationStep['actor_name'])->toBe('Sales Staff W25a');
        expect($quotationStep['metric_text'])->not->toBe('Rp 0');

        // B-17: Stale quotation handle cannot overwrite converted quotation inside ManageSalesQuotationAction::update()
        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
        $tenantModel = Tenant::query()->findOrFail($tenantId);
        $salesUser = User::query()->findOrFail($salesUserId);

        $quoUpdateResult = app(ManageSalesQuotationAction::class)->update(
            $tenantModel,
            $salesUser,
            $staleQuotation,
            ['notes' => 'Stale overwrite attempt'],
        );
        expect($quoUpdateResult['ok'])->toBeFalse();
        expect($quoUpdateResult['error'])->toBe('QUOTATION_ALREADY_CONVERTED');

        // Capture a stale DRAFT SO handle BEFORE submitting (for B-17 test)
        $staleSo = SalesOrder::query()->findOrFail($convertedSoId);
        expect($staleSo->status)->toBe('DRAFT');

        // Submit the SO (with discount, so it transitions to PENDING_APPROVAL)
        $this->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson("https://app.japra.com/api/sales/orders/{$convertedSoId}/submit")
            ->assertStatus(200);

        // B-17: Stale DRAFT SO handle cannot overwrite submitted SO inside ManageSalesOrderAction::updateDraft()
        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
        $soUpdateResult = app(ManageSalesOrderAction::class)->updateDraft(
            $tenantModel,
            $salesUser,
            $staleSo,
            ['notes' => 'Stale SO overwrite attempt'],
        );
        expect($soUpdateResult['ok'])->toBeFalse();
        expect($soUpdateResult['error'])->toBe('SO_NOT_EDITABLE');
    });
});
