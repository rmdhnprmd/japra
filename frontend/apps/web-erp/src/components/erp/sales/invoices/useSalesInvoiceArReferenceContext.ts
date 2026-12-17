"use client";

import type {
  SalesInvoiceArRecentReferenceDto,
  SalesInvoiceArReferenceMatchDto,
} from "@japra/api-contract";
import { useEffect, useMemo, useState } from "react";
import { useDebouncedValue } from "@/components/erp/shared/hooks/useDebouncedValue";
import { fetchSalesInvoiceArReferenceContext } from "@/lib/workspace/workspaceClient";

export interface UseSalesInvoiceArReferenceContextResult {
  recentReferences: SalesInvoiceArRecentReferenceDto[];
  loadingRecent: boolean;
  matches: SalesInvoiceArReferenceMatchDto[];
  sameCustomerMatches: SalesInvoiceArReferenceMatchDto[];
  otherCustomerMatches: SalesInvoiceArReferenceMatchDto[];
  checkingReference: boolean;
  checkedReference: string;
}

/**
 * Loads recent AR transfer references for the invoice's customer (Smart Picker)
 * and checks typed transfer references for exact matches across the tenant (Soft Warning).
 */
export function useSalesInvoiceArReferenceContext(
  invoiceId: string | undefined,
  transferRef: string,
): UseSalesInvoiceArReferenceContextResult {
  const [recentState, setRecentState] = useState<{
    invoiceId: string;
    items: SalesInvoiceArRecentReferenceDto[];
  }>({ invoiceId: "", items: [] });

  const [matchState, setMatchState] = useState<{
    invoiceId: string;
    reference: string;
    items: SalesInvoiceArReferenceMatchDto[];
  }>({ invoiceId: "", reference: "", items: [] });

  // Load recent references for the same customer once per invoice
  useEffect(() => {
    if (!invoiceId) return;

    let cancelled = false;

    void fetchSalesInvoiceArReferenceContext(invoiceId, {
      include_recent: true,
    }).then((res) => {
      if (cancelled) return;
      setRecentState({
        invoiceId,
        items:
          res.ok && res.data?.data
            ? (res.data.data.recent_customer_references ?? [])
            : [],
      });
    });

    return () => {
      cancelled = true;
    };
  }, [invoiceId]);

  // Debounced live lookup of typed transfer reference
  const trimmedRef = transferRef.trim();
  const debouncedRef = useDebouncedValue(trimmedRef, 250);

  useEffect(() => {
    if (!invoiceId || debouncedRef.length < 2) return;

    let cancelled = false;

    void fetchSalesInvoiceArReferenceContext(invoiceId, {
      reference: debouncedRef,
      include_recent: false,
    }).then((res) => {
      if (cancelled) return;
      setMatchState({
        invoiceId,
        reference: debouncedRef,
        items:
          res.ok && res.data?.data
            ? (res.data.data.reference_matches ?? [])
            : [],
      });
    });

    return () => {
      cancelled = true;
    };
  }, [invoiceId, debouncedRef]);

  const recentReferences = useMemo(
    () => (invoiceId && recentState.invoiceId === invoiceId ? recentState.items : []),
    [invoiceId, recentState],
  );
  const loadingRecent = Boolean(invoiceId && recentState.invoiceId !== invoiceId);

  const isMatchFresh = Boolean(
    invoiceId &&
      trimmedRef.length >= 2 &&
      matchState.invoiceId === invoiceId &&
      matchState.reference === trimmedRef,
  );
  const matches = useMemo(
    () => (isMatchFresh ? matchState.items : []),
    [isMatchFresh, matchState.items],
  );
  const checkingReference = Boolean(
    invoiceId && trimmedRef.length >= 2 && !isMatchFresh,
  );
  const checkedReference = isMatchFresh ? matchState.reference : "";

  const sameCustomerMatches = useMemo(
    () => matches.filter((m) => m.same_customer),
    [matches],
  );
  const otherCustomerMatches = useMemo(
    () => matches.filter((m) => !m.same_customer),
    [matches],
  );

  return {
    recentReferences,
    loadingRecent,
    matches,
    sameCustomerMatches,
    otherCustomerMatches,
    checkingReference,
    checkedReference,
  };
}
