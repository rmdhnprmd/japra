"use client";

import type { ApBillDto } from "@japra/api-contract";
import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buildApBillQuickActions } from "@/components/erp/finance/ap/ApBillCardActions";
import {
  formatApBillSourceMeta,
  formatApBillVendorRef,
  formatCompactSodPath,
  isApBillOverdue,
} from "@/components/erp/finance/ap/apBillsUtils";
import {
  BILL_STATUS_TONES,
  getApBillMatchMeta,
} from "@/components/erp/finance/shared/financeStatusTones";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  formatDateId,
  formatEnumLabel,
  formatIdr,
  formatSodPathLabel,
} from "@/lib/workspace/formatters";

interface ApBillsTableRowProps {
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

/**
 * Single desktop table row for the AP Verification & 4-Path SoD Disbursement ledger.
 */
export function ApBillsTableRow({
  bill,
  isSelfMaker,
  canVerify,
  canEscalateVerify,
  canRequestSettlement,
  submitting,
  onVerify,
  onEscalateVerify,
  onRequestEmergencySettlement,
}: ApBillsTableRowProps) {
  const router = useRouter();
  const detailHref = `/finance/ap/${bill.id}`;
  const match = getApBillMatchMeta(bill);
  const hasMismatch =
    !bill.three_way_match.matched && Boolean(bill.three_way_match.mismatch_reason);
  const showOpenBalance =
    bill.status !== "CANCELLED" && bill.paid_amount > 0 && bill.remaining_balance > 0.01;
  const overdue = isApBillOverdue(bill);

  const supplierName = bill.supplier_name?.trim() || "Supplier";
  const sourceMeta = formatApBillSourceMeta(bill);
  const vendorRef = formatApBillVendorRef(bill);
  const itemLabel = `${bill.lines.length} ${bill.lines.length === 1 ? "item" : "items"}`;

  const actions = buildApBillQuickActions({
    bill,
    isSelfMaker,
    canVerify,
    canEscalateVerify,
    canRequestSettlement,
    submitting,
    onOpenDetails: () => router.push(detailHref),
    onVerify,
    onEscalateVerify,
    onRequestEmergencySettlement,
  });

  return (
    <tr className="transition-colors duration-150 hover:bg-surface-2/45">
      <td className="py-3.5 pl-3.5 pr-2 align-middle 2xl:px-4">
        <Link
          href={detailHref}
          className="whitespace-nowrap font-mono text-[12.5px] font-semibold text-ink transition-colors hover:text-accent hover:underline"
        >
          {bill.bill_number}
        </Link>
        <p
          className="mt-0.5 max-w-[8rem] truncate text-[11px] text-muted 2xl:max-w-[14rem]"
          title={sourceMeta}
        >
          {sourceMeta}
        </p>
      </td>

      <td className="px-2 py-3.5 align-middle 2xl:px-4">
        <p
          className="max-w-[8.5rem] truncate text-[12.5px] font-medium text-ink 2xl:max-w-[15rem]"
          title={supplierName}
        >
          {supplierName}
        </p>
        <p
          className="mt-0.5 max-w-[8.5rem] truncate font-mono text-[10.5px] text-muted 2xl:max-w-[15rem]"
          title={vendorRef}
        >
          {vendorRef}
        </p>
      </td>

      <td className="px-2 py-3.5 align-middle 2xl:px-4">
        <div className="flex flex-col items-start gap-1">
          <ErpStatusBadge tone={match.tone} shape="rounded" mono={false} className="px-2">
            {match.label}
          </ErpStatusBadge>
          {hasMismatch ? (
            <span
              className="inline-flex items-center gap-1 text-[10.5px] font-medium text-danger-ink"
              title={bill.three_way_match.mismatch_reason ?? undefined}
            >
              <AlertTriangle className="size-3 shrink-0" aria-hidden />
              <span>Variance detected</span>
            </span>
          ) : (
            <span
              className="whitespace-nowrap text-[10.5px] text-muted"
              title={formatSodPathLabel(bill.sod_path)}
            >
              {formatCompactSodPath(bill.sod_path)}
            </span>
          )}
        </div>
      </td>

      <td className="whitespace-nowrap px-2 py-3.5 align-middle 2xl:px-4">
        <p
          className={`font-mono text-xs tabular-nums ${
            overdue ? "font-medium text-danger-ink" : "text-ink"
          }`}
        >
          {formatDateId(bill.due_date)}
        </p>
        <p className="mt-0.5 text-[10.5px] text-muted">
          {overdue ? (
            <>
              <span className="font-medium text-danger-ink">Overdue</span>
              <span> · {itemLabel}</span>
            </>
          ) : (
            itemLabel
          )}
        </p>
      </td>

      <td className="whitespace-nowrap px-2 py-3.5 text-right align-middle font-mono tabular-nums 2xl:px-4">
        <p className="text-[12.5px] font-semibold text-ink">{formatIdr(bill.total_amount)}</p>
        {showOpenBalance ? (
          <p className="mt-0.5 text-[10.5px] text-muted">
            Open {formatIdr(bill.remaining_balance)}
          </p>
        ) : null}
      </td>

      <td className="whitespace-nowrap px-2 py-3.5 align-middle 2xl:px-4">
        <ErpStatusBadge tone={BILL_STATUS_TONES[bill.status] ?? "neutral"} mono={false}>
          {formatEnumLabel(bill.status)}
        </ErpStatusBadge>
      </td>

      <td className="whitespace-nowrap py-3.5 pl-2 pr-3.5 text-right align-middle 2xl:px-4">
        <ErpRowActionMenu
          ariaLabel={`Actions for bill ${bill.bill_number}`}
          title="AP bill actions"
          items={actions}
        />
      </td>
    </tr>
  );
}
