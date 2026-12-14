<?php

declare(strict_types=1);

use App\Services\Auth\TotpService;
use App\Services\Rbac\DigitalSignaturePolicy;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route as RouteFacade;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

it('validates SALES_STAFF signature eligibility and Sales Order PDF UUID route constraint without DB', function (): void {
    expect(DigitalSignaturePolicy::REQUIRED_ROLE_CODES)->toContain('SALES_STAFF')
        ->and(DigitalSignaturePolicy::REQUIRED_PERMISSION_CODES)->toContain('sales.create_order');

    $matchingRoutes = array_values(array_filter(
        RouteFacade::getRoutes()->getRoutes(),
        static fn ($r): bool => $r->uri() === 'api/sales/orders/{soId}/pdf',
    ));

    expect($matchingRoutes)->not->toBeEmpty();
    foreach ($matchingRoutes as $route) {
        expect($route->wheres)->toHaveKey('soId');
        $pattern = '/^'.str_replace('/', '\\/', (string) $route->wheres['soId']).'$/';
        expect(preg_match($pattern, 'not-a-uuid'))->toBe(0);
        expect(preg_match($pattern, '01900000-0000-7000-8000-000000000001'))->toBe(1);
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

    $makeSig = static function (int $r, int $g, int $b): string {
        $img = imagecreatetruecolor(120, 50);
        $bg = imagecolorallocate($img, 255, 255, 255);
        imagefill($img, 0, 0, $bg);
        $ink = imagecolorallocate($img, $r, $g, $b);
        imageline($img, 10, 40, 110, 12, $ink);
        ob_start();
        imagepng($img);
        $bytes = ob_get_clean();
        unset($img);

        return 'data:image/png;base64,'.base64_encode((string) $bytes);
    };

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

    it('allows SALES_STAFF to manage digital signatures and stamps them on Sales Quotations, Sales Orders, approvals, and official PDFs', function () use ($makeSig, $loginAs): void {
        $taEmail = 'sales.sig.ta@example.test';
        $signup = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/signup', [
                'full_name' => 'Owner Sales Sig',
                'email' => $taEmail,
                'password' => 'StrongPass#2026',
                'company_name' => 'PT Sales Sig Test',
            ]);
        $signup->assertStatus(201);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
                'handoff_code' => $signup->json('handoff_code'),
            ])
            ->assertStatus(200);

        $tenantId = (string) $signup->json('tenant.id');
        $taUserId = (string) $signup->json('user.id');
        $slug = 'ssig-'.substr($tenantId, 0, 6);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->putJson('https://app.japra.com/api/onboarding/step-1', [
                'entity_type' => 'PT',
                'sod_profile' => 'STRICT',
                'legal_name' => 'PT Sales Sig Test',
                'display_name' => 'PT Sales Sig Test',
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

        $whEmail = 'ssig.wh@example.test';
        $bmEmail = 'ssig.bm@example.test';
        $salesEmail = 'ssig.sales@example.test';
        $salesBEmail = 'ssig.salesb@example.test';

        $createMember('WH Jakarta', $whEmail, 'WAREHOUSE_STAFF', $branchAId);
        $createMember('BM Jakarta', $bmEmail, 'BRANCH_MANAGER', $branchAId);
        $createMember('Sales Jakarta', $salesEmail, 'SALES_STAFF', $branchAId);
        $createMember('Sales Bandung', $salesBEmail, 'SALES_STAFF', $branchBId);

        // Seed product & stock in Branch A
        $loginAs($this, $whEmail);
        $productId = (string) $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
            ->postJson('https://app.japra.com/api/inventory/products', [
                'sku' => 'KPI-SSIG-01',
                'name' => 'Kopi Sales Sig',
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

        // 1. SALES_STAFF has requires_signature=true & can save signature in Settings
        $loginAs($this, $salesEmail);
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/auth/me')
            ->assertStatus(200)
            ->assertJsonPath('user.requires_signature', true)
            ->assertJsonPath('user.has_signature', false);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/profile/security/signature', [
                'signature_data_url' => $makeSig(20, 40, 80),
            ])
            ->assertStatus(200)
            ->assertJsonPath('has_signature', true);

        $customerId = (string) $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
            ->postJson('https://app.japra.com/api/sales/customers', [
                'code' => 'CUST-SIG-01',
                'name' => 'Kafe Signature',
                'pic_name' => 'Dian Kusuma',
                'contact_email' => 'dian@kafesignature.test',
                'phone_number' => '081234560099',
                'credit_limit' => 5000000,
                'payment_terms_days' => 30,
            ])
            ->assertStatus(201)
            ->json('data.id');

        // 2. Sales Quotation stamps creator_signature snapshot and embeds /ImCreator in PDF
        $sqRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
            ->postJson('https://app.japra.com/api/sales/quotations', [
                'customer_id' => $customerId,
                'valid_until' => now()->addDays(7)->toDateString(),
                'lines' => [['product_id' => $productId, 'qty' => 2, 'unit_price' => 100000, 'tax_rate' => 0.11]],
            ])
            ->assertStatus(201);
        $sqId = (string) $sqRes->json('data.id');
        expect($sqRes->json('data.creator_signature'))->toStartWith('data:image/png;base64,');

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->patchJson("https://app.japra.com/api/sales/quotations/{$sqId}", ['status' => 'SENT'])
            ->assertStatus(200);

        $sqPdf = (string) $this->withHeaders(['Host' => 'app.japra.com'])
            ->get("https://app.japra.com/api/sales/quotations/{$sqId}/pdf")
            ->assertStatus(200)
            ->getContent();
        expect($sqPdf)->toContain('/ImCreator');

        // Deleting signature later does NOT erase the sent quotation's snapshotted signature
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->deleteJson('https://app.japra.com/api/profile/security/signature')
            ->assertStatus(200);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/quotations/{$sqId}")
            ->assertStatus(200)
            ->assertJsonPath('data.creator_signature', $sqRes->json('data.creator_signature'));

        // Re-set signature before creating/converting Sales Orders
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/profile/security/signature', [
                'signature_data_url' => $makeSig(15, 25, 65),
            ])
            ->assertStatus(200);

        // 3. CREDIT Sales Order (routes through Approval Inbox)
        $creditSoRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
            ->postJson('https://app.japra.com/api/sales/orders', [
                'customer_id' => $customerId,
                'payment_terms_type' => 'CREDIT',
                'lines' => [['product_id' => $productId, 'ordered_qty' => 2, 'unit_price' => 100000, 'tax_rate' => 0.11]],
            ])
            ->assertStatus(201);
        $creditSoId = (string) $creditSoRes->json('data.id');
        expect($creditSoRes->json('data.creator_signature'))->toStartWith('data:image/png;base64,');
        expect($creditSoRes->json('data.approver_signature'))->toBeNull();

        $creditSubRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/sales/orders/{$creditSoId}/submit")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'PENDING_APPROVAL');
        $approvalId = (string) $creditSubRes->json('approval_item_id');

        $pendingSoPdf = (string) $this->withHeaders(['Host' => 'app.japra.com'])
            ->get("https://app.japra.com/api/sales/orders/{$creditSoId}/pdf")
            ->assertStatus(200)
            ->assertHeader('Content-Type', 'application/pdf')
            ->getContent();
        expect($pendingSoPdf)->toStartWith('%PDF-1.4')
            ->and($pendingSoPdf)->toContain('(PENDING APPROVAL) Tj')
            ->and($pendingSoPdf)->toContain('/ImCreator')
            ->and($pendingSoPdf)->not->toContain('/ImApprover');

        // 4. CASH un-discounted Sales Order self-confirms with creator signature & null approver (AUTO-CONFIRMED)
        $cashSoRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
            ->postJson('https://app.japra.com/api/sales/orders', [
                'customer_id' => $customerId,
                'payment_terms_type' => 'CASH',
                'lines' => [['product_id' => $productId, 'ordered_qty' => 1, 'unit_price' => 100000, 'tax_rate' => 0.11]],
            ])
            ->assertStatus(201);
        $cashSoId = (string) $cashSoRes->json('data.id');

        $cashSubRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/sales/orders/{$cashSoId}/submit")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'CONFIRMED');
        expect($cashSubRes->json('data.creator_signature'))->toStartWith('data:image/png;base64,');
        expect($cashSubRes->json('data.approved_by'))->toBeNull();
        expect($cashSubRes->json('data.approver_signature'))->toBeNull();

        $cashSoPdf = (string) $this->withHeaders(['Host' => 'app.japra.com'])
            ->get("https://app.japra.com/api/sales/orders/{$cashSoId}/pdf")
            ->assertStatus(200)
            ->assertHeader('Content-Type', 'application/pdf')
            ->getContent();
        expect($cashSoPdf)->toStartWith('%PDF-1.4')
            ->and($cashSoPdf)->toContain('AUTO-CONFIRMED')
            ->and($cashSoPdf)->toContain('/ImCreator')
            ->and($cashSoPdf)->not->toContain('/ImApprover');

        // 5. Branch Manager saves signature & approves CREDIT SO -> both signatures embedded on PDF
        $loginAs($this, $bmEmail);
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/profile/security/signature', [
                'signature_data_url' => $makeSig(90, 20, 40),
            ])
            ->assertStatus(200);

        $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
            ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", [
                'version' => 1,
                'decision_notes' => 'Approved credit SO',
            ])
            ->assertStatus(200);

        $approvedSoDetail = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/orders/{$creditSoId}")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'CONFIRMED');
        expect($approvedSoDetail->json('data.creator_signature'))->toStartWith('data:image/png;base64,');
        expect($approvedSoDetail->json('data.approver_signature'))->toStartWith('data:image/png;base64,');

        $approvedSoPdf = (string) $this->withHeaders(['Host' => 'app.japra.com'])
            ->get("https://app.japra.com/api/sales/orders/{$creditSoId}/pdf")
            ->assertStatus(200)
            ->getContent();
        expect($approvedSoPdf)->toStartWith('%PDF-1.4')
            ->and($approvedSoPdf)->not->toContain('(PENDING APPROVAL) Tj')
            ->and($approvedSoPdf)->toContain('/ImCreator')
            ->and($approvedSoPdf)->toContain('/ImApprover')
            ->and($approvedSoPdf)->toContain('(PREPARED BY) Tj')
            ->and($approvedSoPdf)->toContain('(APPROVED BY) Tj')
            ->and($approvedSoPdf)->toContain('(CUSTOMER ACCEPTANCE) Tj');

        // 6. Cross-branch Sales Staff receives 404 SO_NOT_FOUND (S-02 scoped lookup prevents UUID existence oracle)
        $loginAs($this, $salesBEmail);
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/orders/{$creditSoId}/pdf")
            ->assertNotFound()
            ->assertJsonPath('error', 'SO_NOT_FOUND');
    });
});
