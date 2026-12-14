"use client";

import type { CustomerDto, SalesOrderDto } from "@japra/api-contract";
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

        <SalesInvoiceSourceOrderField
          idPrefix={idPrefix}
          orders={orders}
          salesOrderId={salesOrderId}
          selectedOrder={selectedOrder}
          selectedCustomer={selectedCustomer}
          onSalesOrderChange={onSalesOrderChange}
          disabled={disabled}
        />

        {!selectedOrder ? (
          <SalesCustomerField
            idPrefix={idPrefix}
            variant="sheet"
            customers={customers}
            customerId={customerId}
            selectedCustomer={selectedCustomer}
            onCustomerChange={onCustomerChange}
          />
        ) : null}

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
