"use client";

import { Download, FileCheck, Printer } from "lucide-react";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatDateId, formatEnumLabel } from "@/lib/workspace/formatters";
import { ApPaymentDetailSections } from "./ApPaymentDetailSections";
import { ApPaymentDetailSidebar } from "./ApPaymentDetailSidebar";
import { ApPaymentPrintModal } from "./ApPaymentPrintModal";
import { resolveApPaymentTypeBadge } from "./apPaymentUtils";
import { useApPaymentDetail } from "./useApPaymentDetail";

export function ApPaymentDetailWorkspace({
  paymentId,
}: {
  paymentId: string;
}) {
  const vm = useApPaymentDetail(paymentId);
  const {
    payment,
    feedback,
    loading,
    notFound,
    reload,
    printTarget,
    downloadingPdf,
    handleDownloadPdf,
    downloadingProof,
    handleDownloadProof,
  } = vm;

  const typeBadge = payment ? resolveApPaymentTypeBadge(payment.payment_type) : null;

  const overflowActions: ErpRowActionItem[] = payment
    ? [
        {
          id: "download-pdf",
          label: downloadingPdf ? "Downloading PDF..." : "Download PDF",
          icon: Download,
          disabled: downloadingPdf,
          onSelect: () => void handleDownloadPdf(payment),
        },
        ...(payment.has_payment_proof
          ? [
              {
                id: "download-proof",
                label: downloadingProof
                  ? "Downloading Proof..."
                  : "Download Transfer Proof",
                icon: FileCheck,
                disabled: downloadingProof,
                onSelect: () => void handleDownloadProof(),
              } satisfies ErpRowActionItem,
            ]
          : []),
      ]
    : [];

  return (
    <>
      <ErpSplitDetailShell
        backHref="/purchasing/payments"
        backLabel="Back to AP Payments"
        icon="purchasing"
        title={payment ? payment.payment_number : "AP Payment Details"}
        statusBadge={
          payment && typeBadge ? (
            <>
              <ErpStatusBadge tone={resolveErpStatusTone(payment.status)}>
                {formatEnumLabel(payment.status)}
              </ErpStatusBadge>
              <ErpStatusBadge tone={typeBadge.tone}>{typeBadge.label}</ErpStatusBadge>
            </>
          ) : undefined
        }
        subtitle={
          payment
            ? [
                payment.supplier_name,
                payment.branch_name,
                payment.payment_date ? formatDateId(payment.payment_date) : null,
              ]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
        headerActions={
          payment ? (
            <>
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                rounded="lg"
                onClick={() => printTarget.openWith(payment)}
                className="gap-1.5"
              >
                <Printer className="size-3.5" aria-hidden />
                <span>Print / PDF</span>
              </ErpButton>
              <ErpRowActionMenu
                ariaLabel={`Actions for AP Payment ${payment.payment_number}`}
                items={overflowActions}
              />
            </>
          ) : null
        }
        loading={loading}
        notFound={notFound}
        notFoundMessage="The requested AP Payment voucher could not be found or is outside your current branch scope."
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void reload()}
        mainCanvas={
          payment ? (
            <ErpSplitFormCanvas>
              <ApPaymentDetailSections payment={payment} />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          payment ? (
            <ApPaymentDetailSidebar
              payment={payment}
              downloadingProof={downloadingProof}
              onDownloadProof={() => void handleDownloadProof()}
            />
          ) : null
        }
      />

      <ApPaymentPrintModal
        open={printTarget.open}
        payment={printTarget.target}
        onClose={printTarget.close}
        onExited={printTarget.clear}
      />
    </>
  );
}
