"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import { useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { formatSalesDraftItemsSummary } from "@/components/erp/sales/shared/SalesDraftEditBlocks";
import {
  areDraftSalesLinesEqual,
  serializeDraftQuotationLines,
  type DraftSalesLineState,
} from "@/components/erp/sales/shared/salesLineUtils";
import { useDraftSalesEdit } from "@/components/erp/sales/shared/useDraftSalesEdit";
import { formatIsoDateInTimezone } from "@/lib/workspace/formatters";
import { resolveScopeMeta } from "@/lib/workspace/nav/scopeMeta";

export interface UpdateDraftQuotationPayload {
  valid_until: string;
  notes: string | null;
  lines: ReturnType<typeof serializeDraftQuotationLines>;
}

function hasDraftQuotationChanges(
  quotation: SalesQuotationDto,
  validUntil: string,
  notes: string,
  lines: DraftSalesLineState[],
): boolean {
  const initialValidUntil = quotation.valid_until?.slice(0, 10) ?? "";
  const initialNotes = quotation.notes?.trim() ?? "";
  if (validUntil !== initialValidUntil) return true;
  if (notes.trim() !== initialNotes) return true;
  return !areDraftSalesLinesEqual(lines, quotation.lines ?? []);
}

interface UseQuotationEditModalStateParams {
  isOpen: boolean;
  quotation: SalesQuotationDto | null;
  errorMessage: string | null;
  onClose: () => void;
  onSave: (
    quotationId: string,
    payload: UpdateDraftQuotationPayload,
  ) => Promise<boolean>;
}

/**
 * Manages draft quotation edit modal state, dirty/validity checks, and submission.
 */
export function useQuotationEditModalState({
  isOpen,
  quotation,
  errorMessage,
  onClose,
  onSave,
}: UseQuotationEditModalStateParams) {
  const { context } = useWorkspaceContext();
  const scopeMeta = context ? resolveScopeMeta(context, quotation?.branch_id ?? "") : null;
  const minValidUntil = formatIsoDateInTimezone(new Date(), scopeMeta?.timezone);
  const timezoneAbbr = scopeMeta?.timezoneAbbr ?? "WIB";

  const [validUntil, setValidUntil] = useState("");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const edit = useDraftSalesEdit(
    isOpen ? (quotation?.id ?? null) : null,
    quotation?.branch_id,
    quotation?.lines ?? null,
  );

  const [prevQuotation, setPrevQuotation] = useState<SalesQuotationDto | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (quotation !== prevQuotation || isOpen !== prevOpen) {
    setPrevQuotation(quotation);
    setPrevOpen(isOpen);
    if (isOpen && quotation) {
      setValidUntil(quotation.valid_until?.slice(0, 10) ?? "");
      setNotes(quotation.notes ?? "");
      setLocalError(null);
    }
  }

  const canSubmit =
    Boolean(validUntil) &&
    edit.lines.length > 0 &&
    edit.lines.every((l) => Boolean(l.product_id) && Number(l.qty) > 0);

  const isDirty = quotation
    ? hasDraftQuotationChanges(quotation, validUntil, notes, edit.lines)
    : false;

  const itemsSummary = formatSalesDraftItemsSummary(
    edit.lines,
    edit.totals.totalQty,
  );

  const validUntilError =
    validUntil && validUntil < minValidUntil
      ? `Validity date must be on or after ${minValidUntil} (${timezoneAbbr}).`
      : undefined;

  function handleValidUntilChange(value: string) {
    setValidUntil(value);
    if (localError) setLocalError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!quotation || !isDirty) return;
    if (!validUntil) {
      setLocalError("Specify a validity date.");
      return;
    }
    if (validUntil < minValidUntil) {
      setLocalError(`Validity date must be on or after ${minValidUntil} (${timezoneAbbr}).`);
      return;
    }
    const lineError = edit.validateLines();
    if (lineError) {
      setLocalError(lineError);
      return;
    }
    setLocalError(null);

    const ok = await onSave(quotation.id, {
      valid_until: validUntil,
      notes: notes.trim() || null,
      lines: serializeDraftQuotationLines(edit.lines),
    });
    if (ok) {
      onClose();
    }
  }

  return {
    edit,
    validUntil,
    minValidUntil,
    timezoneAbbr,
    validUntilError,
    notes,
    setNotes,
    canSubmit,
    isDirty,
    itemsSummary,
    displayError: localError ?? errorMessage,
    handleValidUntilChange,
    handleSubmit,
  };
}
