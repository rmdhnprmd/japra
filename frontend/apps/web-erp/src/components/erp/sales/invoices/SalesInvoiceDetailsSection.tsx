"use client";

import type { CustomerDto, SalesOrderDto } from "@japra/api-contract";
import { Building2 } from "lucide-react";
import { SalesCustomerField } from "@/components/erp/sales/shared/SalesCustomerField";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface SalesInvoiceDetailsSectionProps {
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
  notes: string;
  onNotesChange: (value: string) => void;
}

export function SalesInvoiceDetailsSection({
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
  notes,
  onNotesChange,
}: SalesInvoiceDetailsSectionProps) {
  return (
    <ErpFormSectionCard
      icon={Building2}
      title="Invoice Details"
      description="Bill from a Confirmed/Delivered Sales Order (recommended) or issue a manual multi-line invoice."
    >
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <ErpBranchScopeField
          id="create-invoice-branch"
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveBranchId}
          effectiveBranch={effectiveBranch}
          activeBranches={branches}
          onChange={onBranchChange}
        />

        <ErpFormField
          htmlFor="create-invoice-due-date"
          label="Due Date"
          required
        >
          <ErpInput
            id="create-invoice-due-date"
            name="due_date"
            type="date"
            required
            value={dueDate}
            onChange={(e) => onDueDateChange(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="create-invoice-so"
          label="Source Sales Order"
          className="sm:col-span-2"
          hint={
            orders.length === 0
              ? "No confirmed or delivered Sales Orders waiting to be invoiced in this branch. You can still issue a manual invoice below."
              : "Selecting a Sales Order automatically bills its confirmed lines and marks the SO as Invoiced."
          }
        >
          <ErpSelect
            id="create-invoice-so"
            name="sales_order_id"
            value={salesOrderId}
            onChange={(e) => onSalesOrderChange(e.target.value)}
          >
            <option value="">
              -- Manual Invoice (No Source Sales Order) --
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
          <div className="rounded-xl border border-line bg-bg/60 p-3.5 text-xs sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono font-semibold text-accent">
                  {selectedOrder.so_number}
                </span>
                <span className="mx-2 text-muted">·</span>
                <span className="font-medium text-ink">
                  {selectedOrder.customer_name ?? "Customer"}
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
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
              <span>
                Lines:{" "}
                <span className="font-mono font-medium text-ink">
                  {selectedOrder.lines.length}
                </span>
              </span>
              <span>
                Order Total:{" "}
                <span className="font-mono font-medium text-ink">
                  {formatIdr(selectedOrder.total_amount)}
                </span>
              </span>
              {selectedCustomer?.tax_id_npwp ? (
                <span>
                  NPWP:{" "}
                  <span className="font-mono font-medium text-ink">
                    {selectedCustomer.tax_id_npwp}
                  </span>
                </span>
              ) : null}
            </div>
          </div>
        ) : (
          <SalesCustomerField
            idPrefix="create-invoice"
            customers={customers}
            customerId={customerId}
            selectedCustomer={selectedCustomer}
            onCustomerChange={onCustomerChange}
          />
        )}

        <ErpFormField
          htmlFor="create-invoice-tax-no"
          label="Tax Invoice (Faktur Pajak) No."
          className="sm:col-span-2"
        >
          <ErpInput
            id="create-invoice-tax-no"
            name="tax_invoice_no"
            maxLength={100}
            placeholder="e.g. 010.000-26.00000001 (optional)"
            value={taxInvoiceNo}
            onChange={(e) => onTaxInvoiceNoChange(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="create-invoice-notes"
          label="Internal Notes (optional)"
          className="sm:col-span-2"
        >
          <ErpTextarea
            id="create-invoice-notes"
            name="notes"
            rows={2}
            maxLength={1000}
            placeholder="Billing instructions, PO reference from customer, or AR reconciliation remark..."
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
          />
        </ErpFormField>
      </div>
    </ErpFormSectionCard>
  );
}
