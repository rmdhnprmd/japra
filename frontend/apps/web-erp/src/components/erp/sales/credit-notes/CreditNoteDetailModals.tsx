"use client";

import type { CreditNoteDetailDto } from "@japra/api-contract";
import { CheckCircle2, Landmark, Send, ShieldCheck } from "lucide-react";
import {
  buildCreditNoteCancelSummary,
  SalesDraftCancelModal,
} from "@/components/erp/sales/shared/SalesDraftCancelModal";
import {
  ErpSheetConfirmModal,
  ErpSheetSummaryStrip,
  type ErpSheetSummaryItem,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { formatIdr } from "@/lib/workspace/formatters";
import { CreditNoteEditModal } from "./CreditNoteEditModal";
import { CreditNotePrintModal } from "./CreditNotePrintModal";
import type { useCreditNoteDetail } from "./useCreditNoteDetail";

type CreditNoteDetailState = ReturnType<typeof useCreditNoteDetail>;

function buildCreditNoteModalSubtitle(
  creditNote: CreditNoteDetailDto | null,
): string | undefined {
  if (!creditNote) return undefined;
  return `${creditNote.customer_name?.trim() || "Customer"} · ${creditNote.branch_name?.trim() || "Branch"}`;
}

function buildCreditNoteModalSummaryItems(
  creditNote: CreditNoteDetailDto,
): ErpSheetSummaryItem[] {
  const lineCount = creditNote.lines.length;
  return [
    {
      label: "Credit Total",
      value: formatIdr(creditNote.total_amount),
      mono: true,
    },
    {
      label: "Source Invoice",
      value: creditNote.invoice_number ?? "—",
      mono: true,
      tone: "muted",
    },
    {
      label: "Line Items",
      value: `${lineCount} ${lineCount === 1 ? "item" : "items"}`,
      mono: true,
      tone: "muted",
    },
  ];
}

export function CreditNoteDetailModals({ vm }: { vm: CreditNoteDetailState }) {
  const submitTarget = vm.submitTarget.target;
  const postTarget = vm.postTarget.target;

  return (
    <>
      <ErpSheetConfirmModal
        open={vm.submitTarget.open && Boolean(submitTarget)}
        onClose={() => {
          vm.setModalError(null);
          vm.submitTarget.close();
        }}
        onExited={vm.submitTarget.clear}
        title="Submit Credit Note for Approval"
        titleId="cn-submit-approval-title"
        code={submitTarget?.cn_number}
        codeTitle="Credit Note number"
        subtitle={buildCreditNoteModalSubtitle(submitTarget)}
        panelClassName="w-full max-w-lg"
        submitting={vm.submitting}
        cancelLabel="Keep Draft"
        confirmLabel={vm.submitting ? "Submitting..." : "Submit Credit Note"}
        confirmIcon={<Send className="size-3.5" aria-hidden />}
        confirmVariant="primary"
        footerNote="Status → PENDING APPROVAL"
        errorTitle="Unable to Submit Credit Note"
        errorMessage={vm.modalError}
        onConfirm={() => void vm.handleConfirmSubmit()}
      >
        {submitTarget ? (
          <>
            <section className="pb-5">
              <ErpSheetSummaryStrip
                items={buildCreditNoteModalSummaryItems(submitTarget)}
              />
            </section>

            <section className="py-5">
              <p className="text-[13px] leading-relaxed text-muted">
                This draft will be locked from editing and routed for management
                approval.
              </p>
            </section>

            <section className="pt-5">
              <ErpGovernanceNote
                icon={ShieldCheck}
                tone="accent"
                title="Approval Workflow"
              >
                {vm.needsPhysicalReceipt
                  ? "Once approved, warehouse staff must confirm physical goods receipt before Finance can post the AR reversal."
                  : "Once approved, Finance can immediately post the Accounts Receivable credit reversal."}
              </ErpGovernanceNote>
            </section>
          </>
        ) : null}
      </ErpSheetConfirmModal>

      <ErpSheetConfirmModal
        open={vm.postTarget.open && Boolean(postTarget)}
        onClose={() => {
          vm.setModalError(null);
          vm.postTarget.close();
        }}
        onExited={vm.postTarget.clear}
        title="Post Credit Note Reversal"
        titleId="cn-post-reversal-title"
        code={postTarget?.cn_number}
        codeTitle="Credit Note number"
        subtitle={buildCreditNoteModalSubtitle(postTarget)}
        panelClassName="w-full max-w-lg"
        submitting={vm.submitting}
        cancelLabel="Cancel"
        confirmLabel={vm.submitting ? "Posting..." : "Post Reversal"}
        confirmIcon={<CheckCircle2 className="size-3.5" aria-hidden />}
        confirmVariant="primary"
        footerNote="Irreversible · Status POSTED"
        errorTitle="Unable to Post Reversal"
        errorMessage={vm.modalError}
        onConfirm={() => void vm.handleConfirmPost()}
      >
        {postTarget ? (
          <>
            <section className="pb-5">
              <ErpSheetSummaryStrip
                items={buildCreditNoteModalSummaryItems(postTarget)}
              />
            </section>

            <section className="py-5">
              <p className="text-[13px] leading-relaxed text-muted">
                Posting records the Finance reversal journal and reduces the
                customer&apos;s Accounts Receivable balance against{" "}
                <span className="font-mono text-[12px] font-medium text-ink">
                  {postTarget.invoice_number ?? "the source invoice"}
                </span>
                .
              </p>
            </section>

            <section className="pt-5">
              <ErpGovernanceNote
                icon={Landmark}
                tone="warning"
                title="Permanent Ledger Entry"
              >
                Finance journal posting cannot be undone. Verify all line
                amounts and return dispositions before continuing.
              </ErpGovernanceNote>
            </section>
          </>
        ) : null}
      </ErpSheetConfirmModal>

      <CreditNoteEditModal
        open={vm.editTarget.open}
        creditNote={vm.editTarget.target}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={() => {
          vm.setModalError(null);
          vm.editTarget.close();
        }}
        onExited={vm.editTarget.clear}
        onSave={vm.handleUpdateDraft}
      />

      <CreditNotePrintModal
        open={vm.printTarget.open}
        creditNote={vm.printTarget.target}
        onClose={vm.printTarget.close}
        onExited={vm.printTarget.clear}
      />

      <SalesDraftCancelModal
        open={vm.cancelTarget.open}
        summary={buildCreditNoteCancelSummary(vm.cancelTarget.target)}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={() => {
          vm.setModalError(null);
          vm.cancelTarget.close();
        }}
        onExited={vm.cancelTarget.clear}
        onConfirm={vm.handleCancelDraft}
      />
    </>
  );
}
