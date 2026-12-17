<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Models\CashBankAccount;
use App\Models\ChartOfAccount;
use App\Models\CreditNote;
use App\Models\Customer;
use App\Models\CustomerRefund;
use App\Models\DebitNote;
use App\Models\ProjectMilestone;
use App\Models\ProjectTimesheet;
use App\Models\PurchaseOrder;
use App\Models\PurchaseRequisition;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\StockAdjustment;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Services\Sales\CustomerCreditPoolService;
use Illuminate\Support\Collection;

/**
 * Batch-loads domain records referenced by Approval Inbox items without N+1 queries.
 */
final class ApprovalSubjectBatchLoader
{
    public function __construct(
        private readonly ?CustomerCreditPoolService $creditPool = null,
    ) {}

    private const SUPPLIER_SUMMARY_SELECT = 'id,code,name,pic_name,avatar_data_url';

    private const CUSTOMER_SUMMARY_SELECT = 'id,code,name,pic_name,avatar_data_url';

    /** @var list<string> */
    private const CUSTOMER_SUMMARY_COLUMNS = ['id', 'code', 'name', 'pic_name', 'avatar_data_url'];

    /**
     * @param  Collection<int, ApprovalItem>  $items
     * @return array{
     *     suppliers: Collection<string, Supplier>,
     *     purchase_orders: Collection<string, PurchaseOrder>,
     *     bills: Collection<string, SupplierBill>,
     *     debit_notes: Collection<string, DebitNote>,
     *     purchase_requisitions: Collection<string, PurchaseRequisition>,
     *     stock_adjustments: Collection<string, StockAdjustment>,
     *     sales_orders: Collection<string, SalesOrder>,
     *     credit_notes: Collection<string, CreditNote>,
     *     sales_invoices: Collection<string, SalesInvoice>,
     *     customers: Collection<string, Customer>,
     *     customer_refunds: Collection<string, CustomerRefund>,
     *     refund_credit_balances: array<string, array{gross_credit: float, reserved_credit: float, available_credit: float}>,
     *     project_milestones: Collection<string, ProjectMilestone>,
     *     project_timesheets: Collection<string, ProjectTimesheet>,
     *     coa_names: Collection<string, string>,
     *     cash_bank_accounts: Collection<string, CashBankAccount>,
     * }
     */
    public function load(string $tenantId, Collection $items): array
    {
        $supplierIds = $this->pluckSubjectIds($items, ['SUPPLIER_BANK_CHANGE']);
        $poIds = $this->pluckSubjectIds($items, ['PO', 'PURCHASE_ORDER']);
        $billIds = $this->pluckSubjectIds($items, ['SUPPLIER_BILL', 'SUPPLIER_BILL_VERIFY', 'AP_SETTLEMENT']);
        $debitNoteIds = $this->pluckSubjectIds($items, ['DEBIT_NOTE']);
        $prIds = $this->pluckSubjectIds($items, ['PURCHASE_REQUISITION']);
        $stockAdjustmentIds = $this->pluckSubjectIds($items, ['STOCK_ADJUSTMENT']);
        $soIds = $this->pluckSubjectIds($items, ['SO', 'SALES_ORDER']);
        $creditNoteIds = $this->pluckSubjectIds($items, ['CREDIT_NOTE']);
        $invoiceIds = $this->pluckSubjectIds($items, ['AR_VERIFICATION']);
        $customerIds = $this->pluckSubjectIds($items, ['CUSTOMER_CREDIT_LIMIT']);
        $customerRefundIds = $this->pluckSubjectIds($items, ['CUSTOMER_REFUND']);
        $projectMilestoneIds = $this->pluckSubjectIds($items, ['PROJECT_MILESTONE_BILLING']);
        $projectTimesheetIds = $this->pluckSubjectIds($items, ['PROJECT_TIMESHEET']);
        $journalCoaIds = $this->pluckManualJournalCoaIds($items);
        $cashBankAccountIds = $this->pluckArCashBankAccountIds($items);

        /** @var Collection<string, Supplier> $suppliers */
        $suppliers = $supplierIds === []
            ? collect()
            : Supplier::withTrashed()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $supplierIds)
                ->get()
                ->keyBy('id');

        /** @var Collection<string, PurchaseOrder> $purchaseOrders */
        $purchaseOrders = $poIds === []
            ? collect()
            : PurchaseOrder::query()
                ->with(['supplier:'.self::SUPPLIER_SUMMARY_SELECT, 'lines.product:id,sku,name'])
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $poIds)
                ->get()
                ->keyBy('id');

        /** @var Collection<string, SupplierBill> $bills */
        $bills = $billIds === []
            ? collect()
            : SupplierBill::query()
                ->with(['supplier:'.self::SUPPLIER_SUMMARY_SELECT, 'purchaseOrder:id,po_number', 'lines'])
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $billIds)
                ->get()
                ->keyBy('id');

        /** @var Collection<string, DebitNote> $debitNotes */
        $debitNotes = $debitNoteIds === [] ? collect() : DebitNote::query()
            ->with(['supplier:'.self::SUPPLIER_SUMMARY_SELECT, 'supplierBill:id,bill_number'])
            ->where('tenant_id', $tenantId)->whereIn('id', $debitNoteIds)
            ->get(['id', 'supplier_id', 'supplier_bill_id', 'dn_number', 'return_type', 'reason'])->keyBy('id');

        /** @var Collection<string, PurchaseRequisition> $purchaseRequisitions */
        $purchaseRequisitions = $prIds === [] ? collect() : PurchaseRequisition::query()
            ->with(['requester:id,full_name', 'lines.product:id,sku,name,base_uom'])
            ->where('tenant_id', $tenantId)->whereIn('id', $prIds)
            ->get()
            ->keyBy('id');

        /** @var Collection<string, StockAdjustment> $stockAdjustments */
        $stockAdjustments = $stockAdjustmentIds === [] ? collect() : StockAdjustment::query()
            ->with(['branch:id,code,name', 'creator:id,full_name', 'lines.product:id,sku,name,base_uom'])
            ->where('tenant_id', $tenantId)->whereIn('id', $stockAdjustmentIds)
            ->get()
            ->keyBy('id');

        /** @var Collection<string, SalesOrder> $salesOrders */
        $salesOrders = $soIds === []
            ? collect()
            : SalesOrder::query()
                ->with(['customer:'.self::CUSTOMER_SUMMARY_SELECT, 'lines.product:id,sku,name'])
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $soIds)
                ->get()
                ->keyBy('id');

        /** @var Collection<string, CreditNote> $creditNotes */
        $creditNotes = $creditNoteIds === []
            ? collect()
            : CreditNote::query()
                ->with(['salesInvoice:id,customer_id', 'salesInvoice.customer:'.self::CUSTOMER_SUMMARY_SELECT])
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $creditNoteIds)
                ->get(['id', 'sales_invoice_id'])
                ->keyBy('id');

        /** @var Collection<string, SalesInvoice> $salesInvoices */
        $salesInvoices = $invoiceIds === []
            ? collect()
            : SalesInvoice::query()
                ->with([
                    'customer:'.self::CUSTOMER_SUMMARY_SELECT,
                    'salesOrder:id,so_number',
                    'creditNotes:id,sales_invoice_id,cn_number,status,total_amount,ar_credited_amount,credit_liability_amount,created_at',
                    'lines:id,sales_invoice_id,description,qty,unit_price,tax_rate,line_total',
                ])
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $invoiceIds)
                ->get([
                    'id',
                    'customer_id',
                    'sales_order_id',
                    'invoice_number',
                    'status',
                    'due_date',
                    'total_amount',
                    'paid_amount',
                    'credited_amount',
                    'notes',
                ])
                ->keyBy('id');

        /** @var Collection<string, Customer> $customers */
        $customers = $customerIds === []
            ? collect()
            : Customer::withTrashed()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $customerIds)
                ->get(self::CUSTOMER_SUMMARY_COLUMNS)
                ->keyBy('id');

        /** @var Collection<string, CustomerRefund> $customerRefunds */
        $customerRefunds = $customerRefundIds === []
            ? collect()
            : CustomerRefund::query()
                ->with([
                    'customer:'.self::CUSTOMER_SUMMARY_SELECT,
                    'branch:id,name',
                    'cashBankAccount:id,name,balance',
                ])
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $customerRefundIds)
                ->get()
                ->keyBy('id');

        /** @var array<string, array{gross_credit: float, reserved_credit: float, available_credit: float}> $refundCreditBalances */
        $refundCreditBalances = [];
        if ($customerRefunds->isNotEmpty()) {
            $pool = $this->creditPool ?? app(CustomerCreditPoolService::class);
            $byBranch = $customerRefunds->groupBy('branch_id');
            foreach ($byBranch as $branchId => $branchRefunds) {
                $custIds = $branchRefunds->pluck('customer_id')->unique()->values()->all();
                $branchMap = $pool->creditBalanceMap($tenantId, $custIds, (string) $branchId);
                foreach ($branchRefunds as $refund) {
                    $refundCreditBalances[$refund->id] = $branchMap[$refund->customer_id] ?? [
                        'gross_credit' => 0.0,
                        'reserved_credit' => 0.0,
                        'available_credit' => 0.0,
                    ];
                }
            }
        }

        /** @var Collection<string, ProjectMilestone> $projectMilestones */
        $projectMilestones = $projectMilestoneIds === []
            ? collect()
            : ProjectMilestone::query()
                ->with(['project:id,customer_id', 'project.customer:'.self::CUSTOMER_SUMMARY_SELECT])
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $projectMilestoneIds)
                ->get(['id', 'project_id'])
                ->keyBy('id');

        /** @var Collection<string, ProjectTimesheet> $projectTimesheets */
        $projectTimesheets = $projectTimesheetIds === []
            ? collect()
            : ProjectTimesheet::query()
                ->with(['project:id,customer_id', 'project.customer:'.self::CUSTOMER_SUMMARY_SELECT])
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $projectTimesheetIds)
                ->get(['id', 'project_id'])
                ->keyBy('id');

        /** @var Collection<string, string> $coaNames */
        $coaNames = $journalCoaIds === []
            ? collect()
            : ChartOfAccount::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $journalCoaIds)
                ->pluck('name', 'id');

        /** @var Collection<string, CashBankAccount> $cashBankAccounts */
        $cashBankAccounts = $cashBankAccountIds === []
            ? collect()
            : CashBankAccount::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $cashBankAccountIds)
                ->get(['id', 'name'])
                ->keyBy('id');

        return [
            'suppliers' => $suppliers,
            'purchase_orders' => $purchaseOrders,
            'bills' => $bills,
            'debit_notes' => $debitNotes,
            'purchase_requisitions' => $purchaseRequisitions,
            'stock_adjustments' => $stockAdjustments,
            'sales_orders' => $salesOrders,
            'credit_notes' => $creditNotes,
            'sales_invoices' => $salesInvoices,
            'customers' => $customers,
            'customer_refunds' => $customerRefunds,
            'refund_credit_balances' => $refundCreditBalances,
            'project_milestones' => $projectMilestones,
            'project_timesheets' => $projectTimesheets,
            'coa_names' => $coaNames,
            'cash_bank_accounts' => $cashBankAccounts,
        ];
    }

    /**
     * @param  Collection<int, ApprovalItem>  $items
     * @param  list<string>  $types
     * @return list<string>
     */
    private function pluckSubjectIds(Collection $items, array $types): array
    {
        return $items
            ->filter(static fn (ApprovalItem $item): bool => in_array(strtoupper((string) $item->subject_type), $types, true)
                && $item->subject_id !== null)
            ->pluck('subject_id')
            ->unique()
            ->values()
            ->all();
    }

    /**
     * @param  Collection<int, ApprovalItem>  $items
     * @return list<string>
     */
    private function pluckManualJournalCoaIds(Collection $items): array
    {
        return $items
            ->filter(static fn (ApprovalItem $item): bool => strtoupper((string) $item->subject_type) === 'MANUAL_JOURNAL')
            ->flatMap(static fn (ApprovalItem $item): array => is_array($item->action_payload['lines'] ?? null)
                ? array_column($item->action_payload['lines'], 'coa_id')
                : [])
            ->filter(static fn (mixed $id): bool => is_string($id) && $id !== '')
            ->unique()
            ->values()
            ->all();
    }

    /**
     * @param  Collection<int, ApprovalItem>  $items
     * @return list<string>
     */
    private function pluckArCashBankAccountIds(Collection $items): array
    {
        return $items
            ->filter(static fn (ApprovalItem $item): bool => strtoupper((string) $item->subject_type) === 'AR_VERIFICATION')
            ->map(static fn (ApprovalItem $item): mixed => is_array($item->action_payload) ? ($item->action_payload['cash_bank_account_id'] ?? null) : null)
            ->filter(static fn (mixed $id): bool => is_string($id) && $id !== '')
            ->unique()
            ->values()
            ->all();
    }
}
