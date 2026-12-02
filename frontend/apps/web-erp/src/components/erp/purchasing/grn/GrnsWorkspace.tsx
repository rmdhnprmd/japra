"use client";

import type { GoodsReceivedNoteDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpListFilter, type StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  fetchGrns,
  reverseGrn,
} from "@/lib/workspace/workspaceClient";
import { GrnReverseModal } from "./GrnReverseModal";
import { GrnsTable } from "./GrnsTable";
import { PurchasingSubNav } from "../PurchasingSubNav";

type GrnStatusFilter = "ALL" | "POSTED" | "REVERSED";

const GRN_STATUS_LABELS: ReadonlyArray<StatusLabelOption<GrnStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "POSTED", label: "Posted" },
  { key: "REVERSED", label: "Reversed" },
];

const REDIRECT_KEYS = ["created"] as const;
const resolveCleanHref = () => "/purchasing/grn";
const buildRedirectBanner = createCreatedRedirectBannerBuilder(
  (created) => `GRN ${created} recorded — PSAK 202 Moving Average stock and GL journal updated.`,
);

function matchesGrnSearch(grn: GoodsReceivedNoteDto, query: string): boolean {
  if (grn.grn_number.toLowerCase().includes(query)) return true;
  if ((grn.po_number ?? "").toLowerCase().includes(query)) return true;
  if ((grn.supplier_name ?? "").toLowerCase().includes(query)) return true;
  if ((grn.vendor_delivery_no ?? "").toLowerCase().includes(query)) return true;
  return grn.lines.some(
    (line) =>
      (line.sku ?? "").toLowerCase().includes(query) ||
      (line.product_name ?? "").toLowerCase().includes(query),
  );
}

function GrnsWorkspaceContent() {
  const { context, branchParam, feedback, mutation, redirectBanner } =
    useErpWorkspaceWithRedirect({
      mutation: { errorTarget: "local" },
      redirect: {
        buildBanner: buildRedirectBanner,
        keysToStrip: REDIRECT_KEYS,
        resolveCleanHref,
      },
    });
  const { handleApiError } = feedback;
  const {
    submitting,
    errorMessage: modalError,
    setErrorMessage: setModalError,
    runMutation,
  } = mutation;

  const reverseTarget = useOverlayTarget<GoodsReceivedNoteDto>();
  const [grns, setGrns] = useState<GoodsReceivedNoteDto[]>([]);

  const filter = useErpListFilter(grns, GRN_STATUS_LABELS, matchesGrnSearch);

  const canMutate = canOperationalMutate(
    context,
    "purchasing.receive_grn",
    "inventory.receive_stock",
  );

  const loadGrns = useCallback(
    async (isCurrent: () => boolean) => {
      const grnRes = await fetchGrns(branchParam);
      if (!isCurrent()) return;
      if (grnRes.ok && grnRes.data) setGrns(grnRes.data.data);
      else handleApiError(grnRes.data, "Failed to load GRN records.");
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadGrns);

  async function handleReverse(grnId: string, reason: string): Promise<boolean> {
    return runMutation(() => reverseGrn(grnId, { reason }), {
      errorFallback: "Failed to reverse GRN.",
      onSuccess: async (res) => {
        const grnNumber = res.data?.data.grn_number ?? reverseTarget.target?.grn_number ?? "GRN";
        const jeNo = res.data?.reversal_journal_number;
        reverseTarget.close();
        feedback.setNotice(
          jeNo
            ? `${grnNumber} reversed (reversal journal ${jeNo} posted; stock and remaining PO quantities updated).`
            : `${grnNumber} reversed.`,
        );
        await reload();
      },
    });
  }

  return (
    <ErpListWorkspaceShell<GrnStatusFilter>
      title="Goods Received Notes (GRN)"
      description="Physical intake against APPROVED Purchase Orders with Anti-Self-GRN SoD and Over-Received protection."
      search={{
        id: "grn-search",
        name: "grn_search",
        ariaLabel: "Filter GRN by number, PO, supplier, or delivery note",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter GRN / PO / Delivery Note...",
      }}
      createAction={{
        href: "/purchasing/grn/create",
        label: "Record GRN",
        visible: canMutate,
      }}
      subNav={<PurchasingSubNav />}
      tabs={{
        ariaLabel: "Filter GRN by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={loading}
      loadingMessage="Loading GRNs..."
      overlays={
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
      }
    >
      <GrnsTable
        grns={filter.filteredItems}
        isFiltered={filter.isFiltered}
        canMutate={canMutate}
        submitting={submitting}
        onReverseGrn={(grn) => {
          setModalError(null);
          reverseTarget.openWith(grn);
        }}
      />
    </ErpListWorkspaceShell>
  );
}

export function GrnsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading GRNs...">
      <GrnsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
