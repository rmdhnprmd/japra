"use client";

import type { CustomerDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { Check } from "lucide-react";
import { useState } from "react";
import {
  CustomerProposeLimitApprovalNote,
  CustomerProposeLimitExposureSection,
  CustomerProposeLimitProjection,
} from "@/components/erp/sales/customers/CustomerProposeLimitSections";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpAffixedInput,
  ErpFormField,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpLockedCodeBadge,
  ErpModalDirtyStatus,
  ErpSheetModal,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { cn } from "@/lib/utils";

interface CustomerProposeLimitModalProps {
  customer: CustomerDto | null;
  open?: boolean;
  submitting: boolean;
  onClose: () => void;
  onExited?: () => void;
  onSave: (customerId: string, creditLimit: number) => Promise<boolean>;
}

function formatSignedDelta(delta: number): string {
  const prefix = delta > 0 ? "+" : "-";
  return `${prefix}${formatIdr(Math.abs(delta))}`;
}

export function CustomerProposeLimitModal({
  customer,
  open,
  submitting,
  onClose,
  onExited,
  onSave,
}: CustomerProposeLimitModalProps) {
  const isOpen = open ?? Boolean(customer);
  const [proposedLimit, setProposedLimit] = useState("");
  const [prevCustomer, setPrevCustomer] = useState<CustomerDto | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (customer !== prevCustomer || isOpen !== prevOpen) {
    setPrevCustomer(customer);
    setPrevOpen(isOpen);
    if (isOpen && customer) {
      setProposedLimit(String(customer.credit_limit));
    }
  }

  const parsedLimit = Number(proposedLimit);
  const isValid =
    proposedLimit.trim() !== "" &&
    Number.isFinite(parsedLimit) &&
    parsedLimit >= 0;
  const currentLimit = customer?.credit_limit ?? 0;
  const openArBalance = customer?.open_ar_balance ?? 0;
  const delta = isValid ? parsedLimit - currentLimit : 0;
  const isChanged = Boolean(customer) && isValid && delta !== 0;

  const projectedAvailable = parsedLimit - openArBalance;
  const projectedUtilizationPct =
    parsedLimit > 0
      ? Math.min(100, Math.round((openArBalance / parsedLimit) * 100))
      : openArBalance > 0
        ? 100
        : 0;
  const isBelowOpenAr = Boolean(customer) && isValid && parsedLimit < openArBalance;
  const hasPendingProposal =
    customer?.credit_limit_change_status === "PENDING_APPROVAL" &&
    customer.pending_credit_limit != null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customer || !isValid || !isChanged) return;
    const ok = await onSave(customer.id, parsedLimit);
    if (ok) {
      onClose();
    }
  }

  const deltaBadge =
    isChanged ? (
      <span
        className={cn(
          "font-mono text-[11.5px] font-medium tabular-nums",
          delta > 0 ? "text-[var(--tint-ink-mint)]" : "text-warning",
        )}
      >
        {formatSignedDelta(delta)}
      </span>
    ) : null;

  return (
    <ErpSheetModal
      open={isOpen}
      onClose={onClose}
      onExited={onExited}
      title="Propose Credit Limit"
      titleId="propose-credit-limit-modal-title"
      titleBadge={
        <ErpLockedCodeBadge
          code={customer?.code}
          title="Customer code"
        />
      }
      subtitle={
        customer?.name ?? "Submit a credit limit adjustment for approval."
      }
      panelClassName="w-full max-w-lg"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!isValid || !isChanged}
      submitLabel={submitting ? "Submitting..." : "Submit Proposal"}
      submitIcon={<Check className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={isValid}
          isDirty={isChanged}
          incompleteLabel="Enter a valid credit limit"
          dirtyLabel={
            delta > 0 ? "Credit limit increase" : "Credit limit reduction"
          }
          cleanLabel="Enter a different limit"
        />
      }
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        {customer ? (
          <CustomerProposeLimitExposureSection
            customer={customer}
            currentLimit={currentLimit}
            openArBalance={openArBalance}
            hasPendingProposal={hasPendingProposal}
          />
        ) : null}

        <section className="py-5 first:pt-0">
          <ErpFormField
            htmlFor="propose-customer-credit-limit"
            label="Proposed Credit Limit"
            required
            labelAction={deltaBadge}
            hint="Total B2B AR credit ceiling requested for this customer."
          >
            <ErpAffixedInput
              id="propose-customer-credit-limit"
              name="credit_limit"
              type="number"
              min="0"
              step="100000"
              required
              disabled={submitting}
              value={proposedLimit}
              onChange={(e) => setProposedLimit(e.target.value)}
              prefix="Rp"
              containerClassName="mt-1.5 h-11 gap-2 bg-surface border-line-strong/80 px-3.5 shadow-2xs"
              inputClassName="text-[15px] font-semibold tabular-nums"
            />
          </ErpFormField>

          {customer && isValid ? (
            <CustomerProposeLimitProjection
              projectedAvailable={projectedAvailable}
              projectedUtilizationPct={projectedUtilizationPct}
              isBelowOpenAr={isBelowOpenAr}
            />
          ) : null}
        </section>

        <CustomerProposeLimitApprovalNote />
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
