"use client";

import type { PurchaseRfqDetailDto } from "@japra/api-contract";
import { Award, CalendarClock, FileText, UserRound } from "lucide-react";
import Link from "next/link";
import {
  PurchasingDetailBranchField,
  PurchasingDetailNotesBlock,
} from "@/components/erp/purchasing/shared/PurchasingDetailBlocks";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatDateId } from "@/lib/workspace/formatters";
import { RfqComparisonMatrix } from "./RfqComparisonMatrix";

export function RfqDetailSections({
  rfq,
  canMutate,
  onRecordQuoteForSupplier,
  onAwardSupplier,
}: {
  rfq: PurchaseRfqDetailDto;
  canMutate: boolean;
  onRecordQuoteForSupplier: (supplierId: string) => void;
  onAwardSupplier: (supplierId: string) => void;
}) {
  return (
    <>
      <section aria-label="RFQ overview" className="py-7 first:pt-0">
        {rfq.awarded_supplier_name ? (
          <ErpCallout tone="accent" size="md" className="mb-5 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="size-4 shrink-0" aria-hidden />
                <span>
                  Awarded to <strong>{rfq.awarded_supplier_name}</strong>
                  {rfq.award_reason ? ` — ${rfq.award_reason}` : ""}
                </span>
              </div>
              {rfq.awarded_purchase_order_id && rfq.awarded_po_number ? (
                <Link
                  href={`/purchasing/orders/${rfq.awarded_purchase_order_id}`}
                  className="font-mono font-semibold underline"
                >
                  Open {rfq.awarded_po_number}
                </Link>
              ) : null}
            </div>
          </ErpCallout>
        ) : null}

        <ErpDetailFieldGrid>
          <PurchasingDetailBranchField
            branchName={rfq.branch_name}
            branchCode={rfq.branch_code}
            label="Receiving Branch"
          />

          <ErpDetailField
            icon={CalendarClock}
            label="Submission Deadline"
            mono={Boolean(rfq.submission_deadline)}
            muted={!rfq.submission_deadline}
          >
            {rfq.submission_deadline
              ? formatDateId(rfq.submission_deadline)
              : "No fixed deadline"}
          </ErpDetailField>

          <ErpDetailField
            icon={FileText}
            label="Origin Requisition"
            mono={Boolean(rfq.pr_number)}
            muted={!rfq.pr_number}
          >
            {rfq.purchase_requisition_id && rfq.pr_number ? (
              <Link
                href={`/purchasing/requisitions/${rfq.purchase_requisition_id}`}
                className="text-accent hover:underline"
              >
                {rfq.pr_number}
              </Link>
            ) : (
              "Standalone RFQ"
            )}
          </ErpDetailField>

          <ErpDetailField icon={UserRound} label="Created By">
            {rfq.created_by_name ?? "Staff"}
          </ErpDetailField>
        </ErpDetailFieldGrid>

        <PurchasingDetailNotesBlock title="Tender Instructions" notes={rfq.notes} />
      </section>

      <RfqComparisonMatrix
        rfq={rfq}
        canMutate={canMutate}
        onRecordQuoteForSupplier={onRecordQuoteForSupplier}
        onAwardSupplier={onAwardSupplier}
      />
    </>
  );
}
