"use client";

import type {
  CustomerDto,
  DeliveryOrderDto,
  SalesInvoiceMode,
  SalesOrderDto,
} from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { SalesInvoiceSourceOrderField } from "@/components/erp/sales/invoices/SalesInvoiceSourceOrderField";
import { SalesCustomerField } from "@/components/erp/sales/shared/SalesCustomerField";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";

interface SalesInvoiceDetailsSectionProps {
  idPrefix: string;
  isAllBranchesScope: boolean;
  branches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  orders: SalesOrderDto[];
  salesOrderId: string;
  selectedOrder: SalesOrderDto | null;
  onSalesOrderChange: (salesOrderId: string) => void;
  invoiceMode: SalesInvoiceMode;
  onInvoiceModeChange: (mode: SalesInvoiceMode) => void;
  orderDeliveryOrders: DeliveryOrderDto[];
  selectedDoIds: string[];
  onToggleDo: (doId: string) => void;
  progressPercent: string;
  onProgressPercentChange: (value: string) => void;
  progressLabel: string;
  onProgressLabelChange: (value: string) => void;
  customers: CustomerDto[];
  customerId: string;
  selectedCustomer: CustomerDto | null;
  onCustomerChange: (customerId: string) => void;
  dueDate: string;
  onDueDateChange: (value: string) => void;
  autoAllocateNsfp: boolean;
  onAutoAllocateNsfpChange: (value: boolean) => void;
  taxInvoiceNo: string;
  onTaxInvoiceNoChange: (value: string) => void;
  disabled?: boolean;
}

/**
 * "Billing Source & Customer" section of the Sales Invoice create sheet.
 * Supports FULL, DO_BASED (partial delivery), PROGRESS_TERMIN (% billing), and manual invoicing.
 */
export function SalesInvoiceDetailsSection({
  idPrefix,
  isAllBranchesScope,
  branches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  orders,
  salesOrderId,
  selectedOrder,
  onSalesOrderChange,
  invoiceMode,
  onInvoiceModeChange,
  orderDeliveryOrders,
  selectedDoIds,
  onToggleDo,
  progressPercent,
  onProgressPercentChange,
  progressLabel,
  onProgressLabelChange,
  customers,
  customerId,
  selectedCustomer,
  onCustomerChange,
  dueDate,
  onDueDateChange,
  autoAllocateNsfp,
  onAutoAllocateNsfpChange,
  taxInvoiceNo,
  onTaxInvoiceNoChange,
  disabled = false,
}: SalesInvoiceDetailsSectionProps) {
  const remainingProgress = selectedOrder
    ? Math.max(0, 100 - (selectedOrder.invoiced_progress_percent ?? 0))
    : 100;

  return (
    <ErpSplitFormSection
      title="Billing Source & Customer"
      description="Choose full, DO-based partial, or progress-termin billing from a Sales Order, or create a manual invoice."
    >
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <ErpBranchScopeField
          id={`${idPrefix}-branch`}
          variant="sheet"
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveBranchId}
          effectiveBranch={effectiveBranch}
          activeBranches={branches}
          onChange={onBranchChange}
        />

        <ErpFormField
          htmlFor={`${idPrefix}-due-date`}
          label="Due Date"
          required
          hint="Defaults from the customer's NET payment terms."
        >
          <ErpInput
            id={`${idPrefix}-due-date`}
            name="due_date"
            type="date"
            mono
            required
            disabled={disabled}
            noMargin
            className={`${ERP_SPLIT_INPUT_CLASS} tabular-nums`}
            value={dueDate}
            onChange={(e) => onDueDateChange(e.target.value)}
          />
        </ErpFormField>

        <SalesInvoiceSourceOrderField
          idPrefix={idPrefix}
          orders={orders}
          salesOrderId={salesOrderId}
          selectedOrder={selectedOrder}
          selectedCustomer={selectedCustomer}
          onSalesOrderChange={onSalesOrderChange}
          disabled={disabled}
        />

        {selectedOrder ? (
          <>
            <ErpFormField
              htmlFor={`${idPrefix}-invoice-mode`}
              label="Invoicing Mode"
              className="sm:col-span-2"
              hint={
                selectedOrder.remaining_invoicable_amount !== undefined
                  ? `Remaining billable on SO: ${formatIdr(selectedOrder.remaining_invoicable_amount)}`
                  : undefined
              }
            >
              <ErpSelect
                id={`${idPrefix}-invoice-mode`}
                value={invoiceMode}
                disabled={disabled}
                noMargin
                className={ERP_SPLIT_INPUT_CLASS}
                onChange={(e) =>
                  onInvoiceModeChange(e.target.value as SalesInvoiceMode)
                }
              >
                <option value="FULL">Full / Remaining Order Quantity</option>
                <option value="DO_BASED">
                  Partial by Delivery Order ({orderDeliveryOrders.length} DOs ready)
                </option>
                <option value="PROGRESS_TERMIN">
                  Progress / Termin Billing ({remainingProgress.toFixed(2)}% left)
                </option>
              </ErpSelect>
            </ErpFormField>

            {invoiceMode === "DO_BASED" ? (
              <div className="sm:col-span-2 rounded-lg border border-line bg-bg/40 p-3 space-y-2 text-xs">
                <div className="font-semibold text-ink">
                  Select Dispatched Delivery Order(s) to Bill
                </div>
                {orderDeliveryOrders.length === 0 ? (
                  <p className="text-muted">
                    No dispatched Delivery Orders with uninvoiced quantities found for this Sales Order.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {orderDeliveryOrders.map((d) => {
                      const checked = selectedDoIds.includes(d.id);
                      const billableQty = d.lines.reduce(
                        (sum, l) =>
                          sum +
                          (l.remaining_to_invoice_qty ??
                            Math.max(0, (l.dispatched_qty ?? 0) - (l.invoiced_qty ?? 0))),
                        0,
                      );
                      return (
                        <label
                          key={d.id}
                          className="flex cursor-pointer items-center justify-between rounded border border-line/70 bg-surface px-3 py-2 hover:border-accent/60"
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={disabled}
                              onChange={() => onToggleDo(d.id)}
                            />
                            <span className="font-mono font-semibold text-ink">
                              {d.do_number}
                            </span>
                            <span className="text-muted">({d.status})</span>
                          </div>
                          <span className="font-mono text-muted tabular-nums">
                            {billableQty} units unbilled
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}

            {invoiceMode === "PROGRESS_TERMIN" ? (
              <>
                <ErpFormField
                  htmlFor={`${idPrefix}-progress-pct`}
                  label="Progress Termin (%)"
                  required
                  hint={`Max remaining: ${remainingProgress.toFixed(2)}%`}
                >
                  <ErpInput
                    id={`${idPrefix}-progress-pct`}
                    type="number"
                    min="0.01"
                    max={String(remainingProgress || 100)}
                    step="0.01"
                    mono
                    disabled={disabled}
                    noMargin
                    className={ERP_SPLIT_INPUT_CLASS}
                    value={progressPercent}
                    onChange={(e) => onProgressPercentChange(e.target.value)}
                  />
                </ErpFormField>
                <ErpFormField
                  htmlFor={`${idPrefix}-progress-label`}
                  label="Termin Label"
                  hint="e.g. DP 30%, Termin 2 Progress, Final Pelunasan"
                >
                  <ErpInput
                    id={`${idPrefix}-progress-label`}
                    disabled={disabled}
                    noMargin
                    maxLength={120}
                    className={ERP_SPLIT_INPUT_CLASS}
                    placeholder="e.g. DP 30% / Termin 1"
                    value={progressLabel}
                    onChange={(e) => onProgressLabelChange(e.target.value)}
                  />
                </ErpFormField>
              </>
            ) : null}
          </>
        ) : (
          <SalesCustomerField
            idPrefix={idPrefix}
            variant="sheet"
            customers={customers}
            customerId={customerId}
            selectedCustomer={selectedCustomer}
            onCustomerChange={onCustomerChange}
          />
        )}

        <ErpFormField
          htmlFor={`${idPrefix}-tax-no`}
          label="Tax Invoice (Faktur Pajak / NSFP)"
          className="sm:col-span-2"
          hint="Auto-pulls sequential NSFP from active pool on issue when left blank, or enter manual override."
        >
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs text-ink">
              <input
                type="checkbox"
                checked={autoAllocateNsfp}
                disabled={disabled || Boolean(taxInvoiceNo.trim())}
                onChange={(e) => onAutoAllocateNsfpChange(e.target.checked)}
              />
              <span>Auto-allocate next sequential NSFP from active pool upon issuance</span>
            </label>
            <ErpInput
              id={`${idPrefix}-tax-no`}
              name="tax_invoice_no"
              mono
              maxLength={100}
              disabled={disabled}
              noMargin
              className={ERP_SPLIT_INPUT_CLASS}
              placeholder="Optional manual override (e.g. 010.000-26.00000001)"
              value={taxInvoiceNo}
              onChange={(e) => onTaxInvoiceNoChange(e.target.value)}
            />
          </div>
        </ErpFormField>
      </div>
    </ErpSplitFormSection>
  );
}
