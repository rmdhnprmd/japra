<?php

declare(strict_types=1);

use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use Illuminate\Database\ConnectionInterface;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function runAsCustomerDeleteTenant(string $tenantId, callable $callback): mixed
{
    $conn = DB::connection('pgsql_write');

    return $conn->transaction(static function () use ($conn, $tenantId, $callback): mixed {
        $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

        return $callback($conn);
    });
}

function bootstrapCustomerDeleteTenant(mixed $test, string $email, string $company): array
{
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Admin '.$company,
            'email' => $email,
            'password' => 'StrongPass#2026',
            'company_name' => $company,
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $userId = (string) $signup->json('user.id');
    $slug = strtolower(preg_replace('/[^a-z0-9]+/i', '-', $company).'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'CV',
            'sod_profile' => 'STRICT',
            'legal_name' => $company,
            'display_name' => $company,
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Unit Utama',
            'unit_type' => 'RETAIL',
        ])
        ->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Pusat',
            'code' => 'HQ-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['SALES', 'FINANCE'],
            'active_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT'],
        ])
        ->assertStatus(200);

    return [
        'tenant_id' => $tenantId,
        'branch_id' => (string) $step3->json('branch.id'),
        'user_id' => $userId,
    ];
}

it('soft-deletes a customer without active transactions, logs audit trail, and allows reusing the code', function (): void {
    $ctx = bootstrapCustomerDeleteTenant($this, 'owner-del1@example.test', 'PT Hapus Sukses');

    $createRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'branch_id' => $ctx['branch_id'],
            'code' => 'CUST-DEL-01',
            'name' => 'PT Customer Lama',
            'pic_name' => 'Andi Pratama',
            'contact_email' => 'andi@customerlama.test',
            'phone_number' => '081200001111',
            'payment_terms_days' => 30,
            'credit_limit' => 5000000,
        ]);
    $createRes->assertStatus(201);
    $customerId = (string) $createRes->json('data.id');

    $deleteRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/sales/customers/{$customerId}?branch_id={$ctx['branch_id']}");
    $deleteRes->assertStatus(200)
        ->assertJson([
            'status' => 'deleted',
            'customer_id' => $customerId,
        ]);

    // Hidden from active customer listing
    $listRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/customers');
    $listRes->assertStatus(200);
    expect(collect($listRes->json('data'))->pluck('id')->all())->not->toContain($customerId);

    // Soft-deleted row still exists in DB with deleted_at set + audit log recorded
    [$deletedAt, $auditExists] = runAsCustomerDeleteTenant($ctx['tenant_id'], static function (ConnectionInterface $conn) use ($ctx, $customerId): array {
        $deletedAt = $conn->table('customers')
            ->where('id', $customerId)
            ->value('deleted_at');

        $auditExists = $conn->table('activity_logs')
            ->where('tenant_id', $ctx['tenant_id'])
            ->where('event_type', 'CUSTOMER_DELETED')
            ->where('target_id', $customerId)
            ->exists();

        return [$deletedAt, $auditExists];
    });
    expect($deletedAt)->not->toBeNull();
    expect($auditExists)->toBeTrue();

    // Partial unique index allows re-creating a customer with the same code
    $recreateRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'branch_id' => $ctx['branch_id'],
            'code' => 'CUST-DEL-01',
            'name' => 'PT Customer Baru',
            'pic_name' => 'Siti Rahma',
            'contact_email' => 'siti@customerbaru.test',
            'phone_number' => '081200002222',
            'payment_terms_days' => 30,
            'credit_limit' => 5000000,
        ]);
    $recreateRes->assertStatus(201);
});

it('blocks deleting a customer with open/unpaid invoices or active sales orders', function (): void {
    $ctx = bootstrapCustomerDeleteTenant($this, 'owner-del2@example.test', 'PT Hapus Blokir');

    $createRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'branch_id' => $ctx['branch_id'],
            'code' => 'CUST-BLK-01',
            'name' => 'PT Customer Aktif',
            'pic_name' => 'Budi Santoso',
            'contact_email' => 'budi@customeraktif.test',
            'phone_number' => '081200003333',
            'payment_terms_days' => 30,
            'credit_limit' => 10000000,
        ]);
    $createRes->assertStatus(201);
    $customerId = (string) $createRes->json('data.id');

    $soId = Uuid::v7()->toRfc4122();
    $invId = Uuid::v7()->toRfc4122();

    runAsCustomerDeleteTenant($ctx['tenant_id'], static function (ConnectionInterface $conn) use ($ctx, $customerId, $soId, $invId): void {
        $conn->table('sales_orders')->insert([
            'id' => $soId,
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $customerId,
            'so_number' => 'SO-TEST-001',
            'status' => 'CONFIRMED',
            'payment_terms_type' => 'CREDIT',
            'total_amount' => 1500000,
            'created_by' => $ctx['user_id'],
            'created_at' => now(),
        ]);

        $conn->table('sales_invoices')->insert([
            'id' => $invId,
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $ctx['branch_id'],
            'sales_order_id' => $soId,
            'customer_id' => $customerId,
            'invoice_number' => 'INV-TEST-001',
            'status' => 'ISSUED',
            'total_amount' => 1500000,
            'paid_amount' => 0,
            'credited_amount' => 0,
            'due_date' => now()->addDays(30)->toDateString(),
            'created_by' => $ctx['user_id'],
            'created_at' => now(),
        ]);
    });

    $deleteRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/sales/customers/{$customerId}?branch_id={$ctx['branch_id']}");

    $deleteRes->assertStatus(409)
        ->assertJsonPath('error', 'CUSTOMER_HAS_ACTIVE_TRANSACTIONS');
    expect((string) $deleteRes->json('message'))
        ->toContain('1 open/unpaid invoice')
        ->toContain('1 active sales order');

    // Customer remains active
    $deletedAt = runAsCustomerDeleteTenant($ctx['tenant_id'], static fn (ConnectionInterface $conn) => $conn->table('customers')
        ->where('id', $customerId)
        ->value('deleted_at'));
    expect($deletedAt)->toBeNull();
});

it('allows soft-deleting a customer whose historical invoices and orders are all settled or cancelled, preserving relation lookups', function (): void {
    $ctx = bootstrapCustomerDeleteTenant($this, 'owner-del3@example.test', 'PT Hapus Histori');

    $createRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'branch_id' => $ctx['branch_id'],
            'code' => 'CUST-HIS-01',
            'name' => 'PT Customer Histori',
            'pic_name' => 'Dewi Lestari',
            'contact_email' => 'dewi@customerhistori.test',
            'phone_number' => '081200004444',
            'payment_terms_days' => 30,
            'credit_limit' => 10000000,
        ]);
    $createRes->assertStatus(201);
    $customerId = (string) $createRes->json('data.id');

    $soId = Uuid::v7()->toRfc4122();
    $invId = Uuid::v7()->toRfc4122();

    runAsCustomerDeleteTenant($ctx['tenant_id'], static function (ConnectionInterface $conn) use ($ctx, $customerId, $soId, $invId): void {
        $conn->table('sales_orders')->insert([
            'id' => $soId,
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $customerId,
            'so_number' => 'SO-HIS-001',
            'status' => 'PAID',
            'payment_terms_type' => 'CREDIT',
            'total_amount' => 1000000,
            'created_by' => $ctx['user_id'],
            'created_at' => now(),
        ]);

        $conn->table('sales_invoices')->insert([
            'id' => $invId,
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $ctx['branch_id'],
            'sales_order_id' => $soId,
            'customer_id' => $customerId,
            'invoice_number' => 'INV-HIS-001',
            'status' => 'PAID',
            'total_amount' => 1000000,
            'paid_amount' => 1000000,
            'credited_amount' => 0,
            'due_date' => now()->addDays(30)->toDateString(),
            'created_by' => $ctx['user_id'],
            'created_at' => now(),
        ]);
    });

    $deleteRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/sales/customers/{$customerId}?branch_id={$ctx['branch_id']}");
    $deleteRes->assertStatus(200)
        ->assertJson([
            'status' => 'deleted',
            'customer_id' => $customerId,
        ]);

    // Historical SalesOrder & SalesInvoice still resolve soft-deleted Customer via withTrashed()
    [$orderCustomer, $invoiceCustomer] = runAsCustomerDeleteTenant($ctx['tenant_id'], static function () use ($soId, $invId): array {
        $order = SalesOrder::on('pgsql_write')->with('customer')->find($soId);
        $invoice = SalesInvoice::on('pgsql_write')->with('customer')->find($invId);

        return [$order?->customer, $invoice?->customer];
    });
    expect($orderCustomer)->toBeInstanceOf(Customer::class);
    expect($orderCustomer?->code)->toBe('CUST-HIS-01');
    expect($invoiceCustomer)->toBeInstanceOf(Customer::class);
    expect($invoiceCustomer?->name)->toBe('PT Customer Histori');
});

it('filters deleted customers, allows read-only show, restores deleted customers, and blocks restore on active code conflict', function (): void {
    $ctx = bootstrapCustomerDeleteTenant($this, 'owner-del4@example.test', 'PT Restore Customer');

    $createRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'branch_id' => $ctx['branch_id'],
            'code' => 'CUST-RST-01',
            'name' => 'PT Customer Restore',
            'pic_name' => 'Rina Wijaya',
            'contact_email' => 'rina@customerrestore.test',
            'phone_number' => '081200005555',
            'payment_terms_days' => 30,
            'credit_limit' => 5000000,
        ]);
    $createRes->assertStatus(201);
    $customerId = (string) $createRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/sales/customers/{$customerId}?branch_id={$ctx['branch_id']}")
        ->assertStatus(200)
        ->assertJsonPath('status', 'deleted');

    $activeList = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/customers');
    $activeList->assertStatus(200)
        ->assertJsonPath('deleted_count', 1);
    expect(collect($activeList->json('data'))->pluck('id')->all())->not->toContain($customerId);

    $deletedList = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/customers?status=deleted');
    $deletedList->assertStatus(200)
        ->assertJsonPath('deleted_count', 1);
    expect(collect($deletedList->json('data'))->pluck('id')->all())->toContain($customerId);
    expect($deletedList->json('data.0.deleted_at'))->not->toBeNull();

    $showRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/customers/{$customerId}");
    $showRes->assertStatus(200)
        ->assertJsonPath('data.id', $customerId);
    expect($showRes->json('data.deleted_at'))->not->toBeNull();

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/sales/customers/{$customerId}?branch_id={$ctx['branch_id']}")
        ->assertStatus(404);

    $restoreRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/customers/{$customerId}/restore?branch_id={$ctx['branch_id']}");
    $restoreRes->assertStatus(200)
        ->assertJsonPath('status', 'restored')
        ->assertJsonPath('data.id', $customerId)
        ->assertJsonPath('data.deleted_at', null);

    $restoredList = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/customers');
    $restoredList->assertStatus(200)
        ->assertJsonPath('deleted_count', 0);
    expect(collect($restoredList->json('data'))->pluck('id')->all())->toContain($customerId);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/sales/customers/{$customerId}?branch_id={$ctx['branch_id']}")
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'branch_id' => $ctx['branch_id'],
            'code' => 'CUST-RST-01',
            'name' => 'PT Customer Pengganti',
            'pic_name' => 'Bambang',
            'contact_email' => 'bambang@customerbaru.test',
            'phone_number' => '081200006666',
            'payment_terms_days' => 30,
            'credit_limit' => 5000000,
        ])
        ->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/customers/{$customerId}/restore?branch_id={$ctx['branch_id']}")
        ->assertStatus(409)
        ->assertJsonPath('error', 'CUSTOMER_CODE_CONFLICT');
});
