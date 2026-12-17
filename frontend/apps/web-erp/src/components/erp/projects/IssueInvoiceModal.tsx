"use client";

import type { ProjectMilestoneDto, ProjectsOverviewResponse } from "@japra/api-contract";
import { useState } from "react";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpCodeBadge, ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { issueMilestoneInvoice } from "@/lib/workspace/client/projectsClient";
import { formatIdr } from "@/lib/workspace/formatters";
import { addDaysIso } from "./projectStatusMeta";

interface IssueInvoiceModalProps {
  open: boolean;
  projectId: string;
  milestone: ProjectMilestoneDto | null;
  defaultCustomerId: string | null;
  customers: ProjectsOverviewResponse["lookups"]["customers"];
  onClose: () => void;
  onIssued: (msg: string) => Promise<void>;
}

export function IssueInvoiceModal({
  open,
  projectId,
  milestone,
  defaultCustomerId,
  customers,
  onClose,
  onIssued,
}: IssueInvoiceModalProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [customerId, setCustomerId] = useState(defaultCustomerId ?? "");
  const [invoiceDate, setInvoiceDate] = useState(todayIso);
  const [dueDate, setDueDate] = useState(() => addDaysIso(todayIso, 14));
  const [taxRate, setTaxRate] = useState("11");
  const [taxInvoiceNo, setTaxInvoiceNo] = useState("");
  const [notes, setNotes] = useState("");
  const { submitting, errorMessage, setErrorMessage, runMutation } = useErpMutation();

  if (!milestone) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!milestone) return;
    if (!customerId) {
      setErrorMessage("Select a billed customer before issuing the invoice.");
      return;
    }
    const parsedPct = taxRate === "" ? null : Number(taxRate);
    await runMutation(
      () =>
        issueMilestoneInvoice(projectId, milestone.id, {
          customer_id: customerId,
          invoice_date: invoiceDate || undefined,
          due_date: dueDate || undefined,
          tax_rate: parsedPct === null ? undefined : Number((parsedPct / 100).toFixed(4)),
          tax_invoice_no: taxInvoiceNo.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      {
        errorFallback: "Failed to issue milestone invoice.",
        onSuccess: async (res) => {
          await onIssued(
            `Invoice ${res.data.sales_invoice.invoice_number} issued & GL posted for ${milestone.milestone_code}.`,
          );
          onClose();
        },
      },
    );
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      titleId="issue-project-invoice-modal-title"
      title={`Issue Invoice (${formatIdr(milestone.billing_amount)})`}
      titleBadge={<ErpCodeBadge code={milestone.milestone_code} />}
      subtitle={`Create balanced Sales Invoice & AR journal entry for "${milestone.title}".`}
      closeDisabled={submitting}
      panelClassName="w-full max-w-xl"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel="Issue Sales Invoice & Post GL"
    >
      <div className="space-y-4">
        <ErpFormField label="Billed Customer" required>
          <ErpSelect value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
            <option value="">Select customer...</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>
        <div className="grid gap-3 sm:grid-cols-3">
          <ErpFormField label="Invoice Date" required>
            <ErpInput
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              required
            />
          </ErpFormField>
          <ErpFormField label="Due Date" required>
            <ErpInput
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
            />
          </ErpFormField>
          <ErpFormField label="Tax Rate (%)">
            <ErpInput
              mono
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
            />
          </ErpFormField>
        </div>
        <ErpFormField label="Tax Invoice / Faktur Pajak No (optional)">
          <ErpInput
            mono
            value={taxInvoiceNo}
            onChange={(e) => setTaxInvoiceNo(e.target.value)}
            placeholder="e.g. 010.000-26.00000123"
          />
        </ErpFormField>
        <ErpFormField label="Invoice Notes">
          <ErpTextarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Termin billing reference..."
          />
        </ErpFormField>
      </div>
    </ErpSheetModal>
  );
}
