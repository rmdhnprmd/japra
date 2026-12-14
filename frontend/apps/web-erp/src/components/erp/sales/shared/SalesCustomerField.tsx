"use client";

import type { CustomerDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpFormField, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";

interface SalesCustomerFieldProps {
  idPrefix: string;
  customers: CustomerDto[];
  customerId: string;
  selectedCustomer: CustomerDto | null;
  onCustomerChange: (customerId: string) => void;
  creditCheckTotal?: number;
  variant?: "card" | "sheet";
  disabled?: boolean;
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
  variant = "card",
  disabled = false,
}: SalesCustomerFieldProps) {
  const isSheet = variant === "sheet";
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
          disabled={disabled}
          onChange={(e) => onCustomerChange(e.target.value)}
          noMargin={isSheet}
          className={isSheet ? ERP_SPLIT_INPUT_CLASS : "mt-1.5"}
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
        isSheet ? (
          <div className="sm:col-span-2 space-y-2.5 border-y border-line/70 bg-bg/35 px-4 py-3 text-xs">
            <div className="flex items-start gap-3">
              <ErpUserAvatar
                src={selectedCustomer.avatar_data_url}
                name={selectedCustomer.name}
                size="md"
                className="mt-0.5"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="font-mono text-[11px] font-medium text-accent">
                      {selectedCustomer.code}
                    </span>
                    <span className="truncate font-semibold text-ink">
                      {selectedCustomer.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px]">
                    <span className="text-muted">
                      Terms{" "}
                      <span className="font-mono font-medium text-ink">
                        NET {selectedCustomer.payment_terms_days}d
                      </span>
                    </span>
                    <span className="text-muted">
                      Avail. Credit{" "}
                      <span
                        className={cn(
                          "font-mono font-semibold tabular-nums",
                          exceedsAvailableCredit ? "text-warning-ink" : "text-ink",
                        )}
                      >
                        {formatIdr(selectedCustomer.available_credit)}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
                  <span>{selectedCustomer.contact_email ?? "No email"}</span>
                  <span>{selectedCustomer.phone_number ?? "No phone"}</span>
                  {selectedCustomer.tax_id_npwp ? (
                    <span className="font-mono text-[11px]">
                      NPWP {selectedCustomer.tax_id_npwp}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {exceedsAvailableCredit ? (
              <div className="border-t border-line/70 pt-2.5">
                <ErpGovernanceNote
                  icon={AlertTriangle}
                  tone="warning"
                  title="Credit Limit Exceeded"
                >
                  Order total ({formatIdr(creditCheckTotal)}) exceeds available credit.
                  Submitting on Credit Terms will require a Credit Override escalation.
                </ErpGovernanceNote>
              </div>
            ) : null}
          </div>
        ) : (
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
        )
      ) : null}
    </>
  );
}
