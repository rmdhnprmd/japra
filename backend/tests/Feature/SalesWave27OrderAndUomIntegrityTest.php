<?php

declare(strict_types=1);

use App\Models\ApprovalItem;
use App\Models\BranchProductStock;
use App\Models\Customer;
use App\Models\Product;
use App\Models\ProductUom;
use App\Models\Role;
use App\Models\SalesOrder;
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

function w27EnsurePostgresReady(mixed $test): void
{
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $test->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
}

function w27LoginAs(mixed $test, string $email): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout', []);
    $test->flushSession();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])
        ->assertOk();
}

/**
 * @return array{tenant_id: string, business_unit_id: string, branch_id: string, sales_email: string, bm_email: string, customer_id: string}
 */
function w27BootstrapWorkspace(mixed $test): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-w27-{$run}@japra-test.id";

    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT W27 Test {$run}",
            'full_name' => 'Admin W27',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'w27-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT W27 Test {$run}",
            'display_name' => "PT W27 Test {$run}",
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertOk();

    $buId = (string) $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
            'unit_type' => 'RETAIL',
        ])
        ->assertOk()
        ->json('business_unit.id');

    $branchId = (string) $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])
        ->assertOk()
        ->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'SALES', 'FINANCE', 'INVENTORY'],
            'active_roles' => ['BRANCH_MANAGER', 'SALES_STAFF', 'ACCOUNTANT', 'WAREHOUSE_STAFF'],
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
    $bmRole = Role::query()->where('tenant_id', $tenantId)->where('code', 'BRANCH_MANAGER')->firstOrFail();

    $salesEmail = "sales-w27-{$run}@japra-test.id";
    $salesUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Sales W27',
        'email' => $salesEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $salesUser->roles()->attach($salesRole->id, ['tenant_id' => $tenantId]);

    $bmEmail = "bm-w27-{$run}@japra-test.id";
    $bmUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Branch Manager W27',
        'email' => $bmEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $bmUser->roles()->attach($bmRole->id, ['tenant_id' => $tenantId]);

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'CUST-W27-01',
        'name' => 'PT Customer W27',
        'pic_name' => 'Budi',
        'contact_email' => 'budi@w27.test',
        'phone_number' => '081234567890',
        'payment_terms_days' => 30,
        'credit_limit' => '500000.0000',
    ]);

    w27LoginAs($test, $salesEmail);

    return [
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'branch_id' => $branchId,
        'sales_email' => $salesEmail,
        'bm_email' => $bmEmail,
        'customer_id' => $customer->id,
    ];
}

function w27CreateStockedProduct(
    string $tenantId,
    string $buId,
    string $branchId,
    string $sku,
    string $name,
    ?string $id = null,
    string $onHand = '50.0000',
): Product {
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);

    $product = Product::create([
        'id' => $id ?? Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'sku' => $sku,
        'name' => $name,
        'base_uom' => 'PCS',
        'default_sell_price' => '100000.0000',
        'tax_rate' => '0.1100',
        'is_stock_tracked' => true,
        'is_sample_data' => false,
    ]);

    BranchProductStock::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'product_id' => $product->id,
        'on_hand_qty' => $onHand,
        'committed_qty' => '0.0000',
        'in_transit_qty' => '0.0000',
        'avg_unit_cost' => '50000.0000',
    ]);

    return $product;
}

it('blocks SO submission for soft-deleted customer and forwards credit override metadata and notes to Approval Inbox (B-22)', function (): void {
    w27EnsurePostgresReady($this);
    $ctx = w27BootstrapWorkspace($this);

    $product = w27CreateStockedProduct($ctx['tenant_id'], $ctx['business_unit_id'], $ctx['branch_id'], 'SKU-W27-CR', 'Barang Credit W27');

    // Create over-limit CREDIT SO (10 * 100,000 * 1.11 = 1,110,000 > credit_limit 500,000, below manager_limit)
    $creditSoId = (string) $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/orders', [
            'customer_id' => $ctx['customer_id'],
            'payment_terms_type' => 'CREDIT',
            'lines' => [[
                'product_id' => $product->id,
                'uom_name' => 'PCS',
                'ordered_qty' => 10,
                'unit_price' => 100000,
                'tax_rate' => 0.11,
            ]],
        ])
        ->assertCreated()
        ->json('data.id');

    // Plain submit hits 422 CREDIT_LIMIT_EXCEEDED
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/orders/{$creditSoId}/submit")
        ->assertStatus(422)
        ->assertJsonPath('error', 'CREDIT_LIMIT_EXCEEDED');

    // Escalated override submit with notes forwards metadata + has_anomaly_flag without breaking Tier 1 BM review
    $submitRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/orders/{$creditSoId}/submit", [
            'escalate_credit_override' => true,
            'notes' => 'Disetujui lisan oleh direktur customer',
        ])
        ->assertOk()
        ->assertJsonPath('data.status', 'PENDING_APPROVAL');

    $approvalId = (string) $submitRes->json('approval_item_id');
    expect($approvalId)->not->toBe('');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $approvalItem = ApprovalItem::query()->where('tenant_id', $ctx['tenant_id'])->findOrFail($approvalId);

    expect($approvalItem->has_anomaly_flag)->toBeTrue()
        ->and($approvalItem->subject_summary)->toContain('[CREDIT OVERRIDE:')
        ->and($approvalItem->subject_summary)->toContain('Notes: Disetujui lisan oleh direktur customer')
        ->and($approvalItem->action_payload['credit_override'] ?? null)->toBeTrue()
        ->and($approvalItem->action_payload['escalate_credit_override'] ?? null)->toBeTrue()
        ->and($approvalItem->action_payload['submission_notes'] ?? null)->toBe('Disetujui lisan oleh direktur customer')
        ->and($approvalItem->action_payload['credit_exposure']['credit_limit_exceeded'] ?? null)->toBeTrue()
        ->and((float) ($approvalItem->action_payload['credit_exposure']['excess_amount'] ?? 0))->toBe(610000.0);

    // Branch Manager sees anomaly/bulk_eligible=false in inbox item and can still approve individually
    w27LoginAs($this, $ctx['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/approvals/{$approvalId}")
        ->assertOk()
        ->assertJsonPath('item.has_anomaly_flag', true)
        ->assertJsonPath('item.bulk_eligible', false);

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Credit override reviewed & approved by BM',
        ])
        ->assertOk();

    // Soft-deleted customer must fail SO submission with 422 CUSTOMER_DELETED and zero stock reservation
    w27LoginAs($this, $ctx['sales_email']);
    $deletedCustomerSoId = (string) $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/orders', [
            'customer_id' => $ctx['customer_id'],
            'payment_terms_type' => 'CREDIT',
            'lines' => [[
                'product_id' => $product->id,
                'uom_name' => 'PCS',
                'ordered_qty' => 2,
                'unit_price' => 100000,
                'tax_rate' => 0.11,
            ]],
        ])
        ->assertCreated()
        ->json('data.id');

    DB::connection('pgsql_super_admin')->table('customers')
        ->where('id', $ctx['customer_id'])
        ->update(['deleted_at' => now()]);

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/orders/{$deletedCustomerSoId}/submit", [
            'escalate_credit_override' => true,
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'CUSTOMER_DELETED');

    $committedAfterBlocked = (float) DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('branch_id', $ctx['branch_id'])
        ->where('product_id', $product->id)
        ->value('committed_qty');
    // Only the 10 units from the earlier approved SO should be committed.
    expect($committedAfterBlocked)->toBe(10.0);
});

it('acquires stock row locks in ascending product_id order on SO submit and rejection release (B-22)', function (): void {
    w27EnsurePostgresReady($this);
    $ctx = w27BootstrapWorkspace($this);

    $productLowId = '01900000-0000-7000-8000-000000000001';
    $productHighId = '01900000-0000-7000-8000-000000000009';

    w27CreateStockedProduct($ctx['tenant_id'], $ctx['business_unit_id'], $ctx['branch_id'], 'SKU-LOW', 'Produk Low UUID', $productLowId);
    w27CreateStockedProduct($ctx['tenant_id'], $ctx['business_unit_id'], $ctx['branch_id'], 'SKU-HIGH', 'Produk High UUID', $productHighId);

    // Intentionally put High UUID before Low UUID in SO lines
    $soId = (string) $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/orders', [
            'customer_id' => $ctx['customer_id'],
            'payment_terms_type' => 'CREDIT',
            'lines' => [
                [
                    'product_id' => $productHighId,
                    'uom_name' => 'PCS',
                    'ordered_qty' => 2,
                    'unit_price' => 50000,
                    'tax_rate' => 0.11,
                ],
                [
                    'product_id' => $productLowId,
                    'uom_name' => 'PCS',
                    'ordered_qty' => 3,
                    'unit_price' => 50000,
                    'tax_rate' => 0.11,
                ],
            ],
        ])
        ->assertCreated()
        ->json('data.id');

    $extractStockLockOrder = static function (array $queries): array {
        $lockedProducts = [];
        foreach ($queries as $entry) {
            $sql = strtolower((string) ($entry['query'] ?? ''));
            if (str_contains($sql, 'from "branch_product_stocks"') && str_contains($sql, 'for update')) {
                foreach (($entry['bindings'] ?? []) as $binding) {
                    if (is_string($binding) && preg_match('/^01900000-0000-7000-8000-00000000000[19]$/', $binding) === 1) {
                        $lockedProducts[] = $binding;
                    }
                }
            }
        }

        return $lockedProducts;
    };

    DB::connection()->flushQueryLog();
    DB::connection()->enableQueryLog();

    $submitRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/sales/orders/{$soId}/submit")
        ->assertOk()
        ->assertJsonPath('data.status', 'PENDING_APPROVAL');

    $reserveLockOrder = $extractStockLockOrder(DB::connection()->getQueryLog());
    DB::connection()->disableQueryLog();

    expect($reserveLockOrder)->toBe([$productLowId, $productHighId]);

    $approvalId = (string) $submitRes->json('approval_item_id');

    w27LoginAs($this, $ctx['bm_email']);
    DB::connection()->flushQueryLog();
    DB::connection()->enableQueryLog();

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/reject", [
            'version' => 1,
            'decision_notes' => 'Reject to verify stock lock release order',
        ])
        ->assertOk();

    $releaseLockOrder = $extractStockLockOrder(DB::connection()->getQueryLog());
    DB::connection()->disableQueryLog();

    expect($releaseLockOrder)->toBe([$productLowId, $productHighId]);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    expect(SalesOrder::query()->findOrFail($soId)->status)->toBe('CANCELLED');
});

it('eager-loads product UoMs without N+1 queries and rejects unknown non-empty UoMs on quotations and orders (O-02)', function (): void {
    w27EnsurePostgresReady($this);
    $ctx = w27BootstrapWorkspace($this);

    $uomNames = ['BOX', 'PACK', 'CASE', 'TRAY', 'BUNDLE'];
    $products = [];

    foreach ($uomNames as $index => $uomName) {
        $product = w27CreateStockedProduct(
            $ctx['tenant_id'],
            $ctx['business_unit_id'],
            $ctx['branch_id'],
            "SKU-UOM-{$index}",
            "Produk UOM {$index}",
        );

        ProductUom::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $ctx['tenant_id'],
            'product_id' => $product->id,
            'uom_name' => $uomName,
            'conversion_to_base' => (string) ($index + 2),
        ]);

        $products[] = ['product' => $product, 'uom' => $uomName];
    }

    $validUntil = now('Asia/Jakarta')->addDays(7)->toDateString();

    // 1. Unknown UoM rejected on Quotation create & update (without deleting existing lines)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/sales/quotations', [
            'customer_id' => $ctx['customer_id'],
            'valid_until' => $validUntil,
            'lines' => [[
                'product_id' => $products[0]['product']->id,
                'uom_name' => 'PALLET_UNKNOWN',
                'qty' => 2,
                'unit_price' => 100000,
            ]],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_PRODUCT_UOM');

    // Create valid 5-line Quotation and verify <= 1 query hits product_uoms
    $sqLines = array_map(static fn (array $item): array => [
        'product_id' => $item['product']->id,
        'uom_name' => $item['uom'],
        'qty' => 1,
        'unit_price' => 100000,
    ], $products);

    DB::connection()->flushQueryLog();
    DB::connection()->enableQueryLog();

    $sqRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/sales/quotations', [
            'customer_id' => $ctx['customer_id'],
            'valid_until' => $validUntil,
            'lines' => $sqLines,
        ])
        ->assertCreated();

    $sqUomQueries = array_values(array_filter(
        DB::connection()->getQueryLog(),
        static fn (array $entry): bool => str_contains(strtolower((string) ($entry['query'] ?? '')), 'product_uoms'),
    ));
    DB::connection()->disableQueryLog();

    expect(count($sqUomQueries))->toBe(1);
    $sqId = (string) $sqRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$sqId}", [
            'lines' => [[
                'product_id' => $products[0]['product']->id,
                'uom_name' => 'UNKNOWN_UOM',
                'qty' => 1,
                'unit_price' => 100000,
            ]],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_PRODUCT_UOM');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/quotations/{$sqId}")
        ->assertOk()
        ->assertJsonCount(5, 'data.lines');

    // 2. Unknown UoM rejected on SO create & update (without deleting existing lines)
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/orders', [
            'customer_id' => $ctx['customer_id'],
            'payment_terms_type' => 'CASH',
            'lines' => [[
                'product_id' => $products[0]['product']->id,
                'uom_name' => 'PALLET_UNKNOWN',
                'ordered_qty' => 2,
                'unit_price' => 100000,
            ]],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_PRODUCT_UOM');

    $soLines = array_map(static fn (array $item): array => [
        'product_id' => $item['product']->id,
        'uom_name' => $item['uom'],
        'ordered_qty' => 1,
        'unit_price' => 100000,
    ], $products);

    DB::connection()->flushQueryLog();
    DB::connection()->enableQueryLog();

    $soRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/orders', [
            'customer_id' => $ctx['customer_id'],
            'payment_terms_type' => 'CASH',
            'lines' => $soLines,
        ])
        ->assertCreated();

    $soUomQueries = array_values(array_filter(
        DB::connection()->getQueryLog(),
        static fn (array $entry): bool => str_contains(strtolower((string) ($entry['query'] ?? '')), 'product_uoms'),
    ));
    DB::connection()->disableQueryLog();

    expect(count($soUomQueries))->toBe(1);
    $soId = (string) $soRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/orders/{$soId}", [
            'lines' => [[
                'product_id' => $products[0]['product']->id,
                'uom_name' => 'UNKNOWN_UOM',
                'ordered_qty' => 1,
                'unit_price' => 100000,
            ]],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_PRODUCT_UOM');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/orders/{$soId}")
        ->assertOk()
        ->assertJsonCount(5, 'data.lines');
});
