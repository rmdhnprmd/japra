"use client";

import type {
  CustomerCreditSourceDto,
  CustomerOpenInvoiceForCreditDto,
} from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { Check, Info } from "lucide-react";
import { useMemo, useState } from "react";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpAffixedInput,
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpModalDirtyStatus,
  ErpSheetModal,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";

interface CustomerApplyCreditModalProps {
  open: boolean;
  customerName: string;
  availableCredit: number;
  sources?: CustomerCreditSourceDto[];
  openInvoices: CustomerOpenInvoiceForCreditDto[];
  fixedInvoice?: CustomerOpenInvoiceForCreditDto | null;
  submitting: boolean;
  onClose: () => void;
  onApply: (payload: {
    invoiceId: string;
    branchId?: string;
    amount: number;
    applicationDate?: string;
    notes?: string;
  }) => Promise<boolean>;
}

export function CustomerApplyCreditModal({
  open,
  customerName,
  availableCredit,
  sources,
  openInvoices,
  fixedInvoice = null,
  submitting,
  onClose,
  onApply,
}: CustomerApplyCreditModalProps) {
  const invoicesList = fixedInvoice ? [fixedInvoice] : openInvoices;
  const [selectedInvoiceId, setSelectedInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [applicationDate, setApplicationDate] = useState("");
  const [notes, setNotes] = useState("");
  const [prevOpen, setPrevOpen] = useState(false);

  const activeInvoice = useMemo(
    () =>
      fixedInvoice ??
      invoicesList.find((inv) => inv.id === selectedInvoiceId) ??
      invoicesList[0] ??
      null,
    [fixedInvoice, invoicesList, selectedInvoiceId],
  );

  const branchAvailableCredit = useMemo(() => {
    if (!sources || !activeInvoice) return availableCredit;
    const branchSum = sources
      .filter((s) => s.branch_id === activeInvoice.branch_id)
      .reduce((acc, s) => acc + s.remaining_amount, 0);
    return Math.min(availableCredit, Math.round(branchSum * 10000) / 10000);
  }, [sources, activeInvoice, availableCredit]);

  const maxApplicable = activeInvoice
    ? Math.max(0, Math.min(activeInvoice.remaining_balance, branchAvailableCredit))
    : 0;

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      const initialInv = fixedInvoice ?? invoicesList[0] ?? null;
      setSelectedInvoiceId(initialInv?.id ?? "");
      const branchCredit =
        sources && initialInv
          ? Math.min(
              availableCredit,
              sources
                .filter((s) => s.branch_id === initialInv.branch_id)
                .reduce((acc, s) => acc + s.remaining_amount, 0),
            )
          : availableCredit;
      const defaultAmt = initialInv
        ? Math.max(0, Math.min(initialInv.remaining_balance, branchCredit))
        : 0;
      setAmount(defaultAmt > 0 ? String(defaultAmt) : "");
      setApplicationDate(new Date().toISOString().slice(0, 10));
      setNotes("");
    }
  }

  function handleInvoiceSelect(nextId: string) {
    setSelectedInvoiceId(nextId);
    const inv = invoicesList.find((i) => i.id === nextId) ?? null;
    if (!inv) return;
    const branchCredit =
      sources
        ? Math.min(
            availableCredit,
            sources
              .filter((s) => s.branch_id === inv.branch_id)
              .reduce((acc, s) => acc + s.remaining_amount, 0),
          )
        : availableCredit;
    const suggested = Math.max(0, Math.min(inv.remaining_balance, branchCredit));
    setAmount(suggested > 0 ? String(suggested) : "");
  }

  const parsedAmount = Number(amount);
  const isValidAmount =
    amount.trim() !== "" &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    parsedAmount <= maxApplicable + 0.0001;
  const canSubmit = Boolean(activeInvoice) && isValidAmount && !submitting;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeInvoice || !isValidAmount) return;
    const ok = await onApply({
      invoiceId: activeInvoice.id,
      branchId: activeInvoice.branch_id,
      amount: parsedAmount,
      applicationDate: applicationDate || undefined,
      notes: notes.trim() || undefined,
    });
    if (ok) {
      onClose();
    }
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      title="Apply Customer Credit (2115)"
      titleId="apply-customer-credit-modal-title"
      subtitle={`Offset open Accounts Receivable (1120) for ${customerName}.`}
      panelClassName="w-full max-w-lg"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!canSubmit}
      submitLabel={submitting ? "Applying..." : "Apply Credit"}
      submitIcon={<Check className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={canSubmit}
          isDirty={isValidAmount}
          incompleteLabel={
            maxApplicable <= 0
              ? "No matching branch credit or open AR"
              : "Enter valid amount within cap"
          }
          dirtyLabel={`Will apply ${formatIdr(parsedAmount)} (FIFO)`}
          cleanLabel="Select invoice and amount"
        />
      }
    >
      <ErpSplitFormCanvas className="space-y-4 px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface-2/40 p-3 text-xs">
          <div>
            <p className="text-[11px] text-muted">Branch Credit Available (2115)</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--tint-ink-mint)]">
              {formatIdr(branchAvailableCredit)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-muted">Invoice Open AR (1120)</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
              {formatIdr(activeInvoice?.remaining_balance ?? 0)}
            </p>
          </div>
        </div>

        {!fixedInvoice ? (
          <ErpFormField
            htmlFor="apply-credit-invoice"
            label="Target Open Invoice"
            required
          >
            <ErpSelect
              id="apply-credit-invoice"
              value={activeInvoice?.id ?? ""}
              onChange={(e) => handleInvoiceSelect(e.target.value)}
              disabled={submitting || invoicesList.length === 0}
            >
              {invoicesList.length === 0 ? (
                <option value="">No open invoices available</option>
              ) : (
                invoicesList.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoice_number} — Open {formatIdr(inv.remaining_balance)}
                    {inv.branch_name ? ` (${inv.branch_name})` : ""}
                  </option>
                ))
              )}
            </ErpSelect>
          </ErpFormField>
        ) : (
          <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs">
            <span className="text-muted">Target Invoice: </span>
            <span className="font-mono font-semibold text-ink">
              {fixedInvoice.invoice_number}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ErpFormField
            htmlFor="apply-credit-amount"
            label="Amount to Apply"
            required
            hint={`Max ${formatIdr(maxApplicable)}`}
          >
            <ErpAffixedInput
              id="apply-credit-amount"
              type="number"
              min="0.01"
              max={maxApplicable > 0 ? String(maxApplicable) : undefined}
              step="1000"
              required
              disabled={submitting || maxApplicable <= 0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              prefix="Rp"
            />
          </ErpFormField>

          <ErpFormField
            htmlFor="apply-credit-date"
            label="Application Date"
          >
            <ErpInput
              id="apply-credit-date"
              type="date"
              disabled={submitting}
              value={applicationDate}
              onChange={(e) => setApplicationDate(e.target.value)}
            />
          </ErpFormField>
        </div>

        <ErpFormField htmlFor="apply-credit-notes" label="Notes">
          <ErpTextarea
            id="apply-credit-notes"
            rows={2}
            disabled={submitting}
            placeholder="Optional note referencing customer instruction..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </ErpFormField>

        <ErpCallout
          tone="accent"
          size="sm"
          icon={<Info className="mt-0.5 size-4 shrink-0" aria-hidden />}
        >
          <p className="font-semibold">Automated GL Posting</p>
          <p className="mt-0.5 text-muted">
            Consumes oldest 2115 credit sources in this branch first (FIFO) and posts{" "}
            <span className="font-mono text-ink">DR 2115 / CR 1120</span> without moving cash.
          </p>
        </ErpCallout>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
