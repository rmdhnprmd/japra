<?php

declare(strict_types=1);

namespace App\Actions\Onboarding;

use App\Models\Tenant;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * One-click Trial Sample Data Purge (DELETE /api/onboarding/sample-data).
 * Executes atomically via pgsql_compliance (app_compliance_worker) with
 * SET LOCAL app.allow_sample_data_purge = 'true', satisfying trigger
 * enforce_immutable_audit_tables() while leaving real (is_sample_data = false) rows intact (PRD 13 Step 3, Tech 04 §6).
 */
final class PurgeSampleDataAction
{
    /**
     * Ordered child-to-parent across every tenant table carrying is_sample_data.
     *
     * @var list<string>
     */
    private const SAMPLE_TABLES_IN_DELETE_ORDER = [
        'pos_refund_lines',
        'pos_refunds',
        'pos_voids',
        'pos_settlement_batch_items',
        'pos_settlement_batches',
        'pos_order_payments',
        'pos_order_anomaly_audits',
        'opname_concurrent_offline_reviews',
        'pos_quarantined_items',
        'quarantined_offline_batches',
        'pos_sync_failed_items',
        'pos_sync_inbox',
        'payment_transactions',
        'pos_order_lines',
        'pos_orders',
        'pos_payment_channels',
        'pos_shift_events',
        'pos_shifts',
        'pos_devices',
        'journal_entry_lines',
        'journal_entries',
        'payout_batch_items',
        'payout_batches',
        'payroll_batch_items',
        'payroll_batches',
        'leave_requests',
        'attendances',
        'work_shifts',
        'stock_movements',
        'stock_opnames',
        'platform_support_sessions',
        'tenant_module_entitlements',
        'pdp_data_subject_requests',
        'tenant_ropa_records',
        'sales_channel_orders',
        'channel_sku_mappings',
        'sales_channel_connections',
        'manufacturing_wo_outputs',
        'manufacturing_wo_consumptions',
        'manufacturing_work_orders',
        'manufacturing_bom_items',
        'manufacturing_boms',
        'crm_customer_activities',
        'crm_voucher_redemptions',
        'crm_vouchers',
        'crm_loyalty_ledger',
        'crm_loyalty_accounts',
        'crm_loyalty_tiers',
        'inventory_batch_movements',
        'inventory_batches',
        'warehouse_bins',
        'fx_revaluation_runs',
        'fx_transactions',
        'exchange_rates',
        'tenant_currencies',
        'project_timesheet_entries',
        'project_timesheets',
        'project_milestones',
        'project_members',
        'projects',
        'asset_disposals',
        'asset_fiscal_schedules',
        'asset_depreciation_lines',
        'asset_depreciation_runs',
        'asset_maintenance_tickets',
        'asset_maintenance_schedules',
        'fixed_assets',
        'notifications',
        'approval_items',
        'activity_logs',
        'credit_notes',
        'sales_invoice_lines',
        'sales_invoices',
        'delivery_order_lines',
        'delivery_orders',
        'sales_order_lines',
        'sales_orders',
        'supplier_bill_lines',
        'supplier_bills',
        'goods_received_note_lines',
        'goods_received_notes',
        'purchase_order_lines',
        'purchase_orders',
        'products',
        'product_categories',
        'customers',
        'suppliers',
        'employees',
    ];

    /**
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function execute(Tenant $tenant): array
    {
        if ($tenant->status !== 'TRIAL') {
            return [
                'http_status' => Response::HTTP_FORBIDDEN,
                'body' => [
                    'status' => 'error',
                    'code' => 'SAMPLE_DATA_PURGE_TRIAL_ONLY',
                    'message' => 'One-click sample data purge is only available while the workspace is in Trial status.',
                ],
            ];
        }

        $conn = DB::connection('pgsql_compliance');

        /** @var array<string, int> $deletedCounts */
        $deletedCounts = $conn->transaction(static function () use ($conn, $tenant): array {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenant->id]);
            $conn->statement("SELECT set_config('app.allow_sample_data_purge', 'true', true)");

            $counts = [];
            foreach (self::SAMPLE_TABLES_IN_DELETE_ORDER as $table) {
                $deleted = $conn->table($table)
                    ->where('tenant_id', $tenant->id)
                    ->where('is_sample_data', true)
                    ->delete();

                if ($deleted > 0) {
                    $counts[$table] = $deleted;
                }
            }

            $conn->table('tenants')
                ->where('id', $tenant->id)
                ->update([
                    'has_sample_data' => false,
                    'updated_at' => now(),
                ]);

            return $counts;
        });

        return [
            'http_status' => Response::HTTP_OK,
            'body' => [
                'status' => 'sample_data_purged',
                'tenant_id' => $tenant->id,
                'has_sample_data' => false,
                'total_deleted_rows' => array_sum($deletedCounts),
                'deleted_by_table' => $deletedCounts,
            ],
        ];
    }
}
