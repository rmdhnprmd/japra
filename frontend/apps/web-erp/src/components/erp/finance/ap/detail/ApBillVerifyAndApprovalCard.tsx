"use client";

import type { ApBillDetailDto } from "@japra/api-contract";
import { Landmark, ShieldCheck } from "lucide-react";
import { getApBillMatchMeta } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatIdr, formatSodPathLabel } from "@/lib/workspace/formatters";

interface ApBillVerifyAndApprovalCardProps {
  bill: ApBillDetailDto;
}

/**
 * Displays PO vs GRN Received vs Supplier Bill 3-way comparison, 4-Path SoD tier,
 * and registered supplier beneficiary bank account details.
 */
export function ApBillVerifyAndApprovalCard({ bill }: ApBillVerifyAndApprovalCardProps) {
  const match = getApBillMatchMeta(bill);
  const { three_way_match: tw } = bill;

  return (
    <ErpFormSectionCard
      icon={ShieldCheck}
      title="3-Way Match & 4-Path SoD Routing"
      description="Comparison of Purchase Order, Goods Received Note, and billed amounts before AP settlement."
      headerBorder={false}
    >
      <div className="mt-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <ErpStatusBadge tone={match.tone}>{match.label}</ErpStatusBadge>
          <ErpStatusBadge tone="neutral" shape="rounded">
            {formatSodPathLabel(bill.sod_path)}
          </ErpStatusBadge>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-line/80 bg-bg/60 px-3.5 py-2.5 text-xs">
            <p className="text-muted">PO Subtotal</p>
            <p className="mt-1 font-mono font-semibold text-ink">
              {tw.is_po_linked ? formatIdr(tw.po_subtotal) : "Direct Bill"}
            </p>
          </div>
          <div className="rounded-xl border border-line/80 bg-bg/60 px-3.5 py-2.5 text-xs">
            <p className="text-muted">GRN Received</p>
            <p className="mt-1 font-mono font-semibold text-ink">
              {tw.is_po_linked ? formatIdr(tw.grn_received_subtotal) : "N/A"}
            </p>
          </div>
          <div className="rounded-xl border border-line/80 bg-bg/60 px-3.5 py-2.5 text-xs">
            <p className="text-muted">Billed Subtotal</p>
            <p className="mt-1 font-mono font-semibold text-ink">{formatIdr(tw.bill_subtotal)}</p>
          </div>
          <div className="rounded-xl border border-line/80 bg-bg/60 px-3.5 py-2.5 text-xs">
            <p className="text-muted">Billed Tax</p>
            <p className="mt-1 font-mono font-semibold text-ink">{formatIdr(tw.bill_tax)}</p>
          </div>
        </div>

        {!tw.matched && tw.mismatch_reason ? (
          <ErpCallout tone="danger" size="sm">
            {tw.mismatch_reason}
          </ErpCallout>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-bg/50 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-muted">
            <Landmark className="size-3.5" aria-hidden />
            <span>Beneficiary Bank Account</span>
          </span>
          {bill.supplier_bank_account_number ? (
            <span className="font-mono font-semibold text-ink">
              {bill.supplier_bank_code ? `${bill.supplier_bank_code} · ` : ""}
              {bill.supplier_bank_account_number}
              {bill.supplier_bank_account_holder ? ` (${bill.supplier_bank_account_holder})` : ""}
            </span>
          ) : (
            <span className="text-warning-ink">
              No bank account registered for {bill.supplier_name ?? "supplier"}.
            </span>
          )}
        </div>
      </div>
    </ErpFormSectionCard>
  );
}
