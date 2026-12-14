"use client";

import type { CustomerDto, SalesOrderDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface SalesInvoiceSourceOrderFieldProps {
  idPrefix: string;
  orders: SalesOrderDto[];
  salesOrderId: string;
  selectedOrder: SalesOrderDto | null;
  selectedCustomer: CustomerDto | null;
  onSalesOrderChange: (salesOrderId: string) => void;
  disabled?: boolean;
}

/**
 * Source Sales Order selector and selected-order summary card
 * inside the Sales Invoice "Billing Source & Customer" section.
 */
export function SalesInvoiceSourceOrderField({
  idPrefix,
  orders,
  salesOrderId,
  selectedOrder,
  selectedCustomer,
  onSalesOrderChange,
  disabled = false,
}: SalesInvoiceSourceOrderFieldProps) {
  const orderCustomerName =
    selectedCustomer?.name ?? selectedOrder?.customer_name ?? "Customer";

  return (
    <>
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
          <option value="">Manual Invoice (No Source Sales Order)</option>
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
      ) : null}
    </>
  );
}
