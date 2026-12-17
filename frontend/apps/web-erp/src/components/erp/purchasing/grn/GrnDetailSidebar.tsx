"use client";

import type { GrnDetailDto } from "@japra/api-contract";
import Link from "next/link";
import type { GrnDetailTotals } from "@/components/erp/purchasing/grn/GrnDetailContent";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  ErpDetailStatStrip,
  type ErpDetailSpecRow,
  type ErpDetailStatItem,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatEnumLabel, formatGroupedNumber } from "@/lib/workspace/formatters";

function buildGrnAuditEntries(grn: GrnDetailDto): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Received & Posted",
      actor: grn.received_by_name?.trim() || "Warehouse",
      timestamp: grn.received_at,
    },
    ...(grn.status === "REVERSED" || grn.reversed_at || grn.reversed_by_name
      ? [
          {
            label: "GRN Reversed",
            actor: grn.reversed_by_name?.trim() || "Staff",
            timestamp: grn.reversed_at,
            note: grn.reversal_reason,
          },
        ]
      : []),
  ];
}

const QTY_TINT_CLASS = {
  mint: "text-[var(--tint-ink-mint)]",
  amber: "text-[var(--tint-ink-amber)]",
} as const;

function QtyTint({ value, tint }: { value: number; tint: "mint" | "amber" }) {
  return (
    <span className={value > 0 ? QTY_TINT_CLASS[tint] : "text-muted"}>
      {formatGroupedNumber(value)}
    </span>
  );
}

export function GrnDetailSidebar({
  grn,
  totals,
}: {
  grn: GrnDetailDto;
  totals: GrnDetailTotals;
}) {
  const isReversed = grn.status === "REVERSED";
  const receiverName = grn.received_by_name?.trim() || "Warehouse";
  const reverserName = grn.reversed_by_name?.trim() || "Staff";
  const deliveryNo = grn.vendor_delivery_no?.trim() || null;

  const breakdownRows: ErpDetailSpecRow[] = [
    { label: "Line Items", value: formatGroupedNumber(grn.lines.length), mono: true },
    {
      label: "Accepted Good Qty",
      value: formatGroupedNumber(totals.received),
      mono: true,
      tone: totals.received > 0 ? "positive" : "muted",
    },
    {
      label: "Damaged / RTV Qty",
      value: formatGroupedNumber(totals.damaged),
      mono: true,
      tone: totals.damaged > 0 ? "warning" : "muted",
    },
  ];

  const statItems: ErpDetailStatItem[] = [
    { label: "Inspected", value: formatGroupedNumber(totals.inspected) },
    { label: "Good", value: <QtyTint value={totals.received} tint="mint" /> },
    { label: "Damaged", value: <QtyTint value={totals.damaged} tint="amber" /> },
  ];

  const specRows: ErpDetailSpecRow[] = [
    { label: "GRN No.", value: grn.grn_number, mono: true },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={resolveErpStatusTone(grn.status, { REVERSED: "danger" })}>
          {formatEnumLabel(grn.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Source PO",
      value: grn.purchase_order_id ? (
        <Link
          href={`/purchasing/orders/${grn.purchase_order_id}`}
          className="text-accent hover:underline"
        >
          {grn.po_number ?? grn.purchase_order_id}
        </Link>
      ) : (
        "—"
      ),
      mono: Boolean(grn.purchase_order_id),
      tone: grn.purchase_order_id ? "default" : "muted",
    },
    {
      label: "Delivery No.",
      value: deliveryNo ?? "Not recorded",
      mono: Boolean(deliveryNo),
      tone: deliveryNo ? "default" : "muted",
    },
    {
      label: "Received By",
      value: receiverName,
      avatar: { src: grn.received_by_avatar_data_url, name: receiverName },
    },
    ...(isReversed
      ? [
          {
            label: "Reversed By",
            value: reverserName,
            tone: "danger" as const,
            avatar: { src: grn.reversed_by_avatar_data_url, name: reverserName },
          },
        ]
      : []),
  ];

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel={isReversed ? "Reversed Receipt Value" : "Total Receipt Value"}
          total={totals.value}
          totalTone={isReversed ? "muted" : "default"}
          summaryText={`${grn.lines.length} line ${grn.lines.length === 1 ? "item" : "items"} · ${formatGroupedNumber(totals.inspected)} inspected qty`}
          breakdownRows={breakdownRows}
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Inspection Summary">
        <ErpDetailStatStrip className="border-t-0 pt-0" items={statItems} />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Document Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard variant="sheet" entries={buildGrnAuditEntries(grn)} />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
