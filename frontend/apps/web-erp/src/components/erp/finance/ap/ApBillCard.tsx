"use client";

import type { ApBillDto, CashBankAccountDto } from "@japra/api-contract";
import Link from "next/link";
import { ApBillCardActions } from "@/components/erp/finance/ap/ApBillCardActions";
import { ApBillPayDrawer } from "@/components/erp/finance/ap/ApBillPayDrawer";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr, formatSodPathLabel } from "@/lib/workspace/formatters";

function getBillMatchMeta(bill: ApBillDto): { tone: ErpStatusBadgeTone; label: string } {
  if (!bill.three_way_match.is_po_linked) {
    return { tone: "neutral", label: "Direct / Non-PO" };
  }
  if (!bill.three_way_match.matched) {
    return { tone: "danger", label: "Mismatch" };
  }
  if (bill.status === "DRAFT" || bill.status === "PENDING_VERIFICATION") {
    return { tone: "sky", label: "Ready for 3-Way Match" };
  }
  return { tone: "mint", label: "3-Way Matched" };
}

function formatBillOpenBalance(bill: ApBillDto): string {
  if (bill.status === "CANCELLED") return "Cancelled — No Open AP";
  if (bill.status === "DRAFT") return "Draft — Pending Submission";
  return `Open AP: ${formatIdr(bill.remaining_balance)}`;
}

interface ApBillCardProps {
  bill: ApBillDto;
  branchAccounts: CashBankAccountDto[];
  isSelfMaker: boolean;
  canVerify: boolean;
  canPay: boolean;
  submitting: boolean;
  isPaying: boolean;
  cashBankAccountId: string;
  payAmount: string;
  transferRef: string;
  onVerify: (billId: string) => Promise<void>;
  onEscalateVerify: (billId: string) => Promise<void>;
  onTogglePayDrawer: () => void;
  onRequestEmergencySettlement: (bill: ApBillDto) => Promise<void>;
  onCashBankAccountChange: (value: string) => void;
  onPayAmountChange: (value: string) => void;
  onTransferRefChange: (value: string) => void;
  onConfirmPay: (billId: string) => Promise<void>;
}

export function ApBillCard({
  bill,
  branchAccounts,
  isSelfMaker,
  canVerify,
  canPay,
  submitting,
  isPaying,
  cashBankAccountId,
  payAmount,
  transferRef,
  onVerify,
  onEscalateVerify,
  onTogglePayDrawer,
  onRequestEmergencySettlement,
  onCashBankAccountChange,
  onPayAmountChange,
  onTransferRefChange,
  onConfirmPay,
}: ApBillCardProps) {
  const match = getBillMatchMeta(bill);
  const metaParts = [
    bill.vendor_invoice_no ? `Vendor Inv: ${bill.vendor_invoice_no}` : null,
    bill.tax_invoice_no ? `Faktur Pajak: ${bill.tax_invoice_no}` : null,
    `Paid: ${formatIdr(bill.paid_amount)}`,
  ].filter(Boolean);

  return (
    <ErpDocumentCard
      documentNumber={
        <Link href={`/purchasing/bills/${bill.id}`} className="hover:underline">
          {bill.bill_number}
        </Link>
      }
      badges={
        <>
          <ErpStatusBadge tone={bill.status === "CANCELLED" ? "danger" : "neutral"}>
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
            className={
              !bill.three_way_match.is_po_linked
                ? "px-2 font-normal text-muted"
                : "px-2 font-normal"
            }
          >
            {match.label}
          </ErpStatusBadge>
        </>
      }
      subtitle={
        <>
          {bill.supplier_name} {bill.po_number ? `· PO: ${bill.po_number}` : "· Non-PO"} ·{" "}
          {bill.branch_name} · Due {bill.due_date ?? "—"}
        </>
      }
      meta={metaParts.join(" · ")}
      totalAmount={formatIdr(bill.total_amount)}
      breakdown={formatBillOpenBalance(bill)}
      footer={
        <ApBillCardActions
          bill={bill}
          isSelfMaker={isSelfMaker}
          canVerify={canVerify}
          canPay={canPay}
          submitting={submitting}
          onVerify={onVerify}
          onEscalateVerify={onEscalateVerify}
          onTogglePayDrawer={onTogglePayDrawer}
          onRequestEmergencySettlement={onRequestEmergencySettlement}
        />
      }
      afterFooter={
        isPaying ? (
          <ApBillPayDrawer
            bill={bill}
            branchAccounts={branchAccounts}
            cashBankAccountId={cashBankAccountId}
            payAmount={payAmount}
            transferRef={transferRef}
            submitting={submitting}
            onCashBankAccountChange={onCashBankAccountChange}
            onPayAmountChange={onPayAmountChange}
            onTransferRefChange={onTransferRefChange}
            onConfirmPay={onConfirmPay}
          />
        ) : null
      }
    >
      {!bill.three_way_match.matched && bill.three_way_match.mismatch_reason ? (
        <ErpCallout tone="danger" size="sm">
          {bill.three_way_match.mismatch_reason}
        </ErpCallout>
      ) : null}
    </ErpDocumentCard>
  );
}
