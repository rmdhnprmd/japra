"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpListFilter, type StatusLabelOption } from "@/components/erp/shared/hooks/useErpListFilter";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  dispatchBranchTransfer,
  fetchBranchTransfers,
  receiveBranchTransfer,
} from "@/lib/workspace/workspaceClient";

export type TransferStatusFilter =
  | "ALL"
  | "PENDING_APPROVAL"
  | "DRAFT"
  | "IN_TRANSIT"
  | "RECEIVED"
  | "RESOLVED"
  | "EXCEPTION";

const TRANSFER_STATUS_TABS: ReadonlyArray<StatusLabelOption<TransferStatusFilter>> = [
  { key: "ALL", label: "All" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "DRAFT", label: "Draft" },
  { key: "IN_TRANSIT", label: "In Transit" },
  { key: "RECEIVED", label: "Received" },
  { key: "RESOLVED", label: "Resolved" },
  { key: "EXCEPTION", label: "Shortage / Excess" },
];

const REDIRECT_KEYS = ["created"] as const;
const resolveCleanHref = () => "/inventory/transfers";
const buildRedirectBanner = createCreatedRedirectBannerBuilder(
  (created) => `Branch Transfer ${created} created.`,
);

function matchesTransferStatusFilter(
  transfer: BranchTransferDto,
  filter: TransferStatusFilter,
): boolean {
  switch (filter) {
    case "ALL":
      return true;
    case "EXCEPTION":
      return transfer.status === "SHORTAGE_ESCALATED" || transfer.status === "OVER_RECEIVED";
    default:
      return transfer.status === filter;
  }
}

function matchesTransferSearch(t: BranchTransferDto, query: string): boolean {
  if (t.transfer_number.toLowerCase().includes(query)) return true;
  if (t.transfer_scope.toLowerCase().includes(query)) return true;
  if ((t.origin_branch_name ?? "").toLowerCase().includes(query)) return true;
  if ((t.destination_branch_name ?? "").toLowerCase().includes(query)) return true;
  if ((t.notes ?? "").toLowerCase().includes(query)) return true;
  return t.lines.some(
    (line) =>
      (line.sku ?? "").toLowerCase().includes(query) ||
      (line.product_name ?? "").toLowerCase().includes(query),
  );
}

export function useTransfersWorkspace() {
  const {
    context,
    branchParam,
    feedback,
    submitting,
    runMutation,
    redirectBanner,
    clearRedirectBanner,
  } = useErpWorkspaceWithRedirect({
    redirect: {
      buildBanner: buildRedirectBanner,
      keysToStrip: REDIRECT_KEYS,
      resolveCleanHref,
    },
  });
  const { handleApiError } = feedback;

  const [transfers, setTransfers] = useState<BranchTransferDto[]>([]);

  const filter = useErpListFilter(transfers, TRANSFER_STATUS_TABS, matchesTransferSearch, {
    matchesStatus: matchesTransferStatusFilter,
  });

  const canMutate = canOperationalMutate(context, "inventory.branch_transfer");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const trfRes = await fetchBranchTransfers(branchParam);
      if (!isCurrent()) return;
      if (trfRes.ok && trfRes.data) {
        setTransfers(trfRes.data.data);
      } else {
        handleApiError(trfRes.data, "Failed to load branch transfers.");
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleDispatch(transferId: string) {
    clearRedirectBanner();
    await runMutation(() => dispatchBranchTransfer(transferId), {
      errorFallback: "Failed to dispatch transfer.",
      successNotice: "Transfer dispatched and Due From clearing GL posted.",
      onSuccess: () => reload(),
    });
  }

  async function handleReceive(
    transferId: string,
    payload: Parameters<typeof receiveBranchTransfer>[1],
  ): Promise<boolean> {
    clearRedirectBanner();
    return runMutation(() => receiveBranchTransfer(transferId, payload), {
      errorFallback: "Failed to receive transfer.",
      successNotice: "Transfer received and Due To clearing GL posted.",
      onSuccess: () => reload(),
    });
  }

  return {
    feedback,
    redirectBanner,
    clearRedirectBanner,
    filter,
    loading,
    submitting,
    canMutate,
    currentUserId: context?.user.id ?? null,
    currentBranchId: context?.user.branch_id ?? null,
    isTenantAdmin: Boolean(context?.user.is_tenant_admin),
    handleDispatch,
    handleReceive,
  };
}
