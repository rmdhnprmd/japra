"use client";

import type { CustomerDto } from "@japra/api-contract";
import Link from "next/link";
import { ErpFormField, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatIdr } from "@/lib/workspace/formatters";

interface SalesCustomerFieldProps {
  idPrefix: string;
  customers: CustomerDto[];
  customerId: string;
  selectedCustomer: CustomerDto | null;
  onCustomerChange: (customerId: string) => void;
  creditCheckTotal?: number;
}

/**
 * Shared customer selector and credit/contact preview card used in Sales document creation forms.
 */
export function SalesCustomerField({
  idPrefix,
  customers,
  customerId,
  selectedCustomer,
  onCustomerChange,
  creditCheckTotal,
}: SalesCustomerFieldProps) {
  const exceedsAvailableCredit =
    selectedCustomer !== null &&
    creditCheckTotal !== undefined &&
    creditCheckTotal > selectedCustomer.available_credit;

  return (
    <>
      <ErpFormField
        htmlFor={`${idPrefix}-customer`}
        label="Customer"
        required
        className="sm:col-span-2"
        labelAction={
          <Link
            href="/sales/customers"
            className="text-[11px] font-medium text-accent hover:underline"
          >
            Manage Customers →
          </Link>
        }
        hint={
          customers.length === 0 ? (
            <span className="text-warning-ink">
              No customers registered yet. Add a customer in the Customers menu first.
            </span>
          ) : undefined
        }
      >
        <ErpSelect
          id={`${idPrefix}-customer`}
          name="customer_id"
          required
          value={customerId}
          onChange={(e) => onCustomerChange(e.target.value)}
          className="mt-1.5"
        >
          <option value="">Select customer...</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.name}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>

      {selectedCustomer ? (
        <div className="sm:col-span-2 rounded-xl border border-line bg-bg/60 p-3 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink">
              {selectedCustomer.code} — {selectedCustomer.name}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <ErpStatusBadge tone="surface" className="font-normal">
                Terms: NET {selectedCustomer.payment_terms_days} days
              </ErpStatusBadge>
              <ErpStatusBadge
                tone={exceedsAvailableCredit ? "warning" : "surface"}
                className="font-normal"
              >
                Avail. Credit: {formatIdr(selectedCustomer.available_credit)}
              </ErpStatusBadge>
            </div>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-muted">
            <span>Email: {selectedCustomer.contact_email ?? "Not set"}</span>
            <span>Phone: {selectedCustomer.phone_number ?? "Not set"}</span>
            {selectedCustomer.tax_id_npwp ? (
              <span>NPWP: {selectedCustomer.tax_id_npwp}</span>
            ) : null}
          </div>
          {exceedsAvailableCredit ? (
            <p className="mt-2 text-[11px] font-medium text-warning-ink">
              Order total ({formatIdr(creditCheckTotal)}) exceeds available credit. Submitting
              on Credit Terms will require a Credit Override escalation.
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
