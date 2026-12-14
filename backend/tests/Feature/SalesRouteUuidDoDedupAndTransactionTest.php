<?php

declare(strict_types=1);

use App\Actions\Inventory\DispatchDeliveryOrderAction;
use App\Actions\Sales\ManageSalesQuotationAction;
use App\Actions\Sales\UpsertCustomerAction;
use App\Http\Requests\Inventory\DispatchDeliveryOrderRequest;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\SalesOrder;
use App\Models\SalesOrderLine;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Mail\Events\MessageSending;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Route as RouteFacade;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

function setupW25bSalesTenant(): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-w25b-{$run}@japra-test.id";

    $signup = test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT W25b Sales Test {$run}",
            'full_name' => 'Admin W25b',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'w25b-'.substr($tenantId, 0, 6);

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT W25b Sales Test {$run}",
            'display_name' => "PT W25b Sales Test {$run}",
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
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'SALES_STAFF', 'WAREHOUSE_STAFF'],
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
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertOk();

    $prodRes = test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'SKU-W25B-01',
            'name' => 'Produk Uji Email',
            'base_uom' => 'PCS',
            'default_sell_price' => 50000,
        ])
        ->assertCreated();
    $productId = (string) ($prodRes->json('data.id') ?? $prodRes->json('product.id'));

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

    $rolesRes = test()->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles')
        ->assertOk();
    $rolesByCode = collect($rolesRes->json('roles'))->keyBy('code');

    $salesEmail = "sales-w25b-{$run}@japra-test.id";
    $memberRes = test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Sales Staff W25b',
            'credential_method' => 'EMAIL',
            'email' => $salesEmail,
            'password' => 'StrongPass#2026',
            'role_ids' => [(string) $rolesByCode['SALES_STAFF']['id']],
            'branch_id' => $branchId,
        ])
        ->assertCreated();
    $salesUserId = (string) $memberRes->json('member.id');

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    test()->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $salesEmail,
            'password' => 'StrongPass#2026',
        ])
        ->assertOk();

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'product_id' => $productId,
        'sales_user_id' => $salesUserId,
    ];
}

it('enforces UUID route constraints on all Sales, Public Sales PDF, and DO Return routes (B-06)', function (): void {
    $expectedParams = [
        'api/public/sales/quotations/{quotationId}/pdf' => 'quotationId',
        'api/inventory/delivery-orders/{deliveryOrderId}' => 'deliveryOrderId',
        'api/inventory/delivery-orders/returns/{creditNoteId}/receive' => 'creditNoteId',
        'api/sales/customers/{customerId}' => 'customerId',
        'api/sales/quotations/{quotationId}' => 'quotationId',
        'api/sales/quotations/{quotationId}/pdf' => 'quotationId',
        'api/sales/quotations/{quotationId}/send-email' => 'quotationId',
        'api/sales/quotations/{quotationId}/whatsapp-link' => 'quotationId',
        'api/sales/quotations/{quotationId}/convert' => 'quotationId',
        'api/sales/quotations/{quotationId}/cancel' => 'quotationId',
        'api/sales/orders/{soId}' => 'soId',
        'api/sales/orders/{soId}/pdf' => 'soId',
        'api/sales/orders/{soId}/submit' => 'soId',
        'api/sales/orders/{soId}/cancel' => 'soId',
        'api/sales/invoices/{invoiceId}' => 'invoiceId',
        'api/sales/invoices/{invoiceId}/ar-reference-context' => 'invoiceId',
        'api/sales/invoices/{invoiceId}/pdf' => 'invoiceId',
        'api/sales/invoices/{invoiceId}/issue' => 'invoiceId',
        'api/sales/invoices/{invoiceId}/cancel' => 'invoiceId',
        'api/sales/invoices/{invoiceId}/verify-ar' => 'invoiceId',
        'api/sales/invoices/{invoiceId}/request-ar-verification' => 'invoiceId',
        'api/sales/credit-notes/{cnId}' => 'cnId',
        'api/sales/credit-notes/{cnId}/pdf' => 'cnId',
        'api/sales/credit-notes/{cnId}/submit' => 'cnId',
        'api/sales/credit-notes/{cnId}/cancel' => 'cnId',
        'api/sales/credit-notes/{cnId}/post' => 'cnId',
    ];

    /** @var array<string, list<Route>> $routesByUri */
    $routesByUri = [];
    foreach (RouteFacade::getRoutes()->getRoutes() as $route) {
        $routesByUri[$route->uri()][] = $route;
    }

    foreach ($expectedParams as $uri => $param) {
        expect($routesByUri)->toHaveKey($uri);
        foreach ($routesByUri[$uri] as $route) {
            expect($route->wheres)->toHaveKey($param);
            $pattern = '/^'.str_replace('/', '\\/', (string) $route->wheres[$param]).'$/';
            expect(preg_match($pattern, 'not-a-uuid'))->toBe(0);
            expect(preg_match($pattern, '01900000-0000-7000-8000-000000000001'))->toBe(1);
        }
    }

    test()->get('https://app.japra.com/api/public/sales/quotations/not-a-uuid/pdf')
        ->assertNotFound();
});

it('rejects duplicate sales_order_line_id on DO request and aggregates duplicates in action (B-18)', function (): void {
    $soId = Uuid::v7()->toRfc4122();
    $lineId = Uuid::v7()->toRfc4122();

    $request = new DispatchDeliveryOrderRequest;
    $validator = Validator::make([
        'sales_order_id' => $soId,
        'lines' => [
            ['sales_order_line_id' => $lineId, 'qty' => 3],
            ['sales_order_line_id' => $lineId, 'qty' => 4],
        ],
    ], $request->rules());

    expect($validator->fails())->toBeTrue();
    expect($validator->errors()->has('lines.0.sales_order_line_id') || $validator->errors()->has('lines.1.sales_order_line_id'))
        ->toBeTrue();

    // Action-level defense-in-depth: duplicate line IDs are aggregated and capped at remaining qty.
    $soLine = new SalesOrderLine;
    $soLine->forceFill([
        'id' => $lineId,
        'ordered_qty' => '5.0000',
        'delivered_qty' => '1.0000',
    ]);

    $so = new SalesOrder;
    $so->setRelation('lines', new EloquentCollection([$soLine]));

    /** @var DispatchDeliveryOrderAction $action */
    $action = app(DispatchDeliveryOrderAction::class);
    $method = new ReflectionMethod($action, 'buildRequestedLineMap');

    /** @var list<array{line: SalesOrderLine, qty: float}> $mapped */
    $mapped = $method->invoke($action, $so, [
        ['sales_order_line_id' => $lineId, 'qty' => 3],
        ['sales_order_line_id' => $lineId, 'qty' => 3],
    ]);

    expect($mapped)->toHaveCount(1);
    expect($mapped[0]['line']->id)->toBe($lineId);
    expect($mapped[0]['qty'])->toBe(4.0);
});

describe('PostgreSQL RLS integration', function (): void {
    beforeEach(function (): void {
        if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
            $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
        }

        Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
        Cache::flush();
    });

    it('rolls back credit-limit ApprovalItem atomically if customer update fails (B-19)', function (): void {
        $ctx = setupW25bSalesTenant();

        $custRes = test()->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-W25B-01',
            'name' => 'PT Uji Atomik',
            'pic_name' => 'Budi Atomik',
            'phone_number' => '081234567890',
            'contact_email' => 'atomic@customer.test',
            'credit_limit' => 1000000,
        ])->assertCreated();
        $customerId = (string) ($custRes->json('data.id') ?? $custRes->json('customer.id'));

        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
        $tenant = Tenant::query()->findOrFail($ctx['tenant_id']);
        $branch = Branch::query()->findOrFail($ctx['branch_id']);
        $actor = User::query()->findOrFail($ctx['sales_user_id']);
        $customer = Customer::query()->findOrFail($customerId);

        // Force a failure right after approvalWorkflow->submit() during customer save inside DB::transaction().
        $triggerFailure = true;
        Customer::updating(static function () use (&$triggerFailure): void {
            if ($triggerFailure) {
                throw new RuntimeException('Simulated customer save failure after approval submit');
            }
        });

        /** @var UpsertCustomerAction $action */
        $action = app(UpsertCustomerAction::class);

        try {
            expect(fn () => $action->update($tenant, $branch, $actor, $customer, [
                'credit_limit' => 5000000,
            ]))->toThrow(RuntimeException::class, 'Simulated customer save failure after approval submit');
        } finally {
            $triggerFailure = false;
        }

        // ApprovalItem created by approvalWorkflow->submit() must be rolled back (no orphan).
        $orphanCount = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->where('subject_type', 'CUSTOMER_CREDIT_LIMIT')
            ->where('subject_id', $customer->id)
            ->count();
        expect($orphanCount)->toBe(0);

        $freshCustomer = $customer->fresh();
        expect((string) $freshCustomer?->credit_limit_change_status)->toBe('NONE');
        expect((float) $freshCustomer?->credit_limit)->toBe(1000000.0);
    });

    it('dispatches quotation PDF generation and email inside DB::afterCommit outside transaction (B-20)', function (): void {
        $ctx = setupW25bSalesTenant();

        $custRes = test()->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-W25B-02',
            'name' => 'PT Uji Email AfterCommit',
            'pic_name' => 'Siti Email',
            'phone_number' => '081234567891',
            'contact_email' => 'buyer@aftercommit.test',
            'credit_limit' => 5000000,
        ])->assertCreated();
        $customerId = (string) ($custRes->json('data.id') ?? $custRes->json('customer.id'));

        $sqRes = test()->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/sales/quotations', [
            'customer_id' => $customerId,
            'valid_until' => now()->addDays(7)->toDateString(),
            'lines' => [
                [
                    'product_id' => $ctx['product_id'],
                    'uom_name' => 'PCS',
                    'qty' => 2,
                    'unit_price' => 50000,
                ],
            ],
        ])->assertCreated();
        $sqId = (string) ($sqRes->json('data.id') ?? $sqRes->json('quotation.id'));

        config(['mail.default' => 'array']);
        $observedTransactionLevel = null;
        $sentCount = 0;

        Event::listen(MessageSending::class, static function (MessageSending $event) use (&$observedTransactionLevel, &$sentCount): void {
            $observedTransactionLevel = DB::transactionLevel();
            $sentCount++;
        });

        DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
        $tenant = Tenant::query()->findOrFail($ctx['tenant_id']);
        $actor = User::query()->findOrFail($ctx['sales_user_id']);
        $sq = SalesQuotation::query()->findOrFail($sqId);

        /** @var ManageSalesQuotationAction $action */
        $action = app(ManageSalesQuotationAction::class);
        $res = $action->sendEmail($tenant, $actor, $sq, ['recipient_email' => 'buyer@aftercommit.test']);

        expect($res['ok'])->toBeTrue();
        expect($sentCount)->toBe(1);
        expect($observedTransactionLevel)->toBe(0);
    });
});
