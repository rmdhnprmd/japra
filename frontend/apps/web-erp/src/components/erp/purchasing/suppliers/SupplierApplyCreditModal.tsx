"use client";

import type {
  SupplierCreditSourceDto,
  SupplierOpenBillForCreditDto,
} from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { Check, Info } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpAffixedInput,
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpModalDirtyStatus, ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";

interface SupplierApplyCreditModalProps {
  open: boolean;
  supplierName: string;
  availableCredit: number;
  sources?: SupplierCreditSourceDto[];
  openBills: SupplierOpenBillForCreditDto[];
  fixedBill?: SupplierOpenBillForCreditDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onApply: (payload: {
    billId: string;
    branchId?: string;
    amount: number;
    applicationDate?: string;
    notes?: string;
  }) => Promise<boolean>;
}

function resolveBranchCredit(
  availableCredit: number,
  sources: SupplierCreditSourceDto[] | undefined,
  bill: SupplierOpenBillForCreditDto | null,
): number {
  if (!sources || !bill) return availableCredit;
  const sum = sources.filter((s) => s.branch_id === bill.branch_id).reduce((acc, s) => acc + s.remaining_amount, 0);
  return Math.min(availableCredit, Math.round(sum * 10000) / 10000);
}

export function SupplierApplyCreditModal({
  open, supplierName, availableCredit, sources, openBills, fixedBill = null, submitting, errorMessage, onClose, onApply,
}: SupplierApplyCreditModalProps) {
  const billsList = useMemo(() => (fixedBill ? [fixedBill] : openBills), [fixedBill, openBills]);
  const [selectedBillId, setSelectedBillId] = useState("");
  const [amount, setAmount] = useState("");
  const [applicationDate, setApplicationDate] = useState("");
  const [notes, setNotes] = useState("");
  const [prevOpen, setPrevOpen] = useState(false);

  const activeBill = useMemo(
    () => fixedBill ?? billsList.find((b) => b.id === selectedBillId) ?? billsList[0] ?? null,
    [fixedBill, billsList, selectedBillId],
  );
  const branchAvailableCredit = useMemo(() => resolveBranchCredit(availableCredit, sources, activeBill), [availableCredit, sources, activeBill]);
  const maxApplicable = activeBill ? Math.max(0, Math.min(activeBill.remaining_balance, branchAvailableCredit)) : 0;

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      const initial = fixedBill ?? billsList[0] ?? null;
      const cap = initial ? Math.max(0, Math.min(initial.remaining_balance, resolveBranchCredit(availableCredit, sources, initial))) : 0;
      setSelectedBillId(initial?.id ?? "");
      setAmount(cap > 0 ? String(cap) : "");
      setApplicationDate(new Date().toISOString().slice(0, 10));
      setNotes("");
    }
  }

  function handleBillSelect(nextId: string) {
    setSelectedBillId(nextId);
    const next = billsList.find((b) => b.id === nextId) ?? null;
    if (!next) return;
    const cap = Math.max(0, Math.min(next.remaining_balance, resolveBranchCredit(availableCredit, sources, next)));
    setAmount(cap > 0 ? String(cap) : "");
  }

  const parsedAmount = Number(amount);
  const isValidAmount = amount.trim() !== "" && Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= maxApplicable + 0.0001;
  const canSubmit = Boolean(activeBill) && isValidAmount && !submitting;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeBill || !isValidAmount) return;
    const ok = await onApply({
      billId: activeBill.id, branchId: activeBill.branch_id, amount: parsedAmount,
      applicationDate: applicationDate || undefined, notes: notes.trim() || undefined,
    });
    if (ok) onClose();
  }

  return (
    <ErpSheetModal
      open={open} onClose={onClose} title="Apply Supplier Credit (1125)" titleId="apply-supplier-credit-modal-title"
      subtitle={`Offset open Accounts Payable (2101) for ${supplierName}.`} panelClassName="w-full max-w-lg"
      errorMessage={errorMessage} onSubmit={handleSubmit} submitting={submitting} submitDisabled={!canSubmit}
      submitLabel={submitting ? "Applying..." : "Apply Credit"} submitIcon={<Check className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={canSubmit} isDirty={isValidAmount} cleanLabel="Select bill and amount"
          incompleteLabel={maxApplicable <= 0 ? "No matching branch credit or open AP" : "Enter valid amount within cap"}
          dirtyLabel={`Will apply ${formatIdr(parsedAmount)} (FIFO)`}
        />
      }
    >
      <ErpSplitFormCanvas className="space-y-4 px-5 py-5 sm:px-7 sm:py-6">
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface-2/40 p-3 text-xs">
          <div>
            <p className="text-[11px] text-muted">Branch Credit Available (1125)</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--tint-ink-mint)]">{formatIdr(branchAvailableCredit)}</p>
          </div>
          <div>
            <p className="text-[11px] text-muted">Bill Open AP (2101)</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">{formatIdr(activeBill?.remaining_balance ?? 0)}</p>
          </div>
        </div>

        {!fixedBill ? (
          <ErpFormField htmlFor="apply-supplier-credit-bill" label="Target Open Supplier Bill" required>
            <ErpSelect id="apply-supplier-credit-bill" value={activeBill?.id ?? ""} onChange={(e) => handleBillSelect(e.target.value)} disabled={submitting || billsList.length === 0}>
              {billsList.length === 0 ? <option value="">No open supplier bills available</option> : billsList.map((b) => (
                <option key={b.id} value={b.id}>{b.bill_number} — Open {formatIdr(b.remaining_balance)}{b.branch_name ? ` (${b.branch_name})` : ""}</option>
              ))}
            </ErpSelect>
          </ErpFormField>
        ) : (
          <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs">
            <span className="text-muted">Target Bill: </span>
            <span className="font-mono font-semibold text-ink">{fixedBill.bill_number}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ErpFormField
            htmlFor="apply-supplier-credit-amount" label="Amount to Apply" required hint={`Max ${formatIdr(maxApplicable)}`}
            labelAction={maxApplicable > 0 ? (
              <button type="button" disabled={submitting} onClick={() => setAmount(String(maxApplicable))} className="cursor-pointer text-[11px] font-medium text-accent hover:underline">
                Use Max
              </button>
            ) : undefined}
          >
            <ErpAffixedInput id="apply-supplier-credit-amount" type="number" min="0.01" max={maxApplicable > 0 ? String(maxApplicable) : undefined} step="any" required disabled={submitting || maxApplicable <= 0} value={amount} onChange={(e) => setAmount(e.target.value)} prefix="Rp" />
          </ErpFormField>
          <ErpFormField htmlFor="apply-supplier-credit-date" label="Application Date">
            <ErpInput id="apply-supplier-credit-date" type="date" disabled={submitting} value={applicationDate} onChange={(e) => setApplicationDate(e.target.value)} />
          </ErpFormField>
        </div>

        <ErpFormField htmlFor="apply-supplier-credit-notes" label="Notes">
          <ErpTextarea id="apply-supplier-credit-notes" rows={2} disabled={submitting} placeholder="Optional note referencing PO deposit or Debit Note..." value={notes} onChange={(e) => setNotes(e.target.value)} />
        </ErpFormField>

        <ErpCallout tone="accent" size="sm" icon={<Info className="mt-0.5 size-4 shrink-0" aria-hidden />}>
          <p className="font-semibold">Automated GL Posting</p>
          <p className="mt-0.5 text-muted">
            Consumes oldest 1125 credit sources in this branch first (FIFO) and posts{" "}
            <span className="font-mono text-ink">DR 2101 AP / CR 1125 Supplier Credit</span> without moving cash.
          </p>
        </ErpCallout>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
