"use client";

import type { SalesInvoiceDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import Link from "next/link";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { CreditNoteSelectedInvoiceSummary } from "@/components/erp/sales/credit-notes/CreditNoteSelectedInvoiceSummary";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";
import { resolveOperationChildren } from "@/lib/workspace/ddnsNav";

interface CreditNoteDetailsSectionProps {
  idPrefix: string;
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
  disabled?: boolean;
}

const REASON_MAX_LENGTH = 500;

export function CreditNoteDetailsSection({
  idPrefix,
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
  disabled = false,
}: CreditNoteDetailsSectionProps) {
  const { context, selectedScope } = useWorkspaceContext();
  const canViewInvoices = resolveOperationChildren(
    context,
    selectedScope,
    "sales",
  ).some((sub) => sub.key === "sales-invoices");

  return (
    <ErpSplitFormSection
      title="Invoice Reference & Reason"
      description="Select the issuing branch, creditable Sales Invoice, and return or adjustment reason."
    >
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <ErpBranchScopeField
          id={`${idPrefix}-branch`}
          variant="sheet"
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveBranchId}
          effectiveBranch={effectiveBranch}
          activeBranches={branches}
          onChange={onBranchChange}
        />

        <ErpFormField
          htmlFor={`${idPrefix}-invoice`}
          label="Sales Invoice"
          required
          hint={
            invoices.length === 0 ? (
              canViewInvoices ? (
                <>
                  No issued invoices found in this branch.{" "}
                  <Link
                    href="/sales/invoices"
                    className="font-medium text-accent hover:underline"
                  >
                    Open Sales Invoices →
                  </Link>
                </>
              ) : (
                "No issued invoices found in this branch. Contact Billing or Branch Manager to issue an invoice."
              )
            ) : undefined
          }
        >
          <ErpSelect
            id={`${idPrefix}-invoice`}
            name="sales_invoice_id"
            required
            disabled={disabled}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
            value={salesInvoiceId}
            onChange={(e) => onInvoiceChange(e.target.value)}
          >
            <option value="">Select Sales Invoice...</option>
            {invoices.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.invoice_number} — {inv.customer_name ?? "Customer"} (
                {formatIdr(inv.creditable_balance ?? inv.remaining_balance)} creditable)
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
          htmlFor={`${idPrefix}-reason`}
          label="Return / Adjustment Reason"
          required
          className="sm:col-span-2"
          labelAction={
            <span
              className="font-mono text-[11px] text-muted tabular-nums"
              aria-live="polite"
            >
              {reason.length.toLocaleString("id-ID")} / {REASON_MAX_LENGTH}
            </span>
          }
        >
          <ErpInput
            id={`${idPrefix}-reason`}
            name="reason"
            required
            maxLength={REASON_MAX_LENGTH}
            disabled={disabled}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder="e.g. Damaged packaging on delivery, agreed post-invoice rebate..."
          />
        </ErpFormField>
      </div>
    </ErpSplitFormSection>
  );
}
