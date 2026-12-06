"use client";

import type { CustomerDto, SalesOrderDto } from "@japra/api-contract";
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
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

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
  customers: CustomerDto[];
  customerId: string;
  selectedCustomer: CustomerDto | null;
  onCustomerChange: (customerId: string) => void;
  dueDate: string;
  onDueDateChange: (value: string) => void;
  taxInvoiceNo: string;
  onTaxInvoiceNoChange: (value: string) => void;
  disabled?: boolean;
}

/**
 * "Billing Source & Customer" section of the Sales Invoice create sheet.
 * Supports billing directly from a confirmed/delivered Sales Order or entering
 * a manual customer invoice with due date and optional Faktur Pajak number.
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
  customers,
  customerId,
  selectedCustomer,
  onCustomerChange,
  dueDate,
  onDueDateChange,
  taxInvoiceNo,
  onTaxInvoiceNoChange,
  disabled = false,
}: SalesInvoiceDetailsSectionProps) {
  const orderCustomerName =
    selectedCustomer?.name ?? selectedOrder?.customer_name ?? "Customer";

  return (
    <ErpSplitFormSection
      title="Billing Source & Customer"
      description="Choose the issuing branch, due date, and a confirmed Sales Order or manual customer."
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

        <ErpFormField
          htmlFor={`${idPrefix}-so`}
          label="Source Sales Order"
          className="sm:col-span-2"
          hint={
            orders.length === 0
              ? "No confirmed or delivered Sales Orders waiting to be invoiced in this branch. You can still issue a manual invoice below."
              : "Selecting a Sales Order bills its confirmed lines automatically and marks the order as Invoiced."
          }
        >
          <ErpSelect
            id={`${idPrefix}-so`}
            name="sales_order_id"
            disabled={disabled}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
            value={salesOrderId}
            onChange={(e) => onSalesOrderChange(e.target.value)}
          >
            <option value="">
              Manual Invoice (No Source Sales Order)
            </option>
            {orders.map((so) => (
              <option key={so.id} value={so.id}>
                {so.so_number} — {so.customer_name ?? "Customer"} (
                {formatIdr(so.total_amount)})
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        {selectedOrder ? (
          <div className="sm:col-span-2 border-y border-line/70 bg-bg/35 px-4 py-3 text-xs">
            <div className="flex items-start gap-3">
              <ErpUserAvatar
                src={selectedCustomer?.avatar_data_url}
                name={orderCustomerName}
                size="md"
                className="mt-0.5"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="font-mono text-[11.5px] font-semibold text-accent">
                      {selectedOrder.so_number}
                    </span>
                    <span className="truncate font-semibold text-ink">
                      {orderCustomerName}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ErpStatusBadge tone="surface">
                      {formatEnumLabel(selectedOrder.status)}
                    </ErpStatusBadge>
                    <ErpStatusBadge tone="surface">
                      {formatEnumLabel(selectedOrder.payment_terms_type)}
                    </ErpStatusBadge>
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
                  <span>
                    Lines{" "}
                    <span className="font-mono font-medium text-ink tabular-nums">
                      {selectedOrder.lines.length}
                    </span>
                  </span>
                  <span>
                    Order Total{" "}
                    <span className="font-mono font-semibold text-ink tabular-nums">
                      {formatIdr(selectedOrder.total_amount)}
                    </span>
                  </span>
                  {selectedCustomer?.tax_id_npwp ? (
                    <span>
                      NPWP{" "}
                      <span className="font-mono text-ink">
                        {selectedCustomer.tax_id_npwp}
                      </span>
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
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
          label="Tax Invoice (Faktur Pajak) No."
          className="sm:col-span-2"
          hint="Optional. Can also be attached later before tax reporting."
        >
          <ErpInput
            id={`${idPrefix}-tax-no`}
            name="tax_invoice_no"
            mono
            maxLength={100}
            disabled={disabled}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
            placeholder="e.g. 010.000-26.00000001"
            value={taxInvoiceNo}
            onChange={(e) => onTaxInvoiceNoChange(e.target.value)}
          />
        </ErpFormField>
      </div>
    </ErpSplitFormSection>
  );
}
