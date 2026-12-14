"use client";

import type {
  ApPaymentContextOpenBillDto,
  ApPaymentContextOrderDto,
} from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { FileText, Receipt, RotateCcw, Sparkles } from "lucide-react";
import Link from "next/link";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpAffixedInput, ErpButton, ErpCheckbox } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatDateId } from "@/lib/workspace/formatters";
import { ApPaymentDepositPanel } from "./ApPaymentDepositPanel";
import type { ApPaymentCreateMode } from "./apPaymentUtils";

interface ApPaymentAllocationSectionProps {
  idPrefix: string;
  mode: ApPaymentCreateMode;
  onSwitchToDeposit: () => void;
  effectiveBranchId: string;
  supplierId: string;
  loadingContext: boolean;
  openBills: ApPaymentContextOpenBillDto[];
  activeOrders: ApPaymentContextOrderDto[];
  purchaseOrderId: string;
  onPurchaseOrderChange: (poId: string) => void;
  allocationsMap: Record<string, string>;
  paidAmount: number;
  allocatedTotal: number;
  unallocatedAmount: number;
  allocationExceedsPayment: boolean;
  onToggleBill: (bill: ApPaymentContextOpenBillDto, checked: boolean) => void;
  onSetBillAmount: (billId: string, raw: string) => void;
  onFillBillFull: (bill: ApPaymentContextOpenBillDto) => void;
  onAutoAllocateFifo: () => void;
  onClearAllocations: () => void;
  disabled?: boolean;
}

export function ApPaymentAllocationSection(props: ApPaymentAllocationSectionProps) {
  const {
    idPrefix, mode, onSwitchToDeposit, effectiveBranchId, supplierId, loadingContext,
    openBills, activeOrders, purchaseOrderId, onPurchaseOrderChange, allocationsMap,
    paidAmount, allocatedTotal, unallocatedAmount, allocationExceedsPayment,
    onToggleBill, onSetBillAmount, onFillBillFull, onAutoAllocateFifo, onClearAllocations, disabled = false,
  } = props;

  if (mode === "deposit") {
    return (
      <ApPaymentDepositPanel
        idPrefix={idPrefix}
        supplierId={supplierId}
        loadingContext={loadingContext}
        activeOrders={activeOrders}
        purchaseOrderId={purchaseOrderId}
        onPurchaseOrderChange={onPurchaseOrderChange}
        disabled={disabled}
      />
    );
  }

  const isMatched = paidAmount > 0 && !allocationExceedsPayment && Math.abs(paidAmount - allocatedTotal) <= 0.0001;

  return (
    <ErpSplitFormSection
      title="Allocate Across Open Supplier Bills"
      description="Select one or more approved open bills and enter the disbursed amount per bill."
      actions={
        openBills.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {allocatedTotal > 0 ? (
              <ErpButton type="button" variant="ghost" size="sm" onClick={onClearAllocations} disabled={disabled} className="gap-1.5">
                <RotateCcw className="size-3.5" aria-hidden />
                <span>Clear</span>
              </ErpButton>
            ) : null}
            {paidAmount > 0 ? (
              <ErpButton type="button" variant="secondary" size="sm" onClick={onAutoAllocateFifo} disabled={disabled} className="gap-1.5">
                <Sparkles className="size-3.5 text-accent" aria-hidden />
                <span>Auto-Allocate FIFO</span>
              </ErpButton>
            ) : null}
          </div>
        ) : undefined
      }
    >
      {!supplierId || !effectiveBranchId ? (
        <ErpEmptyState icon={FileText} title="Select branch and supplier" description="Choose a branch and supplier above to load open AP bills." className="py-10" />
      ) : loadingContext ? (
        <ErpStatusBox message="Loading open Supplier Bills..." />
      ) : openBills.length === 0 ? (
        <ErpEmptyState
          icon={Receipt}
          title="No open AP bills in this branch"
          description="No approved unpaid bills found in this branch. Switch to Supplier Deposit (DP) mode to record a PO advance into 1125."
          className="py-10"
          actions={
            <ErpButton type="button" variant="secondary" size="sm" onClick={onSwitchToDeposit} disabled={disabled}>
              Switch to Supplier Deposit (DP)
            </ErpButton>
          }
        />
      ) : (
        <div className="space-y-4">
          {paidAmount > 0 ? (
            <div className="space-y-2 rounded-xl border border-line bg-bg/45 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                <span className="text-muted">
                  Allocated <span className="font-mono font-semibold text-ink tabular-nums">{formatIdr(allocatedTotal)}</span>{" "}
                  of <span className="font-mono font-medium text-ink tabular-nums">{formatIdr(paidAmount)}</span>
                </span>
                <span className={cn("font-mono text-[11px] font-medium tabular-nums", allocationExceedsPayment ? "text-danger-ink" : isMatched ? "text-[var(--tint-ink-mint)]" : "text-warning-ink")}>
                  {allocationExceedsPayment ? `Over by ${formatIdr(allocatedTotal - paidAmount)}` : isMatched ? "100% matched" : `${formatIdr(unallocatedAmount)} unallocated (1125)`}
                </span>
              </div>
              <ErpProgressBar value={allocatedTotal} max={paidAmount} height="xs" trackTone="surface" tone={allocationExceedsPayment ? "danger" : isMatched ? "positive" : "accent"} />
            </div>
          ) : null}

          <ErpTableShell
            pagination={null}
            className="rounded-xl border-line/80"
            head={
              <tr>
                <th className="w-10 px-3 py-2.5" />
                <th className="px-3 py-2.5">Supplier Bill</th>
                <th className="px-3 py-2.5">Due Date</th>
                <th className="px-3 py-2.5 text-right">Open AP</th>
                <th className="px-3 py-2.5 text-right">Allocate Amount</th>
                <th className="w-16 px-3 py-2.5 text-right" />
              </tr>
            }
          >
            {openBills.map((bill) => {
              const rawVal = allocationsMap[bill.id] ?? "";
              const numVal = Number(rawVal) || 0;
              const checked = numVal > 0;
              const exceeds = numVal > bill.remaining_balance + 0.0001;
              return (
                <tr key={bill.id} className={cn("transition-colors hover:bg-surface-2/30", checked && "bg-accent/[0.03]")}>
                  <td className="px-3 py-2.5">
                    <ErpCheckbox aria-label={`Select bill ${bill.bill_number}`} checked={checked} disabled={disabled} onChange={(e) => onToggleBill(bill, e.target.checked)} />
                  </td>
                  <td className="px-3 py-2.5">
                    <Link href={`/purchasing/bills/${bill.id}`} target="_blank" className="font-mono font-semibold text-accent hover:underline">
                      {bill.bill_number}
                    </Link>
                    {bill.po_number ? <p className="mt-0.5 font-mono text-[11px] text-muted">{bill.po_number}</p> : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-muted tabular-nums">{formatDateId(bill.due_date)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-ink tabular-nums">{formatIdr(bill.remaining_balance)}</td>
                  <td className="w-44 px-3 py-2">
                    <ErpAffixedInput
                      prefix="Rp"
                      type="number"
                      step="any"
                      min="0"
                      max={bill.remaining_balance}
                      value={rawVal}
                      disabled={disabled}
                      placeholder="0"
                      aria-label={`Allocate amount for ${bill.bill_number}`}
                      containerClassName={cn("h-8", exceeds && "border-danger")}
                      className={cn("text-xs", exceeds && "text-danger")}
                      onChange={(e) => onSetBillAmount(bill.id, e.target.value)}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    <ErpButton type="button" variant="surface" size="xs" disabled={disabled} onClick={() => onFillBillFull(bill)} className="font-medium">
                      Full
                    </ErpButton>
                  </td>
                </tr>
              );
            })}
          </ErpTableShell>
        </div>
      )}
    </ErpSplitFormSection>
  );
}
