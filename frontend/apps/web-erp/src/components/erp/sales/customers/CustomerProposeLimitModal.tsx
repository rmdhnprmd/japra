"use client";

import type { CustomerDto } from "@japra/api-contract";
import { Check, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpDetailSpecList } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import {
  ErpAffixedInput,
  ErpFormField,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpLockedCodeBadge,
  ErpModalDirtyStatus,
  ErpSheetModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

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
          <section className="pb-5">
            <ErpSheetSummaryStrip
              items={[
                {
                  label: "Current Limit",
                  value: formatIdr(currentLimit),
                  mono: true,
                },
                {
                  label: "Open AR Exposure",
                  value: formatIdr(openArBalance),
                  mono: true,
                  tone: openArBalance > currentLimit ? "danger" : "default",
                },
              ]}
            />

            {hasPendingProposal ? (
              <ErpGovernanceNote
                icon={ShieldAlert}
                tone="warning"
                title="Pending Proposal"
                className="mt-4 border-t border-line pt-4"
              >
                A request for{" "}
                <span className="font-mono font-semibold tabular-nums text-ink">
                  {formatIdr(customer.pending_credit_limit ?? 0)}
                </span>{" "}
                is awaiting review. Submitting a new amount replaces it.
              </ErpGovernanceNote>
            ) : null}
          </section>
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
            <div className="mt-5 space-y-3 border-t border-line/70 pt-4">
              <ErpDetailSpecList
                rows={[
                  {
                    label: "Projected Available Credit",
                    value: formatIdr(projectedAvailable),
                    mono: true,
                    tone: projectedAvailable < 0 ? "danger" : "positive",
                  },
                  {
                    label: "Projected Utilization",
                    value: `${projectedUtilizationPct}%`,
                    mono: true,
                    tone:
                      projectedUtilizationPct >= 90 ? "danger" : "default",
                  },
                ]}
              />
              <ErpProgressBar
                value={projectedUtilizationPct}
                height="xs"
                trackTone="line"
                tone={
                  projectedUtilizationPct >= 90
                    ? "danger"
                    : projectedUtilizationPct >= 70
                      ? "warning"
                      : "accent"
                }
              />
              {isBelowOpenAr ? (
                <p className="text-[11.5px] leading-relaxed text-warning">
                  Below current open AR exposure; new orders will require credit
                  review until balance is settled.
                </p>
              ) : null}
            </div>
          ) : null}
        </section>

        <section className="pt-5">
          <ErpGovernanceNote
            icon={ShieldCheck}
            tone="accent"
            title="Approval Workflow"
          >
            Credit limit changes are routed to the Approval Inbox before taking
            effect.
          </ErpGovernanceNote>
        </section>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
