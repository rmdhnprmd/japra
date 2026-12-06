<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use Illuminate\Support\Collection;

/**
 * Batch-resolves domain verification metadata for Approval Inbox items without N+1 queries.
 */
final class ApprovalSubjectDetailsResolver
{
    public function __construct(
        private readonly ApprovalSubjectBatchLoader $batchLoader,
        private readonly ApprovalProcurementSubjectFormatter $procurementFormatter,
        private readonly ApprovalSalesFinanceSubjectFormatter $salesFinanceFormatter,
    ) {}

    /**
     * @param  Collection<int, ApprovalItem>  $items
     * @return array<string, ?array<string, mixed>>
     */
    public function resolveMany(string $tenantId, Collection $items): array
    {
        if ($items->isEmpty()) {
            return [];
        }

        $loaded = $this->batchLoader->load($tenantId, $items);

        $resolved = [];
        foreach ($items as $item) {
            $type = strtoupper((string) $item->subject_type);
            $subjectId = (string) ($item->subject_id ?? '');

            $details = match (true) {
                $type === 'SUPPLIER_BANK_CHANGE' => $this->procurementFormatter->formatSupplierBankChange(
                    $item,
                    $loaded['suppliers']->get($subjectId),
                ),
                in_array($type, ['PO', 'PURCHASE_ORDER'], true) => $this->procurementFormatter->formatPurchaseOrder(
                    $loaded['purchase_orders']->get($subjectId),
                ),
                in_array($type, ['SUPPLIER_BILL', 'SUPPLIER_BILL_VERIFY'], true) => $this->procurementFormatter->formatSupplierBill(
                    $tenantId,
                    $item,
                    $loaded['bills']->get($subjectId),
                ),
                $type === 'AP_SETTLEMENT' => $this->procurementFormatter->formatApSettlement(
                    $item,
                    $loaded['bills']->get($subjectId),
                ),
                in_array($type, ['SO', 'SALES_ORDER'], true) => $this->salesFinanceFormatter->formatSalesOrder(
                    $loaded['sales_orders']->get($subjectId),
                ),
                $type === 'MANUAL_JOURNAL' => $this->salesFinanceFormatter->formatManualJournal(
                    $item,
                    $loaded['coa_names'],
                ),
                default => null,
            };

            $genericCustomer = match ($type) {
                'CREDIT_NOTE' => $loaded['credit_notes']->get($subjectId)?->salesInvoice?->customer,
                'AR_VERIFICATION' => $loaded['sales_invoices']->get($subjectId)?->customer,
                'CUSTOMER_CREDIT_LIMIT' => $loaded['customers']->get($subjectId),
                'PROJECT_MILESTONE_BILLING' => $loaded['project_milestones']->get($subjectId)?->project?->customer,
                'PROJECT_TIMESHEET' => $loaded['project_timesheets']->get($subjectId)?->project?->customer,
                default => null,
            };

            $resolved[$item->id] = $details ?? $this->salesFinanceFormatter->formatGenericSubmission($item, $genericCustomer);
        }

        return $resolved;
    }
}
