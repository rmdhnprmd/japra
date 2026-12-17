"use client";

import type { CustomerDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { AlertTriangle } from "lucide-react";
import { ErpPartySelectField } from "@/components/erp/shared/forms/ErpPartySelectField";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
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
  const exceedsAvailableCredit =
    selectedCustomer !== null &&
    creditCheckTotal !== undefined &&
    creditCheckTotal > selectedCustomer.available_credit;

  const creditWarningText = exceedsAvailableCredit
    ? `Order total (${formatIdr(creditCheckTotal)}) exceeds available credit. Submitting on Credit Terms will require a Credit Override escalation.`
    : null;

  return (
    <ErpPartySelectField
      id={`${idPrefix}-customer`}
      name="customer_id"
      label="Customer"
      placeholder="Select customer..."
      emptyHint="No customers registered yet. Add a customer in the Customers menu first."
      manageHref="/sales/customers"
      manageLabel="Manage Customers →"
      parties={customers}
      value={customerId}
      selectedParty={selectedCustomer}
      onChange={onCustomerChange}
      disabled={disabled}
      variant={variant}
      sheetExtraMetrics={
        selectedCustomer ? (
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
        ) : null
      }
      cardExtraBadges={
        selectedCustomer ? (
          <ErpStatusBadge
            tone={exceedsAvailableCredit ? "warning" : "surface"}
            className="font-normal"
          >
            Avail. Credit: {formatIdr(selectedCustomer.available_credit)}
          </ErpStatusBadge>
        ) : null
      }
      sheetFooter={
        creditWarningText ? (
          <div className="border-t border-line/70 pt-2.5">
            <ErpGovernanceNote
              icon={AlertTriangle}
              tone="warning"
              title="Credit Limit Exceeded"
            >
              {creditWarningText}
            </ErpGovernanceNote>
          </div>
        ) : null
      }
      cardFooter={
        creditWarningText ? (
          <p className="mt-2 text-[11px] font-medium text-warning-ink">
            {creditWarningText}
          </p>
        ) : null
      }
    />
  );
}
