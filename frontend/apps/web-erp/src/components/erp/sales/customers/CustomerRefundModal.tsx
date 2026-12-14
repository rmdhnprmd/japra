"use client";

import type {
  CashBankAccountDto,
  CustomerCreditSourceDto,
} from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { AlertTriangle, Send, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpAffixedInput,
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPaymentProofField } from "@/components/erp/shared/forms/ErpPaymentProofField";
import {
  ErpModalDirtyStatus,
  ErpSheetModal,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { fetchCashBankOverview } from "@/lib/workspace/workspaceClient";

interface CustomerRefundModalProps {
  open: boolean;
  customerId: string;
  customerName: string;
  branchScopeId?: string;
  availableCredit: number;
  sources: CustomerCreditSourceDto[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    customerId: string;
    branchId: string;
    cashBankAccountId: string;
    amount: number;
    refundDate?: string;
    transferReference?: string;
    reason: string;
    notes?: string;
    paymentProof?: File | null;
  }) => Promise<boolean>;
}

export function CustomerRefundModal({
  open,
  customerId,
  customerName,
  branchScopeId,
  availableCredit,
  sources,
  submitting,
  onClose,
  onSubmit,
}: CustomerRefundModalProps) {
  const branchOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; credit: number }>();
    for (const s of sources) {
      const existing = map.get(s.branch_id);
      if (existing) {
        existing.credit += s.remaining_amount;
      } else {
        map.set(s.branch_id, {
          id: s.branch_id,
          name: s.branch_name ?? "Branch",
          credit: s.remaining_amount,
        });
      }
    }
    return Array.from(map.values());
  }, [sources]);

  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [refundDate, setRefundDate] = useState("");
  const [transferRef, setTransferRef] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  const activeBranchId =
    branchScopeId || selectedBranchId || branchOptions[0]?.id || "";

  const branchAvailableCredit = useMemo(() => {
    const matched = branchOptions.find((b) => b.id === activeBranchId);
    if (!matched) return availableCredit;
    return Math.min(availableCredit, Math.round(matched.credit * 10000) / 10000);
  }, [branchOptions, activeBranchId, availableCredit]);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      const initBranch = branchScopeId || branchOptions[0]?.id || "";
      setSelectedBranchId(initBranch);
      const branchMatch = branchOptions.find((b) => b.id === initBranch);
      const defaultAmt = branchMatch
        ? Math.min(availableCredit, Math.round(branchMatch.credit * 10000) / 10000)
        : availableCredit;
      setAmount(defaultAmt > 0 ? String(defaultAmt) : "");
      setRefundDate(new Date().toISOString().slice(0, 10));
      setTransferRef("");
      setReason("");
      setNotes("");
      setPaymentProofFile(null);
    }
  }

  const loadAccounts = useCallback(async (branchId: string) => {
    if (!branchId) {
      setAccounts([]);
      return;
    }
    setLoadingAccounts(true);
    const res = await fetchCashBankOverview(branchId);
    setLoadingAccounts(false);
    if (res.ok && res.data) {
      const active = res.data.accounts.filter((a) => a.is_active !== false);
      setAccounts(active);
      setCashBankAccountId((prev) =>
        active.some((a) => a.id === prev) ? prev : (active[0]?.id ?? ""),
      );
    } else {
      setAccounts([]);
    }
  }, []);

  useEffect(() => {
    if (open && activeBranchId) {
      const timer = setTimeout(() => {
        void loadAccounts(activeBranchId);
      }, 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [open, activeBranchId, loadAccounts]);

  const selectedAccount = accounts.find((a) => a.id === cashBankAccountId) ?? null;
  const parsedAmount = Number(amount);
  const exceedsCredit =
    Number.isFinite(parsedAmount) && parsedAmount > branchAvailableCredit + 0.0001;
  const exceedsAccountBalance =
    selectedAccount !== null &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > selectedAccount.balance + 0.0001;

  const isValid =
    Boolean(activeBranchId) &&
    Boolean(cashBankAccountId) &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    !exceedsCredit &&
    !exceedsAccountBalance &&
    reason.trim().length >= 3;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValid) return;
    const ok = await onSubmit({
      customerId,
      branchId: activeBranchId,
      cashBankAccountId,
      amount: parsedAmount,
      refundDate: refundDate || undefined,
      transferReference: transferRef.trim() || undefined,
      reason: reason.trim(),
      notes: notes.trim() || undefined,
      paymentProof: paymentProofFile,
    });
    if (ok) {
      onClose();
    }
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      title="Request Customer Refund"
      titleId="request-customer-refund-modal-title"
      subtitle={`Disburse unused 2115 overpayment credit back to ${customerName} via Approval Inbox.`}
      panelClassName="w-full max-w-lg"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!isValid || submitting}
      submitLabel={submitting ? "Submitting..." : "Submit Refund Request"}
      submitIcon={<Send className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={isValid}
          isDirty={parsedAmount > 0 && reason.trim().length >= 3}
          incompleteLabel="Complete amount, bank account, and reason"
          dirtyLabel={`Reserves ${formatIdr(parsedAmount)} until approval`}
          cleanLabel="Enter refund details"
        />
      }
    >
      <ErpSplitFormCanvas className="space-y-4 px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <div className="rounded-xl border border-line bg-surface-2/40 p-3 text-xs">
          <p className="text-[11px] text-muted">Available Credit in Selected Branch (2115)</p>
          <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--tint-ink-mint)]">
            {formatIdr(branchAvailableCredit)}
          </p>
        </div>

        {!branchScopeId && branchOptions.length > 1 ? (
          <ErpFormField htmlFor="refund-branch" label="Issuing Branch" required>
            <ErpSelect
              id="refund-branch"
              value={activeBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              disabled={submitting}
            >
              {branchOptions.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} — Credit {formatIdr(b.credit)}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        ) : null}

        <ErpFormField
          htmlFor="refund-cash-bank"
          label="Disburse From Cash / Bank Account"
          required
          hint={
            loadingAccounts
              ? "Loading branch Cash/Bank accounts..."
              : selectedAccount
                ? `Current balance: ${formatIdr(selectedAccount.balance)}`
                : undefined
          }
        >
          <ErpSelect
            id="refund-cash-bank"
            value={cashBankAccountId}
            onChange={(e) => setCashBankAccountId(e.target.value)}
            disabled={submitting || loadingAccounts || accounts.length === 0}
          >
            {accounts.length === 0 ? (
              <option value="">No active Cash/Bank account in branch</option>
            ) : (
              accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({formatIdr(acc.balance)})
                </option>
              ))
            )}
          </ErpSelect>
        </ErpFormField>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ErpFormField
            htmlFor="refund-amount"
            label="Refund Amount"
            required
            hint={`Max ${formatIdr(branchAvailableCredit)}`}
          >
            <ErpAffixedInput
              id="refund-amount"
              type="number"
              min="0.01"
              max={branchAvailableCredit > 0 ? String(branchAvailableCredit) : undefined}
              step="1000"
              required
              disabled={submitting || branchAvailableCredit <= 0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              prefix="Rp"
            />
          </ErpFormField>

          <ErpFormField htmlFor="refund-date" label="Refund Date">
            <ErpInput
              id="refund-date"
              type="date"
              disabled={submitting}
              value={refundDate}
              onChange={(e) => setRefundDate(e.target.value)}
            />
          </ErpFormField>
        </div>

        {exceedsAccountBalance ? (
          <ErpCallout
            tone="danger"
            size="sm"
            icon={<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          >
            <p className="font-semibold">Insufficient Cash/Bank Balance</p>
            <p className="mt-0.5">
              {selectedAccount?.name} currently holds {formatIdr(selectedAccount?.balance ?? 0)}, which is below {formatIdr(parsedAmount)}.
            </p>
          </ErpCallout>
        ) : null}

        <ErpFormField htmlFor="refund-transfer-ref" label="Planned Transfer / Voucher Ref">
          <ErpInput
            id="refund-transfer-ref"
            type="text"
            maxLength={120}
            disabled={submitting}
            placeholder="e.g. RFD-BCA-202612-001"
            value={transferRef}
            onChange={(e) => setTransferRef(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="refund-reason" label="Refund Reason" required>
          <ErpInput
            id="refund-reason"
            type="text"
            minLength={3}
            maxLength={500}
            required
            disabled={submitting}
            placeholder="e.g. Customer requested refund for double transfer"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="refund-notes" label="Additional Notes">
          <ErpTextarea
            id="refund-notes"
            rows={2}
            disabled={submitting}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </ErpFormField>

        <ErpPaymentProofField
          id="refund-payment-proof"
          file={paymentProofFile}
          onChange={setPaymentProofFile}
          disabled={submitting}
          label="Refund Transfer Proof (Optional)"
        />

        <ErpCallout
          tone="warning"
          size="sm"
          icon={<ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />}
        >
          <p className="font-semibold">Approval Inbox & Strict SoD</p>
          <p className="mt-0.5 text-muted">
            Cash is NOT disbursed until an independent approver approves in the Approval Inbox. Approved refunds post{" "}
            <span className="font-mono text-ink">DR 2115 / CR Cash/Bank</span>.
          </p>
        </ErpCallout>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
