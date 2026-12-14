"use client";

import type { SalesInvoiceArReferenceMatchDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { ErpCheckboxField } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface SalesInvoiceArReferenceStatusBannerProps {
  sameCustomerMatches: SalesInvoiceArReferenceMatchDto[];
  otherCustomerMatches: SalesInvoiceArReferenceMatchDto[];
  confirmedCrossCustomer: boolean;
  onConfirmedCrossCustomerChange: (checked: boolean) => void;
}

export function SalesInvoiceArReferenceStatusBanner({
  sameCustomerMatches,
  otherCustomerMatches,
  confirmedCrossCustomer,
  onConfirmedCrossCustomerChange,
}: SalesInvoiceArReferenceStatusBannerProps) {
  if (otherCustomerMatches.length > 0) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-3 text-xs text-ink"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-warning"
            aria-hidden
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <p className="font-semibold text-ink">
                Transfer reference already used by another customer
              </p>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Verify this is not a typo or accidental reuse before confirming:
              </p>
            </div>
            <ul className="space-y-1 text-[11.5px]">
              {otherCustomerMatches.slice(0, 4).map((m) => (
                <li
                  key={m.invoice_id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface/80 px-2.5 py-1"
                >
                  <span className="min-w-0 truncate">
                    <span className="font-mono font-medium text-ink">
                      {m.invoice_number}
                    </span>
                    <span className="mx-1.5 text-muted">·</span>
                    <span className="text-muted">{m.customer_name}</span>
                  </span>
                  <span className="shrink-0 font-mono tabular-nums text-ink">
                    {formatIdr(m.paid_amount)}
                  </span>
                </li>
              ))}
            </ul>
            <ErpCheckboxField
              checked={confirmedCrossCustomer}
              onChange={(e) =>
                onConfirmedCrossCustomerChange(e.target.checked)
              }
              className="size-3.5"
              labelClassName="cursor-pointer pt-0.5 text-[11.5px] font-medium text-ink select-none"
              label="I confirm this transfer reference is intentional and want to proceed."
            />
          </div>
        </div>
      </div>
    );
  }

  if (sameCustomerMatches.length > 0) {
    return (
      <div
        role="status"
        className="rounded-xl border border-accent/25 bg-accent/5 px-3.5 py-2.5 text-xs text-ink"
      >
        <div className="flex items-start gap-2">
          <CheckCircle2
            className="mt-0.5 size-4 shrink-0 text-accent"
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-ink">
              Matches existing transfer reference for this customer
            </p>
            <p className="mt-0.5 text-[11.5px] text-muted">
              Already applied to{" "}
              {sameCustomerMatches
                .slice(0, 4)
                .map((m) => `${m.invoice_number} (${formatIdr(m.paid_amount)})`)
                .join(", ")}
              {sameCustomerMatches.length > 4
                ? ` +${sameCustomerMatches.length - 4} more`
                : ""}
              .
            </p>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
