<?php

declare(strict_types=1);

use App\Models\Customer;
use App\Models\Product;
use App\Models\SalesInvoice;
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

function bootstrapSalesCancelTenant(mixed $test): array
{
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Admin Cancel Sales',
            'email' => 'cancel-sales@japra.test',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Cancel Sales',
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $userId = (string) $signup->json('user.id');
    $slug = 'cancel-sales-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'CV',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Cancel Sales',
            'display_name' => 'PT Cancel Sales',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Unit Utama',
            'unit_type' => 'RETAIL',
        ]);
    $step2->assertStatus(200);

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
            'active_modules' => ['SALES', 'INVENTORY', 'FINANCE'],
            'active_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT'],
        ])
        ->assertStatus(200);

    $businessUnitId = (string) $step2->json('business_unit.id');
    $branchId = (string) $step3->json('branch.id');
    $host = 'app.japra.com';

    $conn = DB::connection('pgsql_write');
    [$customerId, $productId, $invoiceId] = $conn->transaction(static function () use ($conn, $tenantId, $businessUnitId, $branchId, $userId): array {
        $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);

        $customer = Customer::create([
            'id' => (string) Uuid::v7(),
            'tenant_id' => $tenantId,
            'code' => 'CUST-CNL-01',
            'name' => 'PT Pelanggan Cancel',
            'payment_terms_days' => 30,
            'credit_limit' => '50000000.0000',
        ]);

        $product = Product::create([
            'id' => (string) Uuid::v7(),
            'tenant_id' => $tenantId,
            'business_unit_id' => $businessUnitId,
            'sku' => 'SKU-CNL-01',
            'name' => 'Produk Cancel Test',
            'base_uom' => 'PCS',
            'standard_price' => '100000.0000',
            'is_active' => true,
        ]);

        $invoice = SalesInvoice::create([
            'id' => (string) Uuid::v7(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'invoice_number' => 'INV-CNL-001',
            'status' => 'ISSUED',
            'total_amount' => '111000.0000',
            'paid_amount' => '0.0000',
            'due_date' => now()->addDays(14)->toDateString(),
            'created_by' => $userId,
        ]);

        return [$customer->id, $product->id, $invoice->id];
    });

    return compact('host', 'tenantId', 'branchId', 'customerId', 'productId', 'invoiceId');
}

it('cancels draft sales quotation, sales order, and credit note while blocking non-draft cancels', function (): void {
    $ctx = bootstrapSalesCancelTenant($this);
    $headers = ['Host' => $ctx['host']];
    $base = "https://{$ctx['host']}";

    // 1. Sales Quotation: create draft -> cancel -> cannot cancel again or update
    $sqRes = $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/quotations", [
            'branch_id' => $ctx['branchId'],
            'customer_id' => $ctx['customerId'],
            'valid_until' => now()->addDays(7)->toDateString(),
            'lines' => [
                [
                    'product_id' => $ctx['productId'],
                    'qty' => 2,
                    'unit_price' => 100000,
                    'tax_rate' => 0.11,
                ],
            ],
        ]);
    $sqRes->assertStatus(201);
    $sqId = (string) $sqRes->json('data.id');

    $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/quotations/{$sqId}/cancel")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'CANCELLED');

    $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/quotations/{$sqId}/cancel")
        ->assertStatus(422)
        ->assertJsonPath('error', 'QUOTATION_NOT_CANCELLABLE');

    $this->withHeaders($headers)
        ->patchJson("{$base}/api/sales/quotations/{$sqId}", ['notes' => 'Should fail'])
        ->assertStatus(422)
        ->assertJsonPath('error', 'QUOTATION_CANCELLED');

    // 2. Sales Order: create draft -> cancel -> cannot cancel again
    $soRes = $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/orders", [
            'branch_id' => $ctx['branchId'],
            'customer_id' => $ctx['customerId'],
            'payment_terms_type' => 'CREDIT',
            'lines' => [
                [
                    'product_id' => $ctx['productId'],
                    'ordered_qty' => 1,
                    'unit_price' => 100000,
                    'tax_rate' => 0.11,
                ],
            ],
        ]);
    $soRes->assertStatus(201);
    $soId = (string) $soRes->json('data.id');

    $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/orders/{$soId}/cancel")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'CANCELLED');

    $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/orders/{$soId}/cancel")
        ->assertStatus(422)
        ->assertJsonPath('error', 'SO_NOT_CANCELLABLE');

    // 3. Credit Note: create draft for full invoice -> cancel -> cannot cancel again -> balance released
    $cnRes = $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/credit-notes", [
            'branch_id' => $ctx['branchId'],
            'sales_invoice_id' => $ctx['invoiceId'],
            'reason' => 'Draft cancel test',
            'lines' => [
                [
                    'product_id' => $ctx['productId'],
                    'return_condition' => 'PRICE_ADJUSTMENT',
                    'qty' => 1,
                    'unit_price' => 100000,
                    'tax_rate' => 0.11,
                ],
            ],
        ]);
    $cnRes->assertStatus(201);
    $cnId = (string) $cnRes->json('data.id');

    $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/credit-notes/{$cnId}/cancel")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'CANCELLED');

    $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/credit-notes/{$cnId}/cancel")
        ->assertStatus(422)
        ->assertJsonPath('error', 'CN_NOT_CANCELLABLE');

    // Verify creditable invoice balance was released after cancelling the draft Credit Note
    $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/credit-notes", [
            'branch_id' => $ctx['branchId'],
            'sales_invoice_id' => $ctx['invoiceId'],
            'reason' => 'Replacement CN after cancel',
            'lines' => [
                [
                    'product_id' => $ctx['productId'],
                    'return_condition' => 'PRICE_ADJUSTMENT',
                    'qty' => 1,
                    'unit_price' => 100000,
                    'tax_rate' => 0.11,
                ],
            ],
        ])
        ->assertStatus(201);

    // 4. Sales Invoice: save as draft -> cancel (VOIDED) -> cannot cancel or issue again
    $draftInvRes = $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/invoices", [
            'branch_id' => $ctx['branchId'],
            'customer_id' => $ctx['customerId'],
            'due_date' => now()->addDays(14)->toDateString(),
            'save_as_draft' => true,
            'lines' => [
                [
                    'product_id' => $ctx['productId'],
                    'description' => 'Draft Invoice Line',
                    'qty' => 2,
                    'unit_price' => 100000,
                    'tax_rate' => 0.11,
                ],
            ],
        ]);
    $draftInvRes->assertStatus(201)->assertJsonPath('data.status', 'DRAFT');
    $draftInvId = (string) $draftInvRes->json('data.id');

    $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/invoices/{$draftInvId}/cancel")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'VOIDED');

    $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/invoices/{$draftInvId}/cancel")
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVOICE_NOT_DRAFT');

    // 5. Sales Invoice: save as draft -> issue (ISSUED) -> cannot cancel after issue
    $draftToIssueRes = $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/invoices", [
            'branch_id' => $ctx['branchId'],
            'customer_id' => $ctx['customerId'],
            'due_date' => now()->addDays(14)->toDateString(),
            'save_as_draft' => true,
            'lines' => [
                [
                    'product_id' => $ctx['productId'],
                    'description' => 'Draft Then Issue Line',
                    'qty' => 1,
                    'unit_price' => 100000,
                    'tax_rate' => 0.11,
                ],
            ],
        ]);
    $draftToIssueRes->assertStatus(201)->assertJsonPath('data.status', 'DRAFT');
    $draftToIssueId = (string) $draftToIssueRes->json('data.id');

    $this->withHeaders($headers + ['Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson("{$base}/api/sales/invoices/{$draftToIssueId}/issue")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'ISSUED');

    $this->withHeaders($headers)
        ->postJson("{$base}/api/sales/invoices/{$draftToIssueId}/cancel")
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVOICE_NOT_DRAFT');
});
