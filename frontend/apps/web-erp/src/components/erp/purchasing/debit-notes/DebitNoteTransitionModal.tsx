"use client";

import type { DebitNoteDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import {
  ErpLifecycleConfirmModal,
  type ErpLifecycleConfirmModalProps,
} from "@/components/erp/shared/documents/ErpLifecycleConfirmModal";
import type { ErpSheetSummaryItem } from "@/components/erp/shared/overlays/ErpSheetModal";
import { formatReturnTypeLabel } from "./debitNoteUtils";
import type { useDebitNoteDetail } from "./useDebitNoteDetail";

export type DebitNoteDetailViewState = ReturnType<typeof useDebitNoteDetail>;

function buildModalSummaryItems(dn: DebitNoteDetailDto): ErpSheetSummaryItem[] {
  return [
    {
      label: "Debit Total",
      value: formatIdr(dn.total_amount),
      mono: true,
    },
    {
      label: "Return Type",
      value: formatReturnTypeLabel(dn.return_type),
      tone: "muted",
    },
    {
      label: "Source Bill",
      value: dn.bill_number ?? "Standalone",
      mono: Boolean(dn.bill_number),
      tone: "muted",
    },
  ];
}

export type DebitNoteLifecycleConfirmModalProps = Omit<
  ErpLifecycleConfirmModalProps<DebitNoteDetailDto>,
  "code" | "codeTitle" | "subtitle" | "summaryItems"
>;

export function DebitNoteLifecycleConfirmModal({
  target,
  ...rest
}: DebitNoteLifecycleConfirmModalProps) {
  return (
    <ErpLifecycleConfirmModal
      {...rest}
      target={target}
      code={target?.dn_number}
      codeTitle="Debit Note number"
      subtitle={
        target
          ? `${target.supplier_name?.trim() || "Supplier"} · ${target.branch_name?.trim() || "Branch"}`
          : undefined
      }
      summaryItems={buildModalSummaryItems}
    />
  );
}
