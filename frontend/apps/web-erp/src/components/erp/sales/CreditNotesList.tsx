"use client";

import type { CreditNoteDto } from "@japra/api-contract";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatIdr } from "@/lib/workspace/formatters";

interface CreditNotesListProps {
  notes: CreditNoteDto[];
  canCreate: boolean;
  canPost: boolean;
  submitting: boolean;
  onSubmitCn: (cnId: string) => Promise<void>;
  onPostReversal: (cnId: string) => Promise<void>;
}

export function CreditNotesList({
  notes,
  canCreate,
  canPost,
  submitting,
  onSubmitCn,
  onPostReversal,
}: CreditNotesListProps) {
  if (notes.length === 0) {
    return <ErpStatusBox message="No Credit Notes found." />;
  }

  return (
    <div className="space-y-3">
      {notes.map((cn) => (
        <div key={cn.id} className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-semibold text-accent">{cn.cn_number}</p>
              <p className="text-xs font-medium text-ink">
                Invoice {cn.invoice_number} · {cn.customer_name} · {formatIdr(cn.total_amount)}
              </p>
              <p className="text-[11px] text-muted">
                Reason: {cn.reason} · Return Received: {cn.return_received_at ? "Yes" : "Pending"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                {cn.status}
              </span>
              {canCreate && cn.status === "DRAFT" ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void onSubmitCn(cn.id)}
                  className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink"
                >
                  Submit for Approval
                </button>
              ) : null}
              {canPost && cn.status === "APPROVED" ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void onPostReversal(cn.id)}
                  className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-bg"
                >
                  Post AR Reversal GL
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
