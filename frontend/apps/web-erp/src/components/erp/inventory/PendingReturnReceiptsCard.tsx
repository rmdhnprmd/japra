import type { CreditNoteDto } from "@japra/api-contract";

interface PendingReturnReceiptsCardProps {
  notes: CreditNoteDto[];
  submitting: boolean;
  onReceiveReturn: (creditNoteId: string) => Promise<void>;
}

export function PendingReturnReceiptsCard({
  notes,
  submitting,
  onReceiveReturn,
}: PendingReturnReceiptsCardProps) {
  if (notes.length === 0) return null;

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <h3 className="text-sm font-semibold text-ink">
        Approved Sales Returns Awaiting Warehouse Receipt
      </h3>
      <div className="mt-3 space-y-2">
        {notes.map((cn) => (
          <div
            key={cn.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg/60 px-3 py-2 text-xs"
          >
            <div>
              <span className="font-mono font-semibold text-accent">{cn.cn_number}</span> ·{" "}
              {cn.customer_name} · Invoice {cn.invoice_number}
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void onReceiveReturn(cn.id)}
              className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-50"
            >
              Confirm Return Stock Receipt
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
