<?php

declare(strict_types=1);

namespace App\Services\Onboarding;

use App\Models\Branch;
use App\Models\BusinessUnit;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\ConnectionInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\Uid\Uuid;

/**
 * Populates realistic Trial sample records tagged with is_sample_data = true across
 * master data, inventory movements, POS shift/order, balanced GL journal, approval inbox,
 * and activity logs (PRD 13 §3 Step 3).
 */
final class SampleDataSeederService
{
    /**
     * Must run inside an active pgsql_write transaction scoped to $tenant->id.
     *
     * @return array<string, int>
     */
    public function seed(Tenant $tenant, BusinessUnit $unit, Branch $branch, User $actor): array
    {
        if ($tenant->has_sample_data) {
            return ['already_seeded' => 1];
        }

        $conn = DB::connection('pgsql_write');
        $now = now();
        $today = $now->toDateString();

        // 1. Sample Supplier & Customer
        $supplierId = Uuid::v7()->toRfc4122();
        $customerId = Uuid::v7()->toRfc4122();

        $conn->table('suppliers')->insert([
            'id' => $supplierId,
            'tenant_id' => $tenant->id,
            'code' => 'SUP-SAMPLE-001',
            'name' => 'PT Nusantara Kopi Supplier (Sample)',
            'contact_email' => 'supplier.sample@example.test',
            'phone_number' => '+628110000001',
            'is_sample_data' => true,
        ]);

        $conn->table('customers')->insert([
            'id' => $customerId,
            'tenant_id' => $tenant->id,
            'code' => 'CUST-SAMPLE-001',
            'name' => 'Walk-In Sample Customer',
            'contact_email' => 'customer.sample@example.test',
            'phone_number' => '+628110000002',
            'is_sample_data' => true,
        ]);

        // 2. Sample Products & Branch Stock
        $prod1 = Uuid::v7()->toRfc4122();
        $prod2 = Uuid::v7()->toRfc4122();

        $conn->table('products')->insert([
            [
                'id' => $prod1,
                'tenant_id' => $tenant->id,
                'business_unit_id' => $unit->id,
                'sku' => 'SAMPLE-SKU-001',
                'name' => 'Kopi Arabika Gayo 250g (Sample)',
                'base_uom' => 'Pack',
                'default_sell_price' => '85000.0000',
                'tax_rate' => '0.1100',
                'is_stock_tracked' => true,
                'is_sample_data' => true,
            ],
            [
                'id' => $prod2,
                'tenant_id' => $tenant->id,
                'business_unit_id' => $unit->id,
                'sku' => 'SAMPLE-SKU-002',
                'name' => 'Es Kopi Susu Aren (Sample)',
                'base_uom' => 'Cup',
                'default_sell_price' => '28000.0000',
                'tax_rate' => '0.1100',
                'is_stock_tracked' => true,
                'is_sample_data' => true,
            ],
        ]);

        $conn->table('branch_product_stocks')->insert([
            [
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'product_id' => $prod1,
                'on_hand_qty' => '50.0000',
                'avg_unit_cost' => '45000.0000',
                'min_reorder_level' => '10.0000',
            ],
            [
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'product_id' => $prod2,
                'on_hand_qty' => '120.0000',
                'avg_unit_cost' => '11000.0000',
                'min_reorder_level' => '20.0000',
            ],
        ]);

        // 3. Append-only Stock Movement (is_sample_data = true)
        $conn->table('stock_movements')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'product_id' => $prod1,
            'movement_type' => 'OPENING_BALANCE',
            'reference_type' => 'SAMPLE_SEED',
            'reference_id' => $prod1,
            'qty' => '50.0000',
            'unit_cost' => '45000.0000',
            'balance_after' => '50.0000',
            'occurred_at' => $now,
            'is_sample_data' => true,
        ]);

        // 4. Sandbox POS Device + Sample Shift + Append-only POS Order & Lines
        $deviceId = $conn->table('pos_devices')
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->where('is_sandbox', true)
            ->value('id');

        if ($deviceId === null) {
            $deviceId = Uuid::v7()->toRfc4122();
            $conn->table('pos_devices')->insert([
                'id' => $deviceId,
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'device_name' => 'SANDBOX-POS-01',
                'device_fingerprint' => 'sandbox-'.substr($tenant->id, 0, 8),
                'device_public_key' => 'SANDBOX-ECDSA-P256-KEY',
                'public_key_thumbprint' => hash('sha256', 'sandbox-'.$tenant->id),
                'is_sandbox' => true,
                'status' => 'ACTIVE',
                'token_expires_at' => $now->copy()->addDays(7),
                'eoek_hash' => Hash::make('SANDBOXEOEK00001'),
                'eoek_last4' => '0001',
            ]);
        }

        $shiftId = Uuid::v7()->toRfc4122();
        $conn->table('pos_shifts')->insert([
            'id' => $shiftId,
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'device_id' => $deviceId,
            'cashier_user_id' => $actor->id,
            'client_generated_uuid' => Uuid::v7()->toRfc4122(),
            'opening_cash_float' => '500000.0000',
            'expected_closing_cash' => '585000.0000',
            'actual_closing_cash' => '585000.0000',
            'closing_cash_variance' => '0.0000',
            'status' => 'CLOSED',
            'opened_at' => $now->copy()->subHours(2),
            'closed_at' => $now->copy()->subHour(),
            'is_sample_data' => true,
        ]);

        $conn->table('pos_shift_events')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'pos_shift_id' => $shiftId,
            'event_type' => 'OPENED',
            'amount' => '500000.0000',
            'actor_id' => $actor->id,
            'notes' => 'Sample shift opened for Trial evaluation',
            'is_sample_data' => true,
        ]);

        $posOrderId = Uuid::v7()->toRfc4122();
        $conn->table('pos_orders')->insert([
            'id' => $posOrderId,
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'pos_shift_id' => $shiftId,
            'device_id' => $deviceId,
            'client_generated_uuid' => Uuid::v7()->toRfc4122(),
            'receipt_number' => 'SAMPLE-RCP-0001',
            'payment_method' => 'CASH',
            'subtotal_amount' => '85000.0000',
            'discount_amount' => '0.0000',
            'tax_amount' => '0.0000',
            'service_charge_amount' => '0.0000',
            'total_amount' => '85000.0000',
            'status' => 'COMMITTED',
            'transaction_timestamp' => $now->copy()->subMinutes(90),
            'posting_date' => $today,
            'snapshot' => json_encode(['sample' => true], JSON_THROW_ON_ERROR),
            'is_sample_data' => true,
        ]);

        $conn->table('pos_order_lines')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'pos_order_id' => $posOrderId,
            'product_id' => $prod1,
            'uom_name' => 'Pack',
            'qty' => '1.0000',
            'base_qty' => '1.0000',
            'unit_price_snapshot' => '85000.0000',
            'tax_rate_snapshot' => '0.0000',
            'cogs_unit_cost' => '45000.0000',
            'line_total' => '85000.0000',
            'is_sample_data' => true,
        ]);

        // 5. System COA (persistent) + Append-only Balanced Sample Journal Entry (is_sample_data = true)
        $coaCashId = $this->ensureCoa($conn, $tenant->id, $branch->id, '1101', 'Kas Cabang', 'ASSET');
        $coaRevId = $this->ensureCoa($conn, $tenant->id, $branch->id, '4101', 'Pendapatan Penjualan', 'REVENUE');

        $jeId = Uuid::v7()->toRfc4122();
        $conn->table('journal_entries')->insert([
            'id' => $jeId,
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'journal_number' => 'JE-SAMPLE-0001',
            'source_type' => 'POS_ORDER',
            'source_id' => $posOrderId,
            'posting_date' => $today,
            'transaction_date' => $now->copy()->subMinutes(90),
            'status' => 'POSTED',
            'description' => 'Sample POS sale journal entry',
            'created_by' => $actor->id,
            'is_sample_data' => true,
        ]);

        $conn->table('journal_entry_lines')->insert([
            [
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'journal_entry_id' => $jeId,
                'coa_id' => $coaCashId,
                'debit' => '85000.0000',
                'credit' => '0.0000',
                'memo' => 'Sample POS cash receipt',
                'is_sample_data' => true,
            ],
            [
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'journal_entry_id' => $jeId,
                'coa_id' => $coaRevId,
                'debit' => '0.0000',
                'credit' => '85000.0000',
                'memo' => 'Sample POS revenue',
                'is_sample_data' => true,
            ],
        ]);

        // 6. Sample Approval Item & Sample Activity Log
        $conn->table('approval_items')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'subject_type' => 'PURCHASE_ORDER',
            'subject_id' => Uuid::v7()->toRfc4122(),
            'maker_user_id' => $actor->id,
            'amount' => '12500000.0000',
            'tier_level' => 2,
            'status' => 'PENDING',
            'rule_code' => 'MANAGER_LIMIT_EXCEEDED',
            'sla_due_at' => $now->copy()->addDay(),
            'is_sample_data' => true,
        ]);

        $conn->table('activity_logs')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'actor_id' => $actor->id,
            'event_type' => 'SAMPLE_DATA_SEEDED',
            'audit_metadata' => json_encode(['source' => 'onboarding_step_3'], JSON_THROW_ON_ERROR),
            'is_sample_data' => true,
        ]);

        $tenant->forceFill(['has_sample_data' => true])->save();

        return [
            'suppliers' => 1,
            'customers' => 1,
            'products' => 2,
            'stock_movements' => 1,
            'pos_orders' => 1,
            'journal_entries' => 1,
            'approval_items' => 1,
            'activity_logs' => 1,
        ];
    }

    private function ensureCoa(
        ConnectionInterface $conn,
        string $tenantId,
        string $branchId,
        string $code,
        string $name,
        string $accountType,
    ): string {
        $existing = $conn->table('chart_of_accounts')
            ->where('tenant_id', $tenantId)
            ->where('code', $code)
            ->value('id');

        if (is_string($existing)) {
            return $existing;
        }

        $id = Uuid::v7()->toRfc4122();
        $conn->table('chart_of_accounts')->insert([
            'id' => $id,
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'code' => $code,
            'name' => $name,
            'account_type' => $accountType,
            'is_system_account' => true,
        ]);

        return $id;
    }
}
