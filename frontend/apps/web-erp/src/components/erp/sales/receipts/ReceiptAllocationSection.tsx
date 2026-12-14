"use client";

import type {
  CustomerReceiptContextOpenInvoiceDto,
  CustomerReceiptContextOrderDto,
} from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { FileText, Landmark, Receipt, RotateCcw, Sparkles } from "lucide-react";
import Link from "next/link";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpAffixedInput,
  ErpButton,
  ErpCheckbox,
  ErpFormField,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatDateId } from "@/lib/workspace/formatters";
import type { ReceiptCreateMode } from "./receiptFormUtils";

interface ReceiptAllocationSectionProps {
  idPrefix: string;
  mode: ReceiptCreateMode;
  onSwitchToDeposit: () => void;
  effectiveBranchId: string;
  customerId: string;
  loadingContext: boolean;
  openInvoices: CustomerReceiptContextOpenInvoiceDto[];
  activeOrders: CustomerReceiptContextOrderDto[];
  salesOrderId: string;
  onSalesOrderChange: (salesOrderId: string) => void;
  allocationsMap: Record<string, string>;
  receivedAmount: number;
  allocatedTotal: number;
  unallocatedAmount: number;
  allocationExceedsReceipt: boolean;
  onToggleInvoice: (
    invoice: CustomerReceiptContextOpenInvoiceDto,
    checked: boolean,
  ) => void;
  onSetInvoiceAmount: (invoiceId: string, raw: string) => void;
  onFillInvoiceFull: (invoice: CustomerReceiptContextOpenInvoiceDto) => void;
  onAutoAllocateFifo: () => void;
  onClearAllocations: () => void;
  disabled?: boolean;
}

/**
 * Mode-aware second section of `/sales/receipts/create`:
 * - Deposit mode: optional Sales Order linkage + Liability 2115 accounting note.
 * - Settlement mode: open AR invoice table with FIFO allocation & progress meter.
 */
export function ReceiptAllocationSection({
  idPrefix,
  mode,
  onSwitchToDeposit,
  effectiveBranchId,
  customerId,
  loadingContext,
  openInvoices,
  activeOrders,
  salesOrderId,
  onSalesOrderChange,
  allocationsMap,
  receivedAmount,
  allocatedTotal,
  unallocatedAmount,
  allocationExceedsReceipt,
  onToggleInvoice,
  onSetInvoiceAmount,
  onFillInvoiceFull,
  onAutoAllocateFifo,
  onClearAllocations,
  disabled = false,
}: ReceiptAllocationSectionProps) {
  if (mode === "deposit") {
    return (
      <ErpSplitFormSection
        title="Customer Deposit / Advance Allocation (2115)"
        description="Funds enter Customer Credit Liability (2115) immediately and can be applied onto invoices later via Apply Credit."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <ErpFormField
            htmlFor={`${idPrefix}-sales-order`}
            label="Link to Sales Order (Optional)"
            hint="Tagging a Sales Order makes the deposit easy to trace on the Customer Credit Ledger."
            className="sm:col-span-2"
          >
            <ErpSelect
              id={`${idPrefix}-sales-order`}
              value={salesOrderId}
              onChange={(e) => onSalesOrderChange(e.target.value)}
              disabled={disabled || !customerId || loadingContext}
              noMargin
              className={ERP_SPLIT_INPUT_CLASS}
            >
              <option value="">
                Unlinked Customer Advance (General 2115 Credit)
              </option>
              {activeOrders.map((so) => (
                <option key={so.id} value={so.id}>
                  {so.so_number} · {so.status} · {formatIdr(so.total_amount)}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        </div>

        <div className="mt-5 border-t border-line/70 pt-4">
          <ErpGovernanceNote
            icon={Landmark}
            tone="accent"
            title="Liability 2115 Accounting"
          >
            Posting this deposit records{" "}
            <span className="font-mono font-semibold text-ink">
              DR Cash/Bank
            </span>{" "}
            and{" "}
            <span className="font-mono font-semibold text-ink">
              CR 2115 Customer Liability
            </span>{" "}
            without touching any invoice AR yet. Once an invoice is issued,
            apply this deposit directly from the Invoice or Customer page.
          </ErpGovernanceNote>
        </div>
      </ErpSplitFormSection>
    );
  }

  const hasAnyAllocation = allocatedTotal > 0;
  const isFullyMatched =
    receivedAmount > 0 &&
    !allocationExceedsReceipt &&
    Math.abs(receivedAmount - allocatedTotal) <= 0.0001;

  return (
    <ErpSplitFormSection
      title="Allocate Across Open Sales Invoices"
      description="Select one or more open invoices and enter the amount paid toward each. Leave an amount smaller than the transfer only if intentionally recording a 2115 credit surplus."
      actions={
        openInvoices.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {hasAnyAllocation ? (
              <ErpButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClearAllocations}
                disabled={disabled}
                className="gap-1.5"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                <span>Clear</span>
              </ErpButton>
            ) : null}
            {receivedAmount > 0 ? (
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={onAutoAllocateFifo}
                disabled={disabled}
                className="gap-1.5"
              >
                <Sparkles className="size-3.5 text-accent" aria-hidden />
                <span>Auto-Allocate FIFO</span>
              </ErpButton>
            ) : null}
          </div>
        ) : undefined
      }
    >
      {!customerId || !effectiveBranchId ? (
        <ErpEmptyState
          icon={FileText}
          title="Select branch and customer"
          description="Choose a branch and customer above to load open AR invoices eligible for settlement."
          className="py-10"
        />
      ) : loadingContext ? (
        <ErpStatusBox message="Loading open Sales Invoices..." />
      ) : openInvoices.length === 0 ? (
        <ErpEmptyState
          icon={Receipt}
          title="No open AR invoices in this branch"
          description="This customer currently has no unpaid invoices in the selected branch. Switch to Customer Deposit (DP) mode to record an advance into Liability 2115."
          className="py-10"
          actions={
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={onSwitchToDeposit}
              disabled={disabled}
            >
              Switch to Customer Deposit (DP)
            </ErpButton>
          }
        />
      ) : (
        <div className="space-y-4">
          {receivedAmount > 0 ? (
            <div className="space-y-2 rounded-xl border border-line bg-bg/45 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                <span className="text-muted">
                  Allocated{" "}
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {formatIdr(allocatedTotal)}
                  </span>{" "}
                  of{" "}
                  <span className="font-mono font-medium text-ink tabular-nums">
                    {formatIdr(receivedAmount)}
                  </span>
                </span>
                <span
                  className={cn(
                    "font-mono text-[11px] font-medium tabular-nums",
                    allocationExceedsReceipt
                      ? "text-danger-ink"
                      : isFullyMatched
                        ? "text-[var(--tint-ink-mint)]"
                        : "text-warning-ink",
                  )}
                >
                  {allocationExceedsReceipt
                    ? `Over by ${formatIdr(allocatedTotal - receivedAmount)}`
                    : isFullyMatched
                      ? "100% matched"
                      : `${formatIdr(unallocatedAmount)} unallocated (2115)`}
                </span>
              </div>
              <ErpProgressBar
                value={allocatedTotal}
                max={receivedAmount}
                height="xs"
                trackTone="surface"
                tone={
                  allocationExceedsReceipt
                    ? "danger"
                    : isFullyMatched
                      ? "positive"
                      : "accent"
                }
              />
            </div>
          ) : null}

          <ErpTableShell
            pagination={null}
            className="rounded-xl border-line/80"
            head={
              <tr>
                <th className="w-10 px-3 py-2.5" />
                <th className="px-3 py-2.5">Invoice</th>
                <th className="px-3 py-2.5">Due Date</th>
                <th className="px-3 py-2.5 text-right">Open AR</th>
                <th className="px-3 py-2.5 text-right">Allocate Amount</th>
                <th className="w-16 px-3 py-2.5 text-right" />
              </tr>
            }
          >
            {openInvoices.map((inv) => {
              const currentVal = allocationsMap[inv.id] ?? "";
              const numericVal = Number(currentVal) || 0;
              const checked = numericVal > 0;
              const exceedsInv = numericVal > inv.remaining_balance + 0.0001;

              return (
                <tr
                  key={inv.id}
                  className={cn(
                    "transition-colors hover:bg-surface-2/30",
                    checked && "bg-accent/[0.03]",
                  )}
                >
                  <td className="px-3 py-2.5">
                    <ErpCheckbox
                      aria-label={`Select invoice ${inv.invoice_number}`}
                      checked={checked}
                      disabled={disabled}
                      onChange={(e) => onToggleInvoice(inv, e.target.checked)}
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <Link
                      href={`/sales/invoices/${inv.id}`}
                      target="_blank"
                      className="font-mono font-semibold text-accent hover:underline"
                    >
                      {inv.invoice_number}
                    </Link>
                    {inv.so_number ? (
                      <p className="mt-0.5 font-mono text-[11px] text-muted">
                        {inv.so_number}
                      </p>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-muted tabular-nums">
                    {formatDateId(inv.due_date)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-ink tabular-nums">
                    {formatIdr(inv.remaining_balance)}
                  </td>
                  <td className="w-44 px-3 py-2">
                    <ErpAffixedInput
                      prefix="Rp"
                      type="number"
                      step="any"
                      min="0"
                      max={inv.remaining_balance}
                      value={currentVal}
                      disabled={disabled}
                      placeholder="0"
                      aria-label={`Allocate amount for ${inv.invoice_number}`}
                      containerClassName={cn(
                        "h-8",
                        exceedsInv && "border-danger",
                      )}
                      className={cn("text-xs", exceedsInv && "text-danger")}
                      onChange={(e) =>
                        onSetInvoiceAmount(inv.id, e.target.value)
                      }
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    <ErpButton
                      type="button"
                      variant="surface"
                      size="xs"
                      disabled={disabled}
                      onClick={() => onFillInvoiceFull(inv)}
                      className="font-medium"
                    >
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
