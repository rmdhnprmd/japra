"use client";

import type { CustomerReceiptContextOpenInvoiceDto } from "@japra/api-contract";
import {
  useCallback,
  useMemo,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  computeFifoAllocations,
  computeReceiptAllocationSummary,
  type ReceiptCreateMode,
} from "./receiptFormUtils";

interface UseReceiptAllocationsParams {
  mode: ReceiptCreateMode;
  receivedAmount: number;
  pphWithheldAmount?: number;
  openInvoices: CustomerReceiptContextOpenInvoiceDto[];
  allocationsMap: Record<string, string>;
  setAllocationsMap: Dispatch<SetStateAction<Record<string, string>>>;
}

export function useReceiptAllocations({
  mode,
  receivedAmount,
  pphWithheldAmount = 0,
  openInvoices,
  allocationsMap,
  setAllocationsMap,
}: UseReceiptAllocationsParams) {
  const summary = useMemo(
    () =>
      computeReceiptAllocationSummary(
        mode,
        receivedAmount,
        openInvoices,
        allocationsMap,
        pphWithheldAmount,
      ),
    [mode, receivedAmount, pphWithheldAmount, openInvoices, allocationsMap],
  );

  const toggleInvoiceAllocation = useCallback(
    (inv: CustomerReceiptContextOpenInvoiceDto, checked: boolean) => {
      setAllocationsMap((prev) => {
        const next = { ...prev };
        if (!checked) {
          delete next[inv.id];
          return next;
        }
        const remainingBudget = Math.max(
          0,
          receivedAmount - summary.allocatedTotal,
        );
        const suggested =
          receivedAmount > 0
            ? Math.min(
                inv.remaining_balance,
                remainingBudget > 0 ? remainingBudget : inv.remaining_balance,
              )
            : inv.remaining_balance;
        next[inv.id] = String(Math.round(suggested * 100) / 100);
        return next;
      });
    },
    [receivedAmount, summary.allocatedTotal, setAllocationsMap],
  );

  const setInvoiceAllocation = useCallback(
    (invoiceId: string, raw: string) => {
      setAllocationsMap((prev) => ({ ...prev, [invoiceId]: raw }));
    },
    [setAllocationsMap],
  );

  const fillInvoiceFull = useCallback(
    (inv: CustomerReceiptContextOpenInvoiceDto) => {
      setAllocationsMap((prev) => ({
        ...prev,
        [inv.id]: String(inv.remaining_balance),
      }));
    },
    [setAllocationsMap],
  );

  const autoAllocateFifo = useCallback(() => {
    setAllocationsMap(computeFifoAllocations(receivedAmount, openInvoices));
  }, [receivedAmount, openInvoices, setAllocationsMap]);

  return {
    summary,
    toggleInvoiceAllocation,
    setInvoiceAllocation,
    fillInvoiceFull,
    autoAllocateFifo,
  };
}
