"use client";

import {
  ArrowRightLeft,
  Ban,
  CheckCircle2,
  Download,
  FileText,
  Mail,
  MessageCircle,
  Pencil,
  Printer,
  Send,
  XCircle,
} from "lucide-react";
import type { RefObject } from "react";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpRowActionMenu, type ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { isQuotationShareable } from "./quotationShareUtils";
import type { useQuotationDetail } from "./useQuotationDetail";

type QuotationDetailVm = ReturnType<typeof useQuotationDetail>;

interface QuotationDetailHeaderActionsProps {
  vm: QuotationDetailVm;
  actionsTriggerRef: RefObject<HTMLButtonElement | null>;
}

function buildQuotationOverflowActions(vm: QuotationDetailVm): ErpRowActionItem[] {
  const { quotation } = vm;
  if (!quotation) return [];

  const items: ErpRowActionItem[] = [
    {
      id: "print",
      label: "Print / PDF",
      icon: Printer,
      disabled: vm.submitting,
      onSelect: () => vm.printTarget.openWith(quotation),
    },
    {
      id: "download",
      label: vm.downloadingPdf ? "Downloading PDF..." : "Download PDF",
      icon: Download,
      disabled: vm.submitting || vm.downloadingPdf,
      onSelect: () => void vm.handleDownloadPdf(),
    },
  ];

  if (!vm.canMutate) return items;

  if (isQuotationShareable(quotation.status)) {
    items.push(
      {
        id: "email",
        label: "Send Email",
        icon: Mail,
        disabled: vm.submitting,
        onSelect: () => {
          vm.setModalError(null);
          vm.emailTarget.openWith(quotation);
        },
      },
      {
        id: "whatsapp",
        label: "Send WhatsApp",
        icon: MessageCircle,
        disabled: vm.submitting,
        onSelect: () => {
          vm.setModalError(null);
          vm.whatsappTarget.openWith(quotation);
        },
      },
    );
  }

  if (quotation.status === "DRAFT") {
    items.push(
      {
        id: "edit",
        label: "Edit Draft",
        icon: Pencil,
        disabled: vm.submitting,
        onSelect: () => {
          vm.setModalError(null);
          vm.editTarget.openWith(quotation);
        },
      },
      {
        id: "mark-sent",
        label: "Mark Sent",
        icon: Send,
        disabled: vm.submitting,
        onSelect: () => void vm.handleUpdateStatus("SENT"),
      },
      {
        id: "cancel",
        label: "Cancel Draft",
        icon: Ban,
        tone: "danger",
        disabled: vm.submitting,
        onSelect: () => {
          vm.setModalError(null);
          vm.cancelTarget.openWith(quotation);
        },
      },
    );
  }

  if (quotation.status === "SENT") {
    items.push(
      {
        id: "mark-accepted",
        label: "Mark Accepted",
        icon: CheckCircle2,
        disabled: vm.submitting,
        onSelect: () => void vm.handleUpdateStatus("ACCEPTED"),
      },
      {
        id: "mark-rejected",
        label: "Mark Rejected",
        icon: XCircle,
        tone: "danger",
        disabled: vm.submitting,
        onSelect: () => {
          vm.setModalError(null);
          vm.rejectTarget.openWith(quotation);
        },
      },
    );
  }

  return items;
}

export function QuotationDetailHeaderActions({
  vm,
  actionsTriggerRef,
}: QuotationDetailHeaderActionsProps) {
  const { quotation } = vm;
  if (!quotation) return null;

  const canConvert =
    vm.canMutate &&
    !quotation.converted_sales_order_id &&
    (quotation.status === "DRAFT" || quotation.status === "SENT" || quotation.status === "ACCEPTED");
  const overflowActions = buildQuotationOverflowActions(vm);

  return (
    <>
      {canConvert ? (
        <ErpButton
          type="button"
          variant="primary"
          size="sm"
          rounded="lg"
          disabled={vm.submitting}
          className="gap-1.5"
          onClick={() => {
            vm.setModalError(null);
            vm.convertTarget.openWith(quotation);
          }}
        >
          <ArrowRightLeft className="size-3.5" aria-hidden />
          <span>Convert to SO</span>
        </ErpButton>
      ) : quotation.converted_sales_order_id ? (
        <ErpLinkButton
          href={`/sales/orders/${quotation.converted_sales_order_id}`}
          variant="primary"
          size="sm"
          rounded="lg"
          className="gap-1.5"
        >
          <FileText className="size-3.5" aria-hidden />
          <span>Open Sales Order</span>
        </ErpLinkButton>
      ) : null}
      {overflowActions.length > 0 ? (
        <ErpRowActionMenu
          triggerRef={actionsTriggerRef}
          ariaLabel={`Actions for quotation ${quotation.quotation_number}`}
          items={overflowActions}
          disabled={vm.submitting}
        />
      ) : null}
    </>
  );
}
