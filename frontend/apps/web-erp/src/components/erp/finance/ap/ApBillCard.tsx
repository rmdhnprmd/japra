"use client";

import type { ApBillDto } from "@japra/api-contract";
import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { buildApBillQuickActions } from "@/components/erp/finance/ap/ApBillCardActions";
import {
  BILL_STATUS_TONES,
  getApBillMatchMeta,
} from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel, formatIdr, formatSodPathLabel } from "@/lib/workspace/formatters";

function formatBillSummary(bill: ApBillDto): string {
  if (bill.status === "CANCELLED") return "Cancelled · No Open AP";
  if (bill.status === "DRAFT") return "Draft · Pending submission";
  if (bill.remaining_balance <= 0.01) return `Settled · ${bill.lines.length} items`;
  return `${bill.lines.length} ${bill.lines.length === 1 ? "item" : "items"} · Open AP ${formatIdr(bill.remaining_balance)}`;
}

interface ApBillCardProps {
  bill: ApBillDto;
  isSelfMaker: boolean;
  canVerify: boolean;
  canEscalateVerify: boolean;
  canRequestSettlement: boolean;
  submitting: boolean;
  onVerify: (billId: string) => Promise<void>;
  onEscalateVerify: (billId: string) => Promise<void>;
  onRequestEmergencySettlement: (bill: ApBillDto) => Promise<void>;
}

export function ApBillCard({
  bill,
  isSelfMaker,
  canVerify,
  canEscalateVerify,
  canRequestSettlement,
  submitting,
  onVerify,
  onEscalateVerify,
  onRequestEmergencySettlement,
}: ApBillCardProps) {
  const match = getApBillMatchMeta(bill);
  const quickActions = buildApBillQuickActions({
    bill,
    isSelfMaker,
    canVerify,
    canEscalateVerify,
    canRequestSettlement,
    submitting,
    onVerify,
    onEscalateVerify,
    onRequestEmergencySettlement,
  });

  const hasMismatch = !bill.three_way_match.matched && Boolean(bill.three_way_match.mismatch_reason);
  const detailHref = `/finance/ap/${bill.id}`;

  return (
    <ErpDocumentCard
      documentNumber={
        <Link href={detailHref} className="hover:underline">
          {bill.bill_number}
        </Link>
      }
      badges={
        <>
          <ErpStatusBadge tone={BILL_STATUS_TONES[bill.status] ?? "neutral"}>
            {formatEnumLabel(bill.status)}
          </ErpStatusBadge>
          <ErpStatusBadge
            tone="neutral"
            shape="rounded"
            className="border-transparent px-2 font-normal text-muted"
          >
            {formatSodPathLabel(bill.sod_path)}
          </ErpStatusBadge>
          <ErpStatusBadge
            tone={match.tone}
            shape="rounded"
            className={!bill.three_way_match.is_po_linked ? "px-2 font-normal text-muted" : "px-2 font-normal"}
          >
            {match.label}
          </ErpStatusBadge>
        </>
      }
      subtitle={
        <>
          {bill.supplier_name} {bill.po_number ? `· PO: ${bill.po_number}` : "· Direct Bill"} ·{" "}
          {bill.branch_name}
        </>
      }
      meta={`Due ${formatDateId(bill.due_date)}${bill.vendor_invoice_no ? ` · Inv ${bill.vendor_invoice_no}` : ""}`}
      totalAmount={formatIdr(bill.total_amount)}
      breakdown={
        bill.paid_amount > 0 ? `Paid ${formatIdr(bill.paid_amount)}` : undefined
      }
      summarySlot={
        <span className="inline-flex flex-wrap items-center gap-2">
          <span>{formatBillSummary(bill)}</span>
          {hasMismatch ? (
            <span className="inline-flex items-center gap-1 font-medium text-danger-ink">
              <AlertTriangle className="size-3.5" aria-hidden />
              <span>Variance detected</span>
            </span>
          ) : null}
        </span>
      }
      quickActions={quickActions}
      quickActionsAriaLabel={`Quick actions for bill ${bill.bill_number}`}
      detailHref={detailHref}
    />
  );
}
