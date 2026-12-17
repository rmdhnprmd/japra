"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { ArrowLeftRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AnalyticDimensionSelectors } from "@/components/erp/finance/shared/AnalyticDimensionSelectors";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { formatIdr } from "@/lib/workspace/formatters";

interface CashBankTransferModalProps {
  open: boolean;
  accounts: CashBankAccountDto[];
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onTransfer: (payload: {
    branch_id?: string;
    source_account_id: string;
    destination_account_id: string;
    amount: number;
    transfer_date?: string;
    reference?: string;
    notes?: string;
    cost_center_id?: string | null;
    department_id?: string | null;
    project_id?: string | null;
  }) => Promise<boolean>;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Quiet-luxury sheet modal to transfer funds between two active Cash/Bank accounts
 * in the same branch and auto-post a balanced GL transfer journal.
 */
export function CashBankTransferModal({
  open,
  accounts,
  submitting,
  errorMessage,
  onClose,
  onTransfer,
}: CashBankTransferModalProps) {
  const activeAccounts = accounts.filter((a) => a.is_active !== false);

  const [sourceId, setSourceId] = useState("");
  const [destId, setDestId] = useState("");
  const [amount, setAmount] = useState("");
  const [transferDate, setTransferDate] = useState(getTodayIso);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [dimensions, setDimensions] = useState({
    costCenterId: "",
    departmentId: "",
    projectId: "",
  });
  const [wasOpen, setWasOpen] = useState(false);

  if (open && !wasOpen) {
    setWasOpen(true);
    const first = activeAccounts[0];
    const sameBranchAlt = activeAccounts.find(
      (a) => a.id !== first?.id && a.branch_id === first?.branch_id,
    );
    setSourceId(first?.id ?? "");
    setDestId(sameBranchAlt?.id ?? "");
    setAmount("");
    setTransferDate(getTodayIso());
    setReference("");
    setNotes("");
  } else if (!open && wasOpen) {
    setWasOpen(false);
  }

  const sourceAccount = activeAccounts.find((a) => a.id === sourceId) ?? null;
  const destinationOptions = activeAccounts.filter(
    (a) =>
      a.id !== sourceId &&
      (!sourceAccount || a.branch_id === sourceAccount.branch_id),
  );
  const resolvedDestId = destinationOptions.some((a) => a.id === destId)
    ? destId
    : (destinationOptions[0]?.id ?? "");

  const parsedAmount = Number(amount);
  const hasSufficientBalance = Boolean(
    sourceAccount &&
      Number.isFinite(parsedAmount) &&
      parsedAmount > 0 &&
      sourceAccount.balance + 0.0001 >= parsedAmount,
  );
  const canSubmit = Boolean(
    sourceId &&
      resolvedDestId &&
      sourceId !== resolvedDestId &&
      Number.isFinite(parsedAmount) &&
      parsedAmount > 0 &&
      hasSufficientBalance &&
      transferDate.length > 0,
  );

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canSubmit || submitting || !sourceAccount) return;
    const ok = await onTransfer({
      branch_id: sourceAccount.branch_id,
      source_account_id: sourceId,
      destination_account_id: resolvedDestId,
      amount: parsedAmount,
      transfer_date: transferDate,
      reference: reference.trim() || undefined,
      notes: notes.trim() || undefined,
      cost_center_id: dimensions.costCenterId || undefined,
      department_id: dimensions.departmentId || undefined,
      project_id: dimensions.projectId || undefined,
    });
    if (ok) {
      onClose();
    }
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      title="Internal Fund Transfer"
      titleId="cb-transfer-modal-title"
      subtitle="Move liquidity between active Cash & Bank accounts in the same branch."
      panelClassName="w-full max-w-lg"
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!canSubmit}
      submitVariant="cta"
      submitIcon={<ArrowLeftRight className="size-3.5" aria-hidden />}
      submitLabel={submitting ? "Posting Transfer..." : "Post Internal Transfer"}
      footerLeading={
        sourceAccount
          ? `Available: ${formatIdr(sourceAccount.balance)}`
          : "Select source account"
      }
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <div className="space-y-4">
          <ErpFormField htmlFor="cb-transfer-source" label="From Account" required>
            <ErpSelect
              id="cb-transfer-source"
              name="source_account_id"
              required
              noMargin
              disabled={submitting}
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            >
              <option value="">Select source account...</option>
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatIdr(a.balance)})
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField htmlFor="cb-transfer-dest" label="To Account" required>
            <ErpSelect
              id="cb-transfer-dest"
              name="destination_account_id"
              required
              noMargin
              disabled={submitting || destinationOptions.length === 0}
              value={resolvedDestId}
              onChange={(e) => setDestId(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            >
              {destinationOptions.length === 0 ? (
                <option value="">No other active account in this branch</option>
              ) : (
                destinationOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatIdr(a.balance)})
                  </option>
                ))
              )}
            </ErpSelect>
          </ErpFormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField htmlFor="cb-transfer-amount" label="Transfer Amount (IDR)" required>
              <ErpInput
                id="cb-transfer-amount"
                name="amount"
                type="number"
                min="1"
                step="0.01"
                required
                noMargin
                mono
                disabled={submitting}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>

            <ErpFormField htmlFor="cb-transfer-date" label="Transfer Date" required>
              <ErpInput
                id="cb-transfer-date"
                name="transfer_date"
                type="date"
                required
                noMargin
                disabled={submitting}
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </div>

          {sourceAccount && parsedAmount > sourceAccount.balance + 0.0001 ? (
            <p className="text-xs font-medium text-danger-ink">
              Amount exceeds available balance ({formatIdr(sourceAccount.balance)}).
            </p>
          ) : null}

          <ErpFormField htmlFor="cb-transfer-ref" label="Reference / Slip No.">
            <ErpInput
              id="cb-transfer-ref"
              name="reference"
              noMargin
              mono
              maxLength={120}
              disabled={submitting}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. TRF-INTERNAL-001"
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <ErpFormField htmlFor="cb-transfer-notes" label="Notes">
            <ErpTextarea
              id="cb-transfer-notes"
              name="notes"
              rows={2}
              noMargin
              maxLength={500}
              disabled={submitting}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional treasury memo..."
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <AnalyticDimensionSelectors
            branchId={sourceAccount?.branch_id}
            value={dimensions}
            onChange={setDimensions}
            idPrefix="cb-trf-dim"
          />

          <ErpGovernanceNote icon={ArrowLeftRight} tone="muted" title="Auto-Posted GL Journal">
            Automatically debits the destination COA and credits the source COA under the
            current open accounting period.
          </ErpGovernanceNote>
        </div>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
