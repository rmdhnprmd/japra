"use client";

import type { CreditNoteDto } from "@japra/api-contract";
import { ErpButton, ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";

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
    <ErpFormSectionCard
      title="Approved Sales Returns Awaiting Warehouse Receipt"
      headerBorder={false}
    >
      <div className="mt-3.5 space-y-2">
        {notes.map((cn) => (
          <div
            key={cn.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg/60 px-3.5 py-2.5 text-xs"
          >
            <div>
              <span className="font-mono font-semibold text-accent">{cn.cn_number}</span> ·{" "}
              {cn.customer_name} · Invoice {cn.invoice_number}
            </div>
            <ErpButton
              type="button"
              variant="primary"
              size="sm"
              rounded="lg"
              disabled={submitting}
              onClick={() => void onReceiveReturn(cn.id)}
            >
              Confirm Return Stock Receipt
            </ErpButton>
          </div>
        ))}
      </div>
    </ErpFormSectionCard>
  );
}
