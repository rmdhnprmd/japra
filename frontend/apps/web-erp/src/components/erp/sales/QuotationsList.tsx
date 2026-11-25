"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatIdr } from "@/lib/workspace/formatters";

interface QuotationsListProps {
  quotations: SalesQuotationDto[];
  canMutate: boolean;
  submitting: boolean;
  onStatusTransition: (quotationId: string, status: "SENT" | "ACCEPTED" | "REJECTED") => Promise<void>;
  onConvert: (quotationId: string) => Promise<void>;
  onViewOrders: () => void;
}

export function QuotationsList({
  quotations,
  canMutate,
  submitting,
  onStatusTransition,
  onConvert,
  onViewOrders,
}: QuotationsListProps) {
  if (quotations.length === 0) {
    return <ErpStatusBox message="No Sales Quotations yet." />;
  }

  return (
    <div className="space-y-3">
      {quotations.map((sq) => (
        <div key={sq.id} className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-xs font-semibold text-accent">{sq.quotation_number}</p>
              <p className="text-xs font-medium text-ink">
                {sq.customer_name} · Valid until {sq.valid_until ?? "—"}
              </p>
              <p className="text-[11px] text-muted">
                {sq.branch_name} · {formatIdr(sq.total_amount)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                {sq.status}
              </span>
              {canMutate && sq.status === "DRAFT" ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void onStatusTransition(sq.id, "SENT")}
                  className="rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-ink"
                >
                  Mark Sent
                </button>
              ) : null}
              {canMutate && sq.status === "SENT" ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void onStatusTransition(sq.id, "ACCEPTED")}
                  className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink"
                >
                  Mark Accepted
                </button>
              ) : null}
              {canMutate && ["SENT", "ACCEPTED"].includes(sq.status) ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void onConvert(sq.id)}
                  className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-bg"
                >
                  Convert to SO
                </button>
              ) : null}
              {sq.status === "CONVERTED" ? (
                <button
                  type="button"
                  onClick={onViewOrders}
                  className="rounded-lg border border-line px-2.5 py-1 text-[11px] font-medium text-accent"
                >
                  View SO
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
