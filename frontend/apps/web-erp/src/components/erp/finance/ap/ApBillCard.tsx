"use client";

import type { ApBillDto } from "@japra/api-contract";
import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { buildApBillQuickActions } from "@/components/erp/finance/ap/ApBillCardActions";
import {
  formatApBillSourceMeta,
  formatApBillSummary,
  formatCompactSodPath,
  isApBillOverdue,
} from "@/components/erp/finance/ap/apBillsUtils";
import {
  BILL_STATUS_TONES,
  getApBillMatchMeta,
} from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel, formatIdr, formatSodPathLabel } from "@/lib/workspace/formatters";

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
  const overdue = isApBillOverdue(bill);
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
          <ErpStatusBadge tone={BILL_STATUS_TONES[bill.status] ?? "neutral"} mono={false}>
            {formatEnumLabel(bill.status)}
          </ErpStatusBadge>
          <ErpStatusBadge tone={match.tone} shape="rounded" mono={false} className="px-2">
            {match.label}
          </ErpStatusBadge>
          {overdue && bill.status !== "OVERDUE" ? (
            <ErpStatusBadge tone="danger" shape="rounded" mono={false} className="px-2">
              Overdue
            </ErpStatusBadge>
          ) : null}
          <ErpStatusBadge
            tone="neutral"
            shape="rounded"
            mono={false}
            title={formatSodPathLabel(bill.sod_path)}
            className="border-transparent px-2 font-normal text-muted"
          >
            {formatCompactSodPath(bill.sod_path)}
          </ErpStatusBadge>
        </>
      }
      subtitle={`${bill.supplier_name ?? "Supplier"} · ${formatApBillSourceMeta(bill)}`}
      meta={`Due ${formatDateId(bill.due_date)}${bill.vendor_invoice_no ? ` · Inv ${bill.vendor_invoice_no}` : ""}`}
      totalAmount={formatIdr(bill.total_amount)}
      breakdown={
        bill.paid_amount > 0 && bill.remaining_balance > 0.01
          ? `Open ${formatIdr(bill.remaining_balance)}`
          : undefined
      }
      summarySlot={
        <span className="inline-flex flex-wrap items-center gap-2">
          <span>{formatApBillSummary(bill, formatIdr)}</span>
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
