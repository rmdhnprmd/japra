"use client";

import type { DebitNoteDetailDto } from "@japra/api-contract";
import {
  ArrowUpRight,
  FileText,
  PackageCheck,
  Receipt,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import {
  PurchasingDetailBranchField,
  PurchasingDetailSupplierIdentityHeader,
  PurchasingDetailSupplierPicField,
} from "@/components/erp/purchasing/shared/PurchasingDetailBlocks";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  formatReturnTypeLabel,
  resolveReturnTypeBadgeTone,
} from "./debitNoteUtils";

export { DebitNoteDetailLinesSection } from "./DebitNoteDetailLinesSection";

export function DebitNoteDetailOverviewSection({
  debitNote,
}: {
  debitNote: DebitNoteDetailDto;
}) {
  const isPhysicalReturn = debitNote.return_type === "PHYSICAL_RETURN";
  const awaitingDispatch =
    debitNote.status === "APPROVED" &&
    isPhysicalReturn &&
    !debitNote.return_dispatched_at;
  const readyForFinance =
    debitNote.status === "APPROVED" &&
    (!isPhysicalReturn || Boolean(debitNote.return_dispatched_at));

  return (
    <section
      aria-label="Supplier and debit note overview"
      className="py-7 first:pt-0"
    >
      <PurchasingDetailSupplierIdentityHeader
        supplierId={debitNote.supplier_id}
        supplierName={debitNote.supplier_name}
        supplierCode={debitNote.supplier_code}
        supplierAvatarDataUrl={debitNote.supplier_avatar_data_url}
        documentNumber={debitNote.dn_number}
        documentNumberLabel="debit note number"
        badges={
          <ErpStatusBadge
            tone={resolveReturnTypeBadgeTone(debitNote.return_type)}
            shape="pill"
          >
            {formatReturnTypeLabel(debitNote.return_type)}
          </ErpStatusBadge>
        }
      />

      {awaitingDispatch ? (
        <ErpCallout tone="warning" size="sm" className="mt-5">
          Approved for return. Warehouse staff must dispatch the physical return
          before Accountant can post the AP / Supplier Credit journal.
        </ErpCallout>
      ) : readyForFinance ? (
        <ErpCallout tone="accent" size="sm" className="mt-5">
          Ready for Finance posting to record AP debit / Supplier Credit ledger
          entries.
        </ErpCallout>
      ) : null}

      <ErpDetailFieldGrid className="mt-7">
        <PurchasingDetailSupplierPicField picName={debitNote.supplier_pic_name} />

        <PurchasingDetailBranchField
          branchName={debitNote.branch_name}
          branchCode={debitNote.branch_code}
          label="Branch"
        />

        <ErpDetailField icon={Receipt} label="Source Supplier Bill">
          {debitNote.supplier_bill_id ? (
            <Link
              href={`/purchasing/bills/${debitNote.supplier_bill_id}`}
              className="inline-flex items-center gap-1 font-mono text-[13px] font-medium text-accent transition hover:underline"
            >
              <span>{debitNote.bill_number ?? debitNote.supplier_bill_id}</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : (
            <span className="text-muted">Standalone Supplier Credit</span>
          )}
        </ErpDetailField>

        <ErpDetailField icon={PackageCheck} label="Goods Received Note">
          {debitNote.goods_received_note_id ? (
            <Link
              href={`/purchasing/grn/${debitNote.goods_received_note_id}`}
              className="inline-flex items-center gap-1 font-mono text-[13px] font-medium text-accent transition hover:underline"
            >
              <span>
                {debitNote.grn_number ?? debitNote.goods_received_note_id}
              </span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : (
            <span className="text-muted">None linked</span>
          )}
        </ErpDetailField>

        <ErpDetailField icon={RotateCcw} label="Return Handling">
          <div className="flex flex-wrap items-center gap-2">
            <span>{formatReturnTypeLabel(debitNote.return_type)}</span>
            {isPhysicalReturn ? (
              <ErpStatusBadge
                tone={debitNote.return_dispatched_at ? "mint" : "warning"}
                shape="pill"
              >
                {debitNote.return_dispatched_at
                  ? "Return Dispatched"
                  : "Awaiting Dispatch"}
              </ErpStatusBadge>
            ) : null}
          </div>
        </ErpDetailField>

        <ErpDetailField
          icon={FileText}
          label="Debit / Return Reason"
          fullWidth
          muted={!debitNote.reason?.trim()}
        >
          <p className="max-w-[70ch] text-[13.5px] leading-relaxed">
            {debitNote.reason?.trim() || "Not specified"}
          </p>
        </ErpDetailField>
      </ErpDetailFieldGrid>
    </section>
  );
}
