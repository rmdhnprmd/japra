"use client";

import type { DebitNoteDto } from "@japra/api-contract";
import {
  ErpDocumentTableList,
  type ErpDocumentTableListRow,
  type ErpDocumentTableSortConfig,
} from "@/components/erp/shared/documents/ErpDocumentTableList";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  formatDateTimeId,
  formatEnumLabel,
  formatIdr,
} from "@/lib/workspace/formatters";
import { buildDebitNoteRowActions } from "./buildDebitNoteRowActions";
import {
  formatReturnTypeLabel,
  isDebitNoteReadyToDispatch,
  resolveDebitNoteBadgeTone,
  resolveReturnTypeBadgeTone,
} from "./debitNoteUtils";
import type { DebitNoteSortKey } from "./useDebitNotesWorkspace";

interface DebitNotesTableProps {
  notes: DebitNoteDto[];
  isFiltered?: boolean;
  canCreate: boolean;
  canDispatchReturn: boolean;
  canPost: boolean;
  submitting: boolean;
  downloadingPdf?: boolean;
  onPreviewPrint: (dn: DebitNoteDto) => void;
  onDownloadPdf: (dn: DebitNoteDto) => void;
  onEditDn: (dn: DebitNoteDto) => void;
  onSubmitDn: (dnId: string) => Promise<void>;
  onCancelDn: (dn: DebitNoteDto) => void;
  onDispatchReturn: (dnId: string) => Promise<void>;
  onPostAdjustment: (dnId: string) => Promise<void>;
  sort?: Omit<ErpDocumentTableSortConfig<DebitNoteSortKey>, "columns">;
}

export function DebitNotesTable({
  notes,
  isFiltered = false,
  canCreate,
  canDispatchReturn,
  canPost,
  submitting,
  downloadingPdf = false,
  onPreviewPrint,
  onDownloadPdf,
  onEditDn,
  onSubmitDn,
  onCancelDn,
  onDispatchReturn,
  onPostAdjustment,
  sort,
}: DebitNotesTableProps) {
  const rows: ErpDocumentTableListRow[] = notes.map((dn) => {
    const partyName = dn.supplier_name?.trim() || "Supplier";
    const pic = dn.supplier_pic_name?.trim() || null;
    const creatorName = dn.created_by_name?.trim() || "Staff";
    const creatorCreatedLabel = dn.created_at
      ? formatDateTimeId(dn.created_at)
      : null;

    const awaitingDispatch = isDebitNoteReadyToDispatch(dn);
    const dispatchBadge =
      dn.return_type === "PHYSICAL_RETURN" ? (
        <span className="font-mono text-[10.5px] text-muted">
          {dn.return_dispatched_at
            ? "Dispatched"
            : awaitingDispatch
              ? "Awaiting Dispatch"
              : "Physical Return"}
        </span>
      ) : null;

    const refParts = [
      dn.bill_number ? `Bill ${dn.bill_number}` : null,
      dn.grn_number ? `GRN ${dn.grn_number}` : null,
    ].filter(Boolean);

    return {
      id: dn.id,
      detailHref: `/purchasing/debit-notes/${dn.id}`,
      documentNumber: dn.dn_number,
      documentBadge: dn.bill_number ? (
        <span className="rounded-md border border-line bg-bg/80 px-1.5 py-0.5 font-mono text-[10px] text-muted">
          {dn.bill_number}
        </span>
      ) : undefined,
      documentSubtext: dn.branch_name ?? undefined,
      partyName,
      partyTitle: [partyName, pic ? `PIC: ${pic}` : null]
        .filter(Boolean)
        .join(" · "),
      partyAvatarSrc: dn.supplier_avatar_data_url ?? null,
      partySubtext: pic ? `PIC: ${pic}` : dn.supplier_code ?? undefined,
      partySubtextMono: !pic && Boolean(dn.supplier_code),
      middleCell: (
        <div className="flex flex-col items-start gap-1">
          <ErpStatusBadge
            tone={resolveReturnTypeBadgeTone(dn.return_type)}
            shape="rounded"
            className="whitespace-nowrap border-transparent px-1.5 font-normal"
          >
            {formatReturnTypeLabel(dn.return_type)}
          </ErpStatusBadge>
          {dispatchBadge}
        </div>
      ),
      creatorName,
      creatorTitle: creatorCreatedLabel
        ? `${creatorName} · ${creatorCreatedLabel}`
        : creatorName,
      creatorAvatarSrc: dn.created_by_avatar_data_url ?? null,
      creatorSubtext: creatorCreatedLabel ?? undefined,
      totalAmount: formatIdr(dn.total_amount),
      totalSubtext:
        dn.status === "POSTED" && dn.supplier_credit_amount > 0
          ? `Credit ${formatIdr(dn.supplier_credit_amount)}`
          : undefined,
      statusLabel: formatEnumLabel(dn.status),
      statusTone: resolveDebitNoteBadgeTone(dn.status),
      actions: buildDebitNoteRowActions({
        debitNote: dn,
        canCreate,
        canDispatchReturn,
        canPost,
        submitting,
        downloadingPdf,
        onPreviewPrint,
        onDownloadPdf,
        onEditDn,
        onSubmitDn,
        onCancelDn,
        onDispatchReturn,
        onPostAdjustment,
      }),
      actionsAriaLabel: `Actions for Debit Note ${dn.dn_number}`,
      actionsTitle: "Debit Note actions",
      cardActionsAriaLabel: `Quick actions for Debit Note ${dn.dn_number}`,
      cardSubtitle: [partyName, pic ? `PIC: ${pic}` : null, dn.branch_name]
        .filter(Boolean)
        .join(" · "),
      cardMeta: (
        <span className="font-mono text-[10.5px]">
          {refParts.length > 0 ? refParts.join(" · ") : dn.reason}
        </span>
      ),
      cardSummarySlot: (
        <span className="font-mono text-[11px]">
          {formatReturnTypeLabel(dn.return_type)}
          {dn.return_dispatched_at ? " · Dispatched" : ""}
        </span>
      ),
    };
  });

  const sortConfig: ErpDocumentTableSortConfig<DebitNoteSortKey> | undefined =
    sort
      ? {
          ...sort,
          columns: {
            document: "number",
            party: "supplier",
            creator: "creator",
            total: "total",
            status: "status",
          },
        }
      : undefined;

  return (
    <ErpDocumentTableList
      rows={rows}
      sort={sortConfig}
      emptyMessage={
        isFiltered
          ? "No Debit Notes match the current filter."
          : "No Debit Notes recorded yet."
      }
      documentHeader="Debit Note"
      partyHeader="Supplier"
      middleHeader="Type / Dispatch"
      creatorHeader="Created By"
      showPartyAvatar
      showCreatorColumn
    />
  );
}
