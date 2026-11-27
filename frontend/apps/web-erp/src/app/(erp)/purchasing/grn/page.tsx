"use client";

import type { GoodsReceivedNoteDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { GrnReverseModal } from "@/components/erp/purchasing/GrnReverseModal";
import { GrnsTable } from "@/components/erp/purchasing/GrnsTable";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { useOverlayTarget } from "@/components/erp/shared/ErpOverlay";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { ErpTabBar, type ErpButtonTabItem } from "@/components/erp/shared/ErpTabBar";
import { canOperationalMutate } from "@/components/erp/shared/erpPermissions";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  extractApiErrorMessage,
  fetchGrns,
  reverseGrn,
} from "@/lib/workspace/workspaceClient";

type GrnStatusFilter = "ALL" | "POSTED" | "REVERSED";

const GRN_STATUS_LABELS: Array<{ key: GrnStatusFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "POSTED", label: "Posted" },
  { key: "REVERSED", label: "Reversed" },
];

function buildRedirectNotice(searchParams: URLSearchParams): string | null {
  const created = searchParams.get("created");
  if (!created) return null;
  return `GRN ${created} recorded — PSAK 202 Moving Average stock and GL journal updated.`;
}

function PurchasingGrnContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [redirectNotice, setRedirectNotice] = useState(() => buildRedirectNotice(searchParams));
  const reverseTarget = useOverlayTarget<GoodsReceivedNoteDto>();
  const [grns, setGrns] = useState<GoodsReceivedNoteDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<GrnStatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const { handleApiError } = feedback;
  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = canOperationalMutate(
    context,
    "purchasing.receive_grn",
    "inventory.receive_stock",
  );

  useEffect(() => {
    if (searchParams.has("created")) {
      router.replace("/purchasing/grn", { scroll: false });
    }
  }, [router, searchParams]);

  const loadGrns = useCallback(async () => {
    const grnRes = await fetchGrns(branchParam);
    if (grnRes.ok && grnRes.data) setGrns(grnRes.data.data);
    else handleApiError(grnRes.data, "Failed to load GRN records.");
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    fetchGrns(branchParam).then((grnRes) => {
      if (!active) return;
      if (grnRes.ok && grnRes.data) setGrns(grnRes.data.data);
      else handleApiError(grnRes.data, "Failed to load GRN records.");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function handleReverse(grnId: string, reason: string): Promise<boolean> {
    feedback.clearFeedback();
    setRedirectNotice(null);
    setModalError(null);
    setSubmitting(true);
    const res = await reverseGrn(grnId, { reason });
    setSubmitting(false);
    if (!res.ok) {
      setModalError(extractApiErrorMessage(res.data, "Failed to reverse GRN."));
      return false;
    }
    const grnNumber = res.data?.data.grn_number ?? reverseTarget.target?.grn_number ?? "GRN";
    const jeNo = res.data?.reversal_journal_number;
    reverseTarget.close();
    feedback.setNotice(
      jeNo
        ? `${grnNumber} reversed (reversal journal ${jeNo} posted; stock and remaining PO quantities updated).`
        : `${grnNumber} reversed.`,
    );
    await loadGrns();
    return true;
  }

  const searchedGrns = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return grns;
    return grns.filter((grn) => {
      if (grn.grn_number.toLowerCase().includes(query)) return true;
      if ((grn.po_number ?? "").toLowerCase().includes(query)) return true;
      if ((grn.supplier_name ?? "").toLowerCase().includes(query)) return true;
      if ((grn.vendor_delivery_no ?? "").toLowerCase().includes(query)) return true;
      return grn.lines.some(
        (line) =>
          (line.sku ?? "").toLowerCase().includes(query) ||
          (line.product_name ?? "").toLowerCase().includes(query),
      );
    });
  }, [grns, search]);

  const statusTabs = useMemo<ErpButtonTabItem<GrnStatusFilter>[]>(() => {
    const counts = new Map<string, number>();
    for (const grn of searchedGrns) {
      counts.set(grn.status, (counts.get(grn.status) ?? 0) + 1);
    }

    return GRN_STATUS_LABELS.map((tab) => ({
      key: tab.key,
      label: tab.label,
      count: tab.key === "ALL" ? searchedGrns.length : (counts.get(tab.key) ?? 0),
    }));
  }, [searchedGrns]);

  const filteredGrns = useMemo(
    () =>
      statusFilter === "ALL"
        ? searchedGrns
        : searchedGrns.filter((grn) => grn.status === statusFilter),
    [searchedGrns, statusFilter],
  );

  const activeNotice = feedback.notice ?? redirectNotice;

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Purchasing · Warehouse Receiving"
        title="Goods Received Notes (GRN)"
        description="Physical intake against APPROVED Purchase Orders with Anti-Self-GRN SoD and Over-Received protection."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="grn-search"
              name="grn_search"
              aria-label="Filter GRN by number, PO, supplier, or delivery note"
              type="search"
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter GRN / PO / Delivery Note..."
              className="min-h-9 w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink sm:w-64"
            />
            {canMutate ? (
              <Link
                href="/purchasing/grn/create"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90"
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Record GRN</span>
              </Link>
            ) : null}
          </div>
        }
      />
      <PurchasingSubNav />
      <ErpTabBar<GrnStatusFilter>
        ariaLabel="Filter GRN by status"
        activeKey={statusFilter}
        onChange={setStatusFilter}
        items={statusTabs}
      />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={activeNotice}
      />
      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading GRNs...
        </div>
      ) : (
        <GrnsTable
          grns={filteredGrns}
          isFiltered={statusFilter !== "ALL" || Boolean(search.trim())}
          canMutate={canMutate}
          submitting={submitting}
          onReverseGrn={(grn) => {
            setModalError(null);
            reverseTarget.openWith(grn);
          }}
        />
      )}

      <GrnReverseModal
        open={reverseTarget.open}
        grn={reverseTarget.target}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          reverseTarget.close();
        }}
        onExited={reverseTarget.clear}
        onConfirm={handleReverse}
      />
    </div>
  );
}

export default function PurchasingGrnPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-grn" }}>
      <Suspense
        fallback={
          <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
            Loading GRNs...
          </div>
        }
      >
        <PurchasingGrnContent />
      </Suspense>
    </ErpRouteGuard>
  );
}
