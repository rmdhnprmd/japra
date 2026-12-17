"use client";

import type { CustomerCreditSourceDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { AlertTriangle, Send, ShieldAlert } from "lucide-react";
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
import {
  type CustomerRefundPayload,
  useCustomerRefundForm,
} from "./useCustomerRefundForm";

interface CustomerRefundModalProps {
  open: boolean;
  customerId: string;
  customerName: string;
  branchScopeId?: string;
  availableCredit: number;
  sources: CustomerCreditSourceDto[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: CustomerRefundPayload) => Promise<boolean>;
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
  const form = useCustomerRefundForm({
    open,
    customerId,
    branchScopeId,
    availableCredit,
    sources,
    onClose,
    onSubmit,
  });

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      title="Request Customer Refund"
      titleId="request-customer-refund-modal-title"
      subtitle={`Disburse unused 2115 overpayment credit back to ${customerName} via Approval Inbox.`}
      panelClassName="w-full max-w-lg"
      onSubmit={form.handleSubmit}
      submitting={submitting}
      submitDisabled={!form.isValid || submitting}
      submitLabel={submitting ? "Submitting..." : "Submit Refund Request"}
      submitIcon={<Send className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={form.isValid}
          isDirty={form.parsedAmount > 0 && form.reason.trim().length >= 3}
          incompleteLabel="Complete amount, bank account, and reason"
          dirtyLabel={`Reserves ${formatIdr(form.parsedAmount)} until approval`}
          cleanLabel="Enter refund details"
        />
      }
    >
      <ErpSplitFormCanvas className="space-y-4 px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <div className="rounded-xl border border-line bg-surface-2/40 p-3 text-xs">
          <p className="text-[11px] text-muted">Available Credit in Selected Branch (2115)</p>
          <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--tint-ink-mint)]">
            {formatIdr(form.branchAvailableCredit)}
          </p>
        </div>

        {!branchScopeId && form.branchOptions.length > 1 ? (
          <ErpFormField htmlFor="refund-branch" label="Issuing Branch" required>
            <ErpSelect
              id="refund-branch"
              value={form.activeBranchId}
              onChange={(e) => form.setSelectedBranchId(e.target.value)}
              disabled={submitting}
            >
              {form.branchOptions.map((b) => (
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
            form.loadingAccounts
              ? "Loading branch Cash/Bank accounts..."
              : form.selectedAccount
                ? `Current balance: ${formatIdr(form.selectedAccount.balance)}`
                : undefined
          }
        >
          <ErpSelect
            id="refund-cash-bank"
            value={form.cashBankAccountId}
            onChange={(e) => form.setCashBankAccountId(e.target.value)}
            disabled={submitting || form.loadingAccounts || form.accounts.length === 0}
          >
            {form.accounts.length === 0 ? (
              <option value="">No active Cash/Bank account in branch</option>
            ) : (
              form.accounts.map((acc) => (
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
            hint={`Max ${formatIdr(form.branchAvailableCredit)}`}
          >
            <ErpAffixedInput
              id="refund-amount"
              type="number"
              min="0.01"
              max={form.branchAvailableCredit > 0 ? String(form.branchAvailableCredit) : undefined}
              step="1000"
              required
              disabled={submitting || form.branchAvailableCredit <= 0}
              value={form.amount}
              onChange={(e) => form.setAmount(e.target.value)}
              prefix="Rp"
            />
          </ErpFormField>

          <ErpFormField htmlFor="refund-date" label="Refund Date">
            <ErpInput
              id="refund-date"
              type="date"
              disabled={submitting}
              value={form.refundDate}
              onChange={(e) => form.setRefundDate(e.target.value)}
            />
          </ErpFormField>
        </div>

        {form.exceedsAccountBalance ? (
          <ErpCallout
            tone="danger"
            size="sm"
            icon={<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          >
            <p className="font-semibold">Insufficient Cash/Bank Balance</p>
            <p className="mt-0.5">
              {form.selectedAccount?.name} currently holds{" "}
              {formatIdr(form.selectedAccount?.balance ?? 0)}, which is below{" "}
              {formatIdr(form.parsedAmount)}.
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
            value={form.transferRef}
            onChange={(e) => form.setTransferRef(e.target.value)}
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
            value={form.reason}
            onChange={(e) => form.setReason(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="refund-notes" label="Additional Notes">
          <ErpTextarea
            id="refund-notes"
            rows={2}
            disabled={submitting}
            value={form.notes}
            onChange={(e) => form.setNotes(e.target.value)}
          />
        </ErpFormField>

        <ErpPaymentProofField
          id="refund-payment-proof"
          file={form.paymentProofFile}
          onChange={form.setPaymentProofFile}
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
            Cash is NOT disbursed until an independent approver approves in the Approval Inbox.
            Approved refunds post{" "}
            <span className="font-mono text-ink">DR 2115 / CR Cash/Bank</span>.
          </p>
        </ErpCallout>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
