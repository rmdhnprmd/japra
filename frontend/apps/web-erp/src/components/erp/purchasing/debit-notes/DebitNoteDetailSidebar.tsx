"use client";

import type { DebitNoteDetailDto } from "@japra/api-contract";
import Link from "next/link";
import { ErpDocumentAuditCard } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  formatEnumLabel,
  formatGroupedNumber,
  formatIdr,
} from "@/lib/workspace/formatters";
import {
  buildDebitNoteAuditEntries,
  formatReturnTypeLabel,
  resolveDebitNoteBadgeTone,
} from "./debitNoteUtils";

export function DebitNoteDetailSidebar({
  debitNote,
}: {
  debitNote: DebitNoteDetailDto;
}) {
  const totalQty = debitNote.lines.reduce((sum, l) => sum + l.qty, 0);
  const creatorName = debitNote.created_by_name?.trim() || "Purchasing Staff";
  const isPosted = debitNote.status === "POSTED";

  const financialExtraRows: ErpDetailSpecRow[] = isPosted
    ? [
        {
          label: "AP Debited",
          value: formatIdr(debitNote.ap_debited_amount),
          mono: true,
          tone: debitNote.ap_debited_amount > 0 ? "positive" : "muted",
        },
        {
          label: "Supplier Credit",
          value: formatIdr(debitNote.supplier_credit_amount),
          mono: true,
          tone: debitNote.supplier_credit_amount > 0 ? "positive" : "muted",
        },
        {
          label: "Credit Remaining",
          value: formatIdr(debitNote.supplier_credit_remaining),
          mono: true,
          tone: debitNote.supplier_credit_remaining > 0 ? "default" : "muted",
        },
        ...(debitNote.inventory_value_removed > 0
          ? [
              {
                label: "Inventory Removed",
                value: formatIdr(debitNote.inventory_value_removed),
                mono: true,
              },
            ]
          : []),
      ]
    : [];

  const specRows: ErpDetailSpecRow[] = [
    {
      label: "Debit Note No.",
      value: debitNote.dn_number,
      mono: true,
    },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={resolveDebitNoteBadgeTone(debitNote.status)}>
          {formatEnumLabel(debitNote.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Return Type",
      value: formatReturnTypeLabel(debitNote.return_type),
    },
    {
      label: "Linked Bill",
      value: debitNote.supplier_bill_id ? (
        <Link
          href={`/purchasing/bills/${debitNote.supplier_bill_id}`}
          className="text-accent hover:underline"
        >
          {debitNote.bill_number ?? debitNote.supplier_bill_id}
        </Link>
      ) : (
        "Standalone"
      ),
      mono: Boolean(debitNote.supplier_bill_id),
      tone: debitNote.supplier_bill_id ? "default" : "muted",
    },
    ...(debitNote.return_type === "PHYSICAL_RETURN"
      ? [
          {
            label: "Warehouse Dispatch",
            value: debitNote.return_dispatched_at ? "Dispatched" : "Pending",
            tone: debitNote.return_dispatched_at
              ? ("positive" as const)
              : ("muted" as const),
          },
        ]
      : []),
    {
      label: "Created By",
      value: creatorName,
      avatar: {
        src: debitNote.created_by_avatar_data_url,
        name: creatorName,
      },
    },
    ...(debitNote.approved_by_name
      ? [{ label: "Approved By", value: debitNote.approved_by_name }]
      : []),
    ...(debitNote.return_dispatched_by_name
      ? [{ label: "Dispatched By", value: debitNote.return_dispatched_by_name }]
      : []),
    ...(debitNote.posted_by_name
      ? [{ label: "Posted By", value: debitNote.posted_by_name }]
      : []),
  ];

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel="Debit Note Total"
          total={debitNote.total_amount}
          summaryText={`${debitNote.lines.length} line ${debitNote.lines.length === 1 ? "item" : "items"} · ${formatGroupedNumber(totalQty)} total qty`}
          subtotal={debitNote.subtotal}
          tax={debitNote.tax_amount}
          taxLabel="Tax (PPN)"
          extraRows={financialExtraRows}
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Document Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={buildDebitNoteAuditEntries(debitNote)}
          timeline={debitNote.audit_timeline}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
