<?php

declare(strict_types=1);

use App\Models\Customer;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Shared\Documents\DocumentReminderService;
use App\Services\Shared\Documents\DocumentReminderTarget;
use App\Services\Shared\Documents\DocumentResponsibilityResult;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

function setupW26bTenant(): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-w26b-{$run}@japra-test.id";

    $signup = test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT W26b Opt Test {$run}",
            'full_name' => 'Admin W26b',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'w26b-'.substr($tenantId, 0, 6);

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT W26b Opt Test {$run}",
            'display_name' => "PT W26b Opt Test {$run}",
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

    $prodRes = test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => "SKU-W26B-{$run}",
            'name' => 'Produk W26b',
            'base_uom' => 'PCS',
            'default_purchase_price' => 50000,
            'default_sell_price' => 100000,
            'tax_rate' => 0.11,
        ])
        ->assertCreated();
    $productId = (string) $prodRes->json('data.id');

    DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $tenantId)
        ->where('branch_id', $branchId)
        ->where('product_id', $productId)
        ->update(['on_hand_qty' => '50.0000']);

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'product_id' => $productId,
        'admin_email' => $adminEmail,
    ];
}

describe('PostgreSQL RLS integration (W2.6b Query & Reminder Optimizations)', function (): void {
    beforeEach(function (): void {
        if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
            $this->markTestSkipped('PostgreSQL RLS test harness is not ready.');
        }

        Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
        Cache::flush();
    });

    it('batch-aggregates open AR exposure in constant queries on GET /api/sales/customers (P-01)', function (): void {
        $fx = setupW26bTenant();
        $tenantId = $fx['tenant_id'];
        $branchId = $fx['branch_id'];
        $productId = $fx['product_id'];

        $customerIds = [];
        for ($i = 1; $i <= 5; $i++) {
            $res = $this->withHeaders(['Host' => 'app.japra.com'])
                ->postJson('https://app.japra.com/api/sales/customers', [
                    'code' => "CUST-P01-0{$i}",
                    'name' => "PT Pelanggan P01 {$i}",
                    'pic_name' => "PIC {$i}",
                    'phone_number' => "0812345000{$i}",
                    'contact_email' => "cust{$i}@p01.test",
                    'credit_limit' => 5000000,
                    'payment_terms_days' => 30,
                ])
                ->assertCreated();
            $customerIds[] = (string) $res->json('data.id');
        }

        // Create a manual ISSUED invoice for customer 1 (subtotal 100k + 11% tax = 111,000)
        $this->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'customer_id' => $customerIds[0],
            'due_date' => now()->addDays(14)->toDateString(),
            'lines' => [
                ['product_id' => $productId, 'description' => 'Produk W26b', 'qty' => 1, 'unit_price' => 100000, 'tax_rate' => 0.11],
            ],
        ])->assertCreated();

        // Create and submit a CREDIT SO for customer 2 (200k + 11% tax = 222,000)
        $soRes = $this->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/orders', [
            'branch_id' => $branchId,
            'customer_id' => $customerIds[1],
            'payment_terms_type' => 'CREDIT',
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 2, 'unit_price' => 100000, 'tax_rate' => 0.11],
            ],
        ])->assertCreated();

        $this->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson("https://app.japra.com/api/sales/orders/{$soRes->json('data.id')}/submit")
            ->assertOk();

        // Enable query log around GET /api/sales/customers?page=1&per_page=10
        DB::flushQueryLog();
        DB::enableQueryLog();

        $listRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/sales/customers?page=1&per_page=10')
            ->assertOk();

        $queries = DB::getQueryLog();
        DB::disableQueryLog();

        $invoiceExposureQueries = array_filter(
            $queries,
            static fn (array $q): bool => str_contains($q['query'], 'sales_invoices') && str_contains($q['query'], 'group by'),
        );
        $orderExposureQueries = array_filter(
            $queries,
            static fn (array $q): bool => str_contains($q['query'], 'sales_orders') && str_contains($q['query'], 'group by'),
        );

        expect(count($invoiceExposureQueries))->toBe(1)
            ->and(count($orderExposureQueries))->toBe(1);

        $rowsById = collect($listRes->json('data'))->keyBy('id');
        expect((float) $rowsById[$customerIds[0]]['open_ar_balance'])->toBe(111000.0)
            ->and((float) $rowsById[$customerIds[0]]['available_credit'])->toBe(4889000.0)
            ->and((float) $rowsById[$customerIds[1]]['open_ar_balance'])->toBe(222000.0)
            ->and((float) $rowsById[$customerIds[2]]['open_ar_balance'])->toBe(0.0);

        // Verify parity between openArExposureMap() and single openArExposure()
        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
        $support = app(SalesDocumentSupportService::class);
        $batch = $support->openArExposureMap($tenantId, $customerIds);
        foreach ($customerIds as $cid) {
            expect($batch[$cid])->toBe($support->openArExposure($tenantId, $cid));
        }
    });

    it('prefetches products with 422 INVALID_PRODUCT on SO/Quotation and paginates Delivery Orders (O-09)', function (): void {
        $fx = setupW26bTenant();
        $branchId = $fx['branch_id'];
        $productId = $fx['product_id'];
        $missingProductId = Uuid::v7()->toRfc4122();

        $custRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/sales/customers', [
                'code' => 'CUST-O09-01',
                'name' => 'PT Pelanggan O09',
                'pic_name' => 'PIC O09',
                'phone_number' => '08129998887',
                'contact_email' => 'o09@test.id',
                'credit_limit' => 5000000,
                'payment_terms_days' => 30,
            ])
            ->assertCreated();
        $customerId = (string) $custRes->json('data.id');

        // Invalid product on SO create -> 422 INVALID_PRODUCT (not 404)
        $this->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/orders', [
            'branch_id' => $branchId,
            'customer_id' => $customerId,
            'payment_terms_type' => 'CASH',
            'lines' => [
                ['product_id' => $missingProductId, 'ordered_qty' => 1, 'unit_price' => 100000],
            ],
        ])->assertStatus(422)
            ->assertJsonPath('error', 'INVALID_PRODUCT');

        // Invalid product on Quotation create -> 422 INVALID_PRODUCT
        $this->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/quotations', [
            'branch_id' => $branchId,
            'customer_id' => $customerId,
            'valid_until' => now()->addDays(7)->toDateString(),
            'lines' => [
                ['product_id' => $missingProductId, 'qty' => 1, 'unit_price' => 100000],
            ],
        ])->assertStatus(422)
            ->assertJsonPath('error', 'INVALID_PRODUCT');

        // Valid Quotation + invalid update preserves existing lines
        $quoRes = $this->withHeaders([
            'Host' => 'app.japra.com',
            'Idempotency-Key' => Uuid::v7()->toRfc4122(),
        ])->postJson('https://app.japra.com/api/sales/quotations', [
            'branch_id' => $branchId,
            'customer_id' => $customerId,
            'valid_until' => now()->addDays(7)->toDateString(),
            'lines' => [
                ['product_id' => $productId, 'qty' => 2, 'unit_price' => 100000],
            ],
        ])->assertCreated();
        $quoId = (string) $quoRes->json('data.id');

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->patchJson("https://app.japra.com/api/sales/quotations/{$quoId}", [
                'lines' => [
                    ['product_id' => $missingProductId, 'qty' => 1, 'unit_price' => 100000],
                ],
            ])
            ->assertStatus(422)
            ->assertJsonPath('error', 'INVALID_PRODUCT');

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/sales/quotations/{$quoId}")
            ->assertOk()
            ->assertJsonCount(1, 'data.lines');

        // Create 2 confirmed CASH SOs, then dispatch 2 Delivery Orders as Warehouse Staff (STRICT SoD)
        $soPairs = [];
        for ($i = 1; $i <= 2; $i++) {
            $so = $this->withHeaders([
                'Host' => 'app.japra.com',
                'Idempotency-Key' => Uuid::v7()->toRfc4122(),
            ])->postJson('https://app.japra.com/api/sales/orders', [
                'branch_id' => $branchId,
                'customer_id' => $customerId,
                'payment_terms_type' => 'CASH',
                'lines' => [
                    ['product_id' => $productId, 'ordered_qty' => 1, 'unit_price' => 100000],
                ],
            ])->assertCreated();
            $soId = (string) $so->json('data.id');
            $soLineId = (string) $so->json('data.lines.0.id');

            $this->withHeaders([
                'Host' => 'app.japra.com',
                'Idempotency-Key' => Uuid::v7()->toRfc4122(),
            ])->postJson("https://app.japra.com/api/sales/orders/{$soId}/submit")
                ->assertOk();

            $soPairs[] = ['so_id' => $soId, 'line_id' => $soLineId, 'courier' => $i === 1 ? 'JNE-EXPRESS' : 'SICEPAT'];
        }

        // Create and log in as Warehouse Staff to dispatch DOs without violating STRICT SoD
        $tenantId = $fx['tenant_id'];
        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
        Customer::query()->where('id', $customerId)->update([
            'pic_name' => 'Budi Santoso',
            'avatar_data_url' => 'data:image/png;base64,iVBORw0KGgo=',
        ]);
        $whsRole = Role::query()->where('tenant_id', $tenantId)->where('code', 'WAREHOUSE_STAFF')->firstOrFail();
        $whsEmail = 'whs-o09@japra-test.id';
        $whsUser = User::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'full_name' => 'Warehouse O09',
            'email' => $whsEmail,
            'avatar_data_url' => 'data:image/png;base64,iVBORw0KGgo=',
            'password_hash' => Hash::make('StrongPass#2026'),
            'status' => 'ACTIVE',
        ]);
        $whsUser->roles()->attach($whsRole->id, ['tenant_id' => $tenantId]);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/logout')
            ->assertOk();
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/login/email', [
                'email' => $whsEmail,
                'password' => 'StrongPass#2026',
            ])
            ->assertOk();

        $doNumbers = [];
        $doIds = [];
        foreach ($soPairs as $pair) {
            $do = $this->withHeaders([
                'Host' => 'app.japra.com',
                'Idempotency-Key' => Uuid::v7()->toRfc4122(),
            ])->postJson('https://app.japra.com/api/inventory/delivery-orders', [
                'branch_id' => $branchId,
                'sales_order_id' => $pair['so_id'],
                'courier_name' => $pair['courier'],
                'lines' => [
                    ['sales_order_line_id' => $pair['line_id'], 'qty' => 1],
                ],
            ])->assertCreated();
            $doIds[] = (string) $do->json('data.id');
            $doNumbers[] = (string) $do->json('data.do_number');
        }

        // Paginate page=1&per_page=1 + verify status_counts
        $page1 = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/inventory/delivery-orders?page=1&per_page=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('pagination.current_page', 1)
            ->assertJsonPath('pagination.per_page', 1)
            ->assertJsonPath('pagination.total', 2)
            ->assertJsonPath('pagination.last_page', 2)
            ->assertJsonPath('pagination.has_more', true)
            ->assertJsonPath('status_counts.ALL', 2)
            ->assertJsonPath('status_counts.DISPATCHED', 2)
            ->assertJsonPath('status_counts.PARTIAL', 0)
            ->assertJsonPath('status_counts.HOLD', 0)
            ->assertJsonPath('data.0.customer_pic_name', 'Budi Santoso')
            ->assertJsonPath('data.0.customer_avatar_data_url', 'data:image/png;base64,iVBORw0KGgo=')
            ->assertJsonPath('data.0.dispatched_by_avatar_data_url', 'data:image/png;base64,iVBORw0KGgo=');

        expect($page1->json('data.0.do_number'))->toBeIn($doNumbers);

        $sku = (string) ($page1->json('data.0.lines.0.sku') ?? '');
        $sortedAsc = $doNumbers;
        sort($sortedAsc);
        $sortedDesc = array_reverse($sortedAsc);

        // Sort by do_number asc & desc
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/inventory/delivery-orders?sort=do_number&dir=asc')
            ->assertOk()
            ->assertJsonPath('data.0.do_number', $sortedAsc[0]);

        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/inventory/delivery-orders?sort=do_number&dir=desc')
            ->assertOk()
            ->assertJsonPath('data.0.do_number', $sortedDesc[0]);

        // Sort by customer, fulfillment, dispatched_at, and dispatched_by
        foreach (['customer&dir=asc', 'fulfillment&dir=desc', 'dispatched_at&dir=desc', 'dispatched_by&dir=asc'] as $sortQuery) {
            $this->withHeaders(['Host' => 'app.japra.com'])
                ->getJson("https://app.japra.com/api/inventory/delivery-orders?sort={$sortQuery}")
                ->assertOk()
                ->assertJsonCount(2, 'data');
        }

        // Search filter by courier / DO number
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/inventory/delivery-orders?q=JNE-EXPRESS&status=DISPATCHED')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.courier_name', 'JNE-EXPRESS');

        // Search filter by customer PIC name
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/inventory/delivery-orders?q=Budi+Santoso')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        // Search filter by dispatcher name
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/inventory/delivery-orders?q=Warehouse+O09')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        // Search filter by product SKU
        if ($sku !== '') {
            $this->withHeaders(['Host' => 'app.japra.com'])
                ->getJson('https://app.japra.com/api/inventory/delivery-orders?q='.urlencode($sku))
                ->assertOk()
                ->assertJsonCount(2, 'data');
        }

        // Status filter PARTIAL & HOLD preserve total counts
        foreach (['PARTIAL', 'HOLD'] as $emptyStatus) {
            $this->withHeaders(['Host' => 'app.japra.com'])
                ->getJson("https://app.japra.com/api/inventory/delivery-orders?status={$emptyStatus}")
                ->assertOk()
                ->assertJsonCount(0, 'data')
                ->assertJsonPath('status_counts.ALL', 2)
                ->assertJsonPath('status_counts.DISPATCHED', 2);
        }

        // Single Delivery Order detail endpoint with O2C trace + 404 on unknown UUID
        $firstDoId = $doIds[0];
        $detail = $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/inventory/delivery-orders/{$firstDoId}")
            ->assertOk()
            ->assertJsonPath('data.id', $firstDoId)
            ->assertJsonPath('data.do_number', $doNumbers[0])
            ->assertJsonPath('data.customer_id', $customerId)
            ->assertJsonPath('data.customer_pic_name', 'Budi Santoso')
            ->assertJsonPath('data.trace.flow_key', 'sales_o2c')
            ->assertJsonPath('data.trace.current_stage_key', 'delivery')
            ->assertJsonPath('data.trace.current_document_id', $firstDoId)
            ->assertJsonCount(1, 'data.lines');

        expect($detail->json('data.branch_code'))->not->toBeNull();
        expect($detail->json('data.customer_code'))->not->toBeNull();

        $missingDoId = Uuid::v7()->toRfc4122();
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson("https://app.japra.com/api/inventory/delivery-orders/{$missingDoId}")
            ->assertNotFound()
            ->assertJsonPath('error', 'DO_NOT_FOUND');
    });

    it('guards DocumentReminderService cooldown with cache lock and writes DOCUMENT_REMINDER_SENT audit log (O-10)', function (): void {
        $fx = setupW26bTenant();
        $tenantId = $fx['tenant_id'];
        $branchId = $fx['branch_id'];

        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
        /** @var Tenant $tenant */
        $tenant = Tenant::query()->findOrFail($tenantId);
        /** @var User $actor */
        $actor = User::query()->where('email', $fx['admin_email'])->firstOrFail();

        $recipient = User::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'full_name' => 'Recipient User',
            'email' => 'recipient-o10@japra-test.id',
            'password_hash' => Hash::make('StrongPass#2026'),
            'status' => 'ACTIVE',
        ]);

        $docId = Uuid::v7()->toRfc4122();
        $target = new DocumentReminderTarget(
            documentType: 'SALES_ORDER',
            documentId: $docId,
            documentNumber: 'SO-202612-9999',
            stageKey: 'approval',
            actionLabel: 'Approve Sales Order',
            actionUrl: "/sales/orders/{$docId}",
            branchId: $branchId,
            responsibility: new DocumentResponsibilityResult(
                actionLabel: 'Approve Sales Order',
                roleLabels: ['Branch Manager'],
                eligibleUsers: [],
                eligibleUserIds: [$recipient->id],
                totalEligibleCount: 1,
                isViewerEligible: false,
                sodRestricted: false,
            ),
        );

        /** @var DocumentReminderService $service */
        $service = app(DocumentReminderService::class);
        $lockKey = "reminder:{$tenantId}:SALES_ORDER:{$docId}:approval";

        // Simulate concurrent in-flight request holding the cache lock
        $heldLock = Cache::lock($lockKey, 10);
        expect($heldLock->get())->toBeTrue();

        try {
            $blocked = $service->sendReminder($tenant, $actor, $target, '127.0.0.1');
            expect($blocked['ok'])->toBeFalse()
                ->and($blocked['status'])->toBe(429)
                ->and($blocked['error'])->toBe('REMINDER_COOLDOWN_ACTIVE');
        } finally {
            $heldLock->release();
        }

        // Now unlocked: succeeds and writes DOCUMENT_REMINDER_SENT audit log
        $sent = $service->sendReminder($tenant, $actor, $target, '10.20.30.40');
        expect($sent['ok'])->toBeTrue()
            ->and($sent['recipient_count'])->toBe(1);

        $auditRow = DB::connection('pgsql_super_admin')
            ->table('activity_logs')
            ->where('tenant_id', $tenantId)
            ->where('event_type', 'DOCUMENT_REMINDER_SENT')
            ->where('target_id', $docId)
            ->first();

        expect($auditRow)->not->toBeNull()
            ->and($auditRow->actor_id)->toBe($actor->id)
            ->and($auditRow->branch_id)->toBe($branchId)
            ->and($auditRow->ip_address)->toBe('10.20.30.40');
    });
});
