"use client";

import type { ApPaymentDetailDto } from "@japra/api-contract";
import { Download, ExternalLink } from "lucide-react";
import Link from "next/link";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSettlementBar,
  ErpDetailSpecList,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import {
  formatDateTimeId,
  formatEnumLabel,
  formatIdr,
} from "@/lib/workspace/formatters";

export function ApPaymentDetailSidebar({
  payment,
  downloadingProof,
  onDownloadProof,
}: {
  payment: ApPaymentDetailDto;
  downloadingProof: boolean;
  onDownloadProof: () => void;
}) {
  const financialExtraRows: ErpDetailSpecRow[] = [
    {
      label: "Allocated to Bills",
      value: formatIdr(payment.allocated_amount),
      mono: true,
      tone: payment.allocated_amount > 0 ? "positive" : "muted",
    },
    {
      label: "Unallocated Credit (1125)",
      value: formatIdr(payment.unallocated_amount),
      mono: true,
      tone: payment.unallocated_amount > 0 ? "default" : "muted",
    },
  ];

  const specRows: ErpDetailSpecRow[] = [
    { label: "Voucher No.", value: payment.payment_number, mono: true },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={resolveErpStatusTone(payment.status)}>
          {formatEnumLabel(payment.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Journal Entry",
      value: payment.journal_number ? (
        <Link
          href={`/finance/journals?q=${encodeURIComponent(payment.journal_number)}`}
          className="text-accent hover:underline"
        >
          {payment.journal_number}
        </Link>
      ) : (
        "—"
      ),
      mono: Boolean(payment.journal_number),
      tone: payment.journal_number ? "default" : "muted",
    },
    { label: "Paid By", value: payment.paid_by_name ?? "Finance" },
    {
      label: "Posted At",
      value: payment.paid_at ? formatDateTimeId(payment.paid_at) : "—",
      mono: Boolean(payment.paid_at),
    },
  ];

  return (
    <ErpDetailRail
      footer={
        <div className="space-y-2">
          {payment.unallocated_amount > 0.0001 ? (
            <ErpLinkButton
              href={`/purchasing/suppliers/${payment.supplier_id}`}
              variant="secondary"
              size="md"
              rounded="xl"
              fullWidth
              className="gap-1.5 bg-surface"
            >
              <span>Apply Credit on Supplier Ledger</span>
              <ExternalLink className="size-3.5" aria-hidden />
            </ErpLinkButton>
          ) : null}
          {payment.has_payment_proof ? (
            <ErpButton
              type="button"
              variant="ghost"
              size="sm"
              rounded="xl"
              fullWidth
              disabled={downloadingProof}
              onClick={onDownloadProof}
              className="gap-1.5"
            >
              <Download className="size-3.5" aria-hidden />
              <span>{downloadingProof ? "Downloading Proof..." : "Download Transfer Proof"}</span>
            </ErpButton>
          ) : null}
        </div>
      }
    >
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel="Total Disbursed"
          total={payment.paid_amount}
          summaryText={`${payment.allocations_count} bill ${payment.allocations_count === 1 ? "allocation" : "allocations"}`}
          extraRows={financialExtraRows}
        />

        {payment.paid_amount > 0 ? (
          <ErpDetailSettlementBar
            label="Allocation Utilization"
            paidAmount={payment.allocated_amount}
            totalAmount={payment.paid_amount}
          />
        ) : null}
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Posting & Audit">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
