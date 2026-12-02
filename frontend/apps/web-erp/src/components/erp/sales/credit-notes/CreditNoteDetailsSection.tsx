"use client";

import type { SalesInvoiceDto } from "@japra/api-contract";
import { Building2 } from "lucide-react";
import Link from "next/link";
import { CreditNoteSelectedInvoiceSummary } from "@/components/erp/sales/credit-notes/CreditNoteSelectedInvoiceSummary";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";
import { formatIdr } from "@/lib/workspace/formatters";

interface CreditNoteDetailsSectionProps {
  isAllBranchesScope: boolean;
  branches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  invoices: SalesInvoiceDto[];
  salesInvoiceId: string;
  selectedInvoice: SalesInvoiceDto | null;
  onInvoiceChange: (invoiceId: string) => void;
  draftTotal: number;
  reason: string;
  onReasonChange: (value: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
}

export function CreditNoteDetailsSection({
  isAllBranchesScope,
  branches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  invoices,
  salesInvoiceId,
  selectedInvoice,
  onInvoiceChange,
  draftTotal,
  reason,
  onReasonChange,
  notes,
  onNotesChange,
}: CreditNoteDetailsSectionProps) {
  return (
    <ErpFormSectionCard
      icon={Building2}
      title="Credit Note Details"
      description="Select target branch, creditable Sales Invoice, and return or adjustment reason."
    >
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <ErpBranchScopeField
          id="create-credit-note-branch"
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveBranchId}
          effectiveBranch={effectiveBranch}
          activeBranches={branches}
          onChange={onBranchChange}
        />

        <ErpFormField
          htmlFor="create-credit-note-invoice"
          label="Sales Invoice"
          required
          hint={
            invoices.length === 0 ? (
              <>
                No issued invoices found in this branch.{" "}
                <Link
                  href="/sales/invoices"
                  className="font-medium text-accent hover:underline"
                >
                  Open Sales Invoices →
                </Link>
              </>
            ) : undefined
          }
        >
          <ErpSelect
            id="create-credit-note-invoice"
            name="sales_invoice_id"
            required
            value={salesInvoiceId}
            onChange={(e) => onInvoiceChange(e.target.value)}
          >
            <option value="">Select Sales Invoice...</option>
            {invoices.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.invoice_number} — {inv.customer_name ?? "Customer"} (
                {formatIdr(inv.remaining_balance)} rem.)
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        {selectedInvoice ? (
          <CreditNoteSelectedInvoiceSummary
            invoice={selectedInvoice}
            draftTotal={draftTotal}
          />
        ) : null}

        <ErpFormField
          htmlFor="create-credit-note-reason"
          label="Return / Adjustment Reason"
          required
          className="sm:col-span-2"
        >
          <ErpInput
            id="create-credit-note-reason"
            name="reason"
            required
            maxLength={500}
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder="e.g. Damaged packaging on delivery, agreed post-invoice rebate..."
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="create-credit-note-notes"
          label="Internal Notes (optional)"
          className="sm:col-span-2"
        >
          <ErpTextarea
            id="create-credit-note-notes"
            name="notes"
            rows={2}
            maxLength={1000}
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            placeholder="Warehouse inspection notes, RMA reference, or AR reconciliation remark..."
          />
        </ErpFormField>
      </div>
    </ErpFormSectionCard>
  );
}
