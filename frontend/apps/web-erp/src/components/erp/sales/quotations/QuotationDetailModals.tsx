"use client";

import { ErpConfirmModal } from "@/components/erp/shared/overlays/ErpConfirmModal";
import { formatIdr } from "@/lib/workspace/formatters";
import { QuotationEditModal } from "./QuotationEditModal";
import { QuotationEmailModal } from "./QuotationEmailModal";
import { QuotationPrintModal } from "./QuotationPrintModal";
import { QuotationWhatsappModal } from "./QuotationWhatsappModal";
import type { useQuotationDetail } from "./useQuotationDetail";

type QuotationDetailState = ReturnType<typeof useQuotationDetail>;

export function QuotationDetailModals({ vm }: { vm: QuotationDetailState }) {
  return (
    <>
      <QuotationEditModal
        open={vm.editTarget.open}
        quotation={vm.editTarget.target}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={vm.editTarget.close}
        onExited={vm.editTarget.clear}
        onSave={vm.handleUpdateDraft}
      />

      <ErpConfirmModal
        open={vm.convertTarget.open}
        ariaLabel="Convert Quotation to Sales Order"
        eyebrow="Sales Conversion"
        eyebrowTone="accent"
        title="Convert Quotation to Sales Order"
        confirmLabel="Convert to SO"
        confirmTone="accent"
        errorMessage={vm.modalError}
        submitting={vm.submitting}
        onConfirm={() => void vm.handleConvertToSo()}
        onClose={vm.convertTarget.close}
        onExited={vm.convertTarget.clear}
      >
        <p className="text-xs text-muted">
          {vm.convertTarget.target
            ? `Convert ${vm.convertTarget.target.quotation_number} (${formatIdr(vm.convertTarget.target.total_amount)}) into a draft Sales Order?`
            : ""}
        </p>
      </ErpConfirmModal>

      <QuotationPrintModal
        open={vm.printTarget.open}
        quotation={vm.printTarget.target}
        tenantName={vm.tenantName}
        onClose={vm.printTarget.close}
        onExited={vm.printTarget.clear}
      />

      <QuotationEmailModal
        open={vm.emailTarget.open}
        quotation={vm.emailTarget.target}
        tenantName={vm.tenantName}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={vm.emailTarget.close}
        onExited={vm.emailTarget.clear}
        onSend={vm.handleSendEmail}
      />

      <QuotationWhatsappModal
        open={vm.whatsappTarget.open}
        quotation={vm.whatsappTarget.target}
        submitting={vm.submitting}
        errorMessage={vm.modalError}
        onClose={vm.whatsappTarget.close}
        onExited={vm.whatsappTarget.clear}
        onGenerateLink={vm.handleCreateWhatsappLink}
      />
    </>
  );
}
