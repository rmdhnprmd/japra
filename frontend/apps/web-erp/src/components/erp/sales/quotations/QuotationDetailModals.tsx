"use client";

import type { RefObject } from "react";
import { formatIdr } from "@japra/shared";
import { ArrowRightLeft, FileCheck2 } from "lucide-react";
import {
  ErpSheetConfirmModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import {
  buildQuotationCancelSummary,
  SalesDraftCancelModal,
} from "@/components/erp/sales/shared/SalesDraftCancelModal";
import { QuotationEditModal } from "./QuotationEditModal";
import { QuotationEmailModal } from "./QuotationEmailModal";
import { QuotationPrintModal } from "./QuotationPrintModal";
import { QuotationRejectModal } from "./QuotationRejectModal";
import { QuotationWhatsappModal } from "./QuotationWhatsappModal";
import type { useQuotationDetail } from "./useQuotationDetail";

type QuotationDetailState = ReturnType<typeof useQuotationDetail>;

export function QuotationDetailModals({
  vm,
  actionsTriggerRef,
}: {
  vm: QuotationDetailState;
  actionsTriggerRef?: RefObject<HTMLElement | null>;
}) {
  const convertDoc = vm.convertTarget.target;

  return (
    <>
      <QuotationEditModal
        open={vm.editTarget.open}
        quotation={vm.editTarget.target}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={vm.editTarget.close}
        onExited={vm.editTarget.clear}
        returnFocusRef={actionsTriggerRef}
        onSave={vm.handleUpdateDraft}
      />

      <SalesDraftCancelModal
        open={vm.cancelTarget.open}
        summary={buildQuotationCancelSummary(vm.cancelTarget.target)}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={() => {
          vm.setModalError(null);
          vm.cancelTarget.close();
        }}
        onExited={vm.cancelTarget.clear}
        returnFocusRef={actionsTriggerRef}
        onConfirm={vm.handleCancelDraft}
      />

      <QuotationRejectModal
        open={vm.rejectTarget.open}
        quotation={vm.rejectTarget.target}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={() => {
          vm.setModalError(null);
          vm.rejectTarget.close();
        }}
        onExited={vm.rejectTarget.clear}
        returnFocusRef={actionsTriggerRef}
        onConfirm={vm.handleRejectQuotation}
      />

      <ErpSheetConfirmModal
        open={vm.convertTarget.open}
        title="Convert to Sales Order"
        titleId="convert-quotation-so-title"
        code={convertDoc?.quotation_number}
        codeTitle="Quotation number"
        subtitle="Create a draft Sales Order carrying over all quoted products and pricing."
        panelClassName="w-full max-w-lg"
        confirmLabel={vm.submitting ? "Converting..." : "Convert to SO"}
        confirmIcon={<ArrowRightLeft className="size-3.5" aria-hidden />}
        confirmVariant="primary"
        errorTitle="Conversion Blocked"
        errorMessage={vm.modalError}
        submitting={vm.submitting}
        onConfirm={() => void vm.handleConvertToSo()}
        onClose={vm.convertTarget.close}
        onExited={vm.convertTarget.clear}
      >
        {convertDoc ? (
          <>
            <section className="pb-5">
              <ErpSheetSummaryStrip
                items={[
                  {
                    label: "Customer",
                    value: convertDoc.customer_name?.trim() || "Customer",
                  },
                  {
                    label: "Quoted Total",
                    value: formatIdr(convertDoc.total_amount),
                    mono: true,
                  },
                ]}
              />
            </section>

            <section className="pt-5">
              <ErpGovernanceNote
                icon={FileCheck2}
                tone="accent"
                title="Sales Order Draft"
              >
                The new Sales Order will be created in Draft status with default
                credit terms so you can review delivery details before confirming.
              </ErpGovernanceNote>
            </section>
          </>
        ) : null}
      </ErpSheetConfirmModal>

      <QuotationPrintModal
        open={vm.printTarget.open}
        quotation={vm.printTarget.target}
        tenantName={vm.tenantName}
        onClose={vm.printTarget.close}
        onExited={vm.printTarget.clear}
        returnFocusRef={actionsTriggerRef}
      />

      <QuotationEmailModal
        open={vm.emailTarget.open}
        quotation={vm.emailTarget.target}
        tenantName={vm.tenantName}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={vm.emailTarget.close}
        onExited={vm.emailTarget.clear}
        returnFocusRef={actionsTriggerRef}
        onSend={vm.handleSendEmail}
      />

      <QuotationWhatsappModal
        open={vm.whatsappTarget.open}
        quotation={vm.whatsappTarget.target}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={vm.whatsappTarget.close}
        onExited={vm.whatsappTarget.clear}
        returnFocusRef={actionsTriggerRef}
        onGenerateLink={vm.handleCreateWhatsappLink}
      />
    </>
  );
}
