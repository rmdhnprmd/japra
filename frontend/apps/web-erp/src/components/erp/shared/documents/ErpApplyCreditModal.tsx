"use client";

import { formatIdr } from "@japra/shared";
import { Check, Info } from "lucide-react";
import { type FormEvent, type ReactNode, useMemo, useState } from "react";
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

export interface ErpCreditSource {
  branch_id: string;
  remaining_amount: number;
}

export interface ErpApplyCreditDocument {
  id: string;
  branch_id: string;
  branch_name?: string | null;
  remaining_balance: number;
  documentNumber: string;
}

interface ErpApplyCreditModalProps {
  open: boolean;
  title: string;
  titleId: string;
  subtitle: string;
  availableCredit: number;
  sources?: ReadonlyArray<ErpCreditSource>;
  documents: ReadonlyArray<ErpApplyCreditDocument>;
  fixedDocument?: ErpApplyCreditDocument | null;
  availableCreditLabel: string;
  openBalanceLabel: string;
  selectId: string;
  selectLabel: string;
  emptyDocumentsLabel: string;
  fixedDocumentLabel: string;
  amountInputId: string;
  amountStep?: string;
  dateInputId: string;
  notesInputId: string;
  notesPlaceholder: string;
  dirtyCleanLabel: string;
  dirtyIncompleteLabel: string;
  glPostingNotice: ReactNode;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onApply: (payload: {
    documentId: string;
    branchId?: string;
    amount: number;
    applicationDate?: string;
    notes?: string;
  }) => Promise<boolean>;
}

function resolveBranchCredit(
  availableCredit: number,
  sources: ReadonlyArray<ErpCreditSource> | undefined,
  doc: ErpApplyCreditDocument | null,
): number {
  if (!sources || !doc) return availableCredit;
  const branchSum = sources
    .filter((s) => s.branch_id === doc.branch_id)
    .reduce((acc, s) => acc + s.remaining_amount, 0);
  return Math.min(availableCredit, Math.round(branchSum * 10000) / 10000);
}

/**
 * Shared FIFO credit application sheet modal used for both Supplier Credit (1125)
 * and Customer Credit (2115) balance offsets.
 */
export function ErpApplyCreditModal({
  open,
  title,
  titleId,
  subtitle,
  availableCredit,
  sources,
  documents,
  fixedDocument = null,
  availableCreditLabel,
  openBalanceLabel,
  selectId,
  selectLabel,
  emptyDocumentsLabel,
  fixedDocumentLabel,
  amountInputId,
  amountStep = "any",
  dateInputId,
  notesInputId,
  notesPlaceholder,
  dirtyCleanLabel,
  dirtyIncompleteLabel,
  glPostingNotice,
  submitting,
  errorMessage,
  onClose,
  onApply,
}: ErpApplyCreditModalProps) {
  const docsList = useMemo(
    () => (fixedDocument ? [fixedDocument] : documents),
    [fixedDocument, documents],
  );
  const [selectedDocId, setSelectedDocId] = useState("");
  const [amount, setAmount] = useState("");
  const [applicationDate, setApplicationDate] = useState("");
  const [notes, setNotes] = useState("");
  const [prevOpen, setPrevOpen] = useState(false);

  const activeDoc = useMemo(
    () =>
      fixedDocument ??
      docsList.find((doc) => doc.id === selectedDocId) ??
      docsList[0] ??
      null,
    [fixedDocument, docsList, selectedDocId],
  );

  const branchAvailableCredit = useMemo(
    () => resolveBranchCredit(availableCredit, sources, activeDoc),
    [availableCredit, sources, activeDoc],
  );

  const maxApplicable = activeDoc
    ? Math.max(0, Math.min(activeDoc.remaining_balance, branchAvailableCredit))
    : 0;

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      const initial = fixedDocument ?? docsList[0] ?? null;
      const cap = initial
        ? Math.max(
            0,
            Math.min(
              initial.remaining_balance,
              resolveBranchCredit(availableCredit, sources, initial),
            ),
          )
        : 0;
      setSelectedDocId(initial?.id ?? "");
      setAmount(cap > 0 ? String(cap) : "");
      setApplicationDate(new Date().toISOString().slice(0, 10));
      setNotes("");
    }
  }

  function handleDocSelect(nextId: string) {
    setSelectedDocId(nextId);
    const next = docsList.find((doc) => doc.id === nextId) ?? null;
    if (!next) return;
    const cap = Math.max(
      0,
      Math.min(
        next.remaining_balance,
        resolveBranchCredit(availableCredit, sources, next),
      ),
    );
    setAmount(cap > 0 ? String(cap) : "");
  }

  const parsedAmount = Number(amount);
  const isValidAmount =
    amount.trim() !== "" &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    parsedAmount <= maxApplicable + 0.0001;
  const canSubmit = Boolean(activeDoc) && isValidAmount && !submitting;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeDoc || !isValidAmount) return;
    const ok = await onApply({
      documentId: activeDoc.id,
      branchId: activeDoc.branch_id,
      amount: parsedAmount,
      applicationDate: applicationDate || undefined,
      notes: notes.trim() || undefined,
    });
    if (ok) onClose();
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      title={title}
      titleId={titleId}
      subtitle={subtitle}
      panelClassName="w-full max-w-lg"
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!canSubmit}
      submitLabel={submitting ? "Applying..." : "Apply Credit"}
      submitIcon={<Check className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={canSubmit}
          isDirty={isValidAmount}
          cleanLabel={dirtyCleanLabel}
          incompleteLabel={
            maxApplicable <= 0 ? dirtyIncompleteLabel : "Enter valid amount within cap"
          }
          dirtyLabel={`Will apply ${formatIdr(parsedAmount)} (FIFO)`}
        />
      }
    >
      <ErpSplitFormCanvas className="space-y-4 px-5 py-5 sm:px-7 sm:py-6">
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface-2/40 p-3 text-xs">
          <div>
            <p className="text-[11px] text-muted">{availableCreditLabel}</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--tint-ink-mint)]">
              {formatIdr(branchAvailableCredit)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-muted">{openBalanceLabel}</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
              {formatIdr(activeDoc?.remaining_balance ?? 0)}
            </p>
          </div>
        </div>

        {!fixedDocument ? (
          <ErpFormField htmlFor={selectId} label={selectLabel} required>
            <ErpSelect
              id={selectId}
              value={activeDoc?.id ?? ""}
              onChange={(e) => handleDocSelect(e.target.value)}
              disabled={submitting || docsList.length === 0}
            >
              {docsList.length === 0 ? (
                <option value="">{emptyDocumentsLabel}</option>
              ) : (
                docsList.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.documentNumber} — Open {formatIdr(doc.remaining_balance)}
                    {doc.branch_name ? ` (${doc.branch_name})` : ""}
                  </option>
                ))
              )}
            </ErpSelect>
          </ErpFormField>
        ) : (
          <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs">
            <span className="text-muted">{fixedDocumentLabel}</span>
            <span className="font-mono font-semibold text-ink">
              {fixedDocument.documentNumber}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ErpFormField
            htmlFor={amountInputId}
            label="Amount to Apply"
            required
            hint={`Max ${formatIdr(maxApplicable)}`}
            labelAction={
              maxApplicable > 0 ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setAmount(String(maxApplicable))}
                  className="cursor-pointer text-[11px] font-medium text-accent hover:underline"
                >
                  Use Max
                </button>
              ) : undefined
            }
          >
            <ErpAffixedInput
              id={amountInputId}
              type="number"
              min="0.01"
              max={maxApplicable > 0 ? String(maxApplicable) : undefined}
              step={amountStep}
              required
              disabled={submitting || maxApplicable <= 0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              prefix="Rp"
            />
          </ErpFormField>

          <ErpFormField htmlFor={dateInputId} label="Application Date">
            <ErpInput
              id={dateInputId}
              type="date"
              disabled={submitting}
              value={applicationDate}
              onChange={(e) => setApplicationDate(e.target.value)}
            />
          </ErpFormField>
        </div>

        <ErpFormField htmlFor={notesInputId} label="Notes">
          <ErpTextarea
            id={notesInputId}
            rows={2}
            disabled={submitting}
            placeholder={notesPlaceholder}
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
          <p className="mt-0.5 text-muted">{glPostingNotice}</p>
        </ErpCallout>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
