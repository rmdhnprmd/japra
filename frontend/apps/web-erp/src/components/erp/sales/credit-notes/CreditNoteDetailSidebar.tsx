"use client";

import type { CreditNoteDetailDto } from "@japra/api-contract";
import { ErpDocumentAuditCard } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  ErpDetailStatStrip,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  buildCreditNoteAuditEntries,
  resolveCreditNoteBadgeTone,
  summarizeCreditNoteQuantities,
} from "./creditNoteUtils";

/**
 * Right-hand detail rail displaying credit totals, return disposition, specs, and audit trail.
 */
export function CreditNoteDetailSidebar({
  creditNote,
  needsPhysicalReceipt,
  subtotal,
  taxAmount,
}: {
  creditNote: CreditNoteDetailDto;
  needsPhysicalReceipt: boolean;
  subtotal: number;
  taxAmount: number;
}) {
  const qtySummary = summarizeCreditNoteQuantities(creditNote.lines);
  const creatorName = creditNote.created_by_name?.trim() || "Sales Staff";

  const specRows: ErpDetailSpecRow[] = [
    {
      label: "Credit Note No.",
      value: creditNote.cn_number,
      mono: true,
    },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={resolveCreditNoteBadgeTone(creditNote.status)}>
          {formatEnumLabel(creditNote.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Return Flow",
      value: needsPhysicalReceipt ? "Physical Return" : "Price Adjustment",
    },
    ...(needsPhysicalReceipt
      ? [
          {
            label: "Warehouse Receipt",
            value: creditNote.return_received_at ? "Received" : "Pending",
            tone: creditNote.return_received_at
              ? ("positive" as const)
              : ("muted" as const),
          },
        ]
      : []),
    {
      label: "Created By",
      value: creatorName,
      avatar: {
        src: creditNote.created_by_avatar_data_url,
        name: creatorName,
      },
    },
    ...(creditNote.approved_by_name
      ? [{ label: "Approved By", value: creditNote.approved_by_name }]
      : []),
    ...(creditNote.posted_by_name
      ? [{ label: "Posted By", value: creditNote.posted_by_name }]
      : []),
  ];

  const dispositionItems = [
    { label: "Restock", value: qtySummary.restock, activeClass: "text-[var(--tint-ink-mint)]" },
    { label: "Quarantine", value: qtySummary.damaged, activeClass: "text-[var(--tint-ink-amber)]" },
    { label: "Adjustment", value: qtySummary.adjustment, activeClass: "text-ink" },
  ].map(({ label, value, activeClass }) => ({
    label,
    value: <span className={value > 0 ? activeClass : "text-muted"}>{value}</span>,
  }));

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel="Credit Total"
          total={creditNote.total_amount}
          summaryText={`${creditNote.lines.length} line ${creditNote.lines.length === 1 ? "item" : "items"} · ${qtySummary.total} total qty`}
          subtotal={subtotal}
          tax={taxAmount}
          taxLabel="Tax (PPN)"
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Return Disposition">
        <ErpDetailStatStrip className="border-t-0 pt-0" items={dispositionItems} />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Document Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={buildCreditNoteAuditEntries(creditNote)}
          timeline={creditNote.audit_timeline}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
