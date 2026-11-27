"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { InventorySubNav } from "@/components/erp/inventory/InventorySubNav";
import { TransfersTable } from "@/components/erp/inventory/TransfersTable";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { ErpTabBar, type ErpButtonTabItem } from "@/components/erp/shared/ErpTabBar";
import { canOperationalMutate } from "@/components/erp/shared/erpPermissions";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  dispatchBranchTransfer,
  fetchBranchTransfers,
  receiveBranchTransfer,
} from "@/lib/workspace/workspaceClient";

type TransferStatusFilter =
  | "ALL"
  | "PENDING_APPROVAL"
  | "DRAFT"
  | "IN_TRANSIT"
  | "RECEIVED"
  | "RESOLVED"
  | "EXCEPTION";

const TRANSFER_STATUS_TABS: Array<{ key: TransferStatusFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "DRAFT", label: "Draft" },
  { key: "IN_TRANSIT", label: "In Transit" },
  { key: "RECEIVED", label: "Received" },
  { key: "RESOLVED", label: "Resolved" },
  { key: "EXCEPTION", label: "Shortage / Excess" },
];

function matchesTransferStatusFilter(status: string, filter: TransferStatusFilter): boolean {
  switch (filter) {
    case "ALL":
      return true;
    case "EXCEPTION":
      return status === "SHORTAGE_ESCALATED" || status === "OVER_RECEIVED";
    default:
      return status === filter;
  }
}

function buildRedirectNotice(searchParams: URLSearchParams): string | null {
  const created = searchParams.get("created");
  if (!created) return null;
  return `Branch Transfer ${created} created.`;
}

function InventoryTransfersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [redirectNotice, setRedirectNotice] = useState(() => buildRedirectNotice(searchParams));
  const [transfers, setTransfers] = useState<BranchTransferDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<TransferStatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const { handleApiError } = feedback;
  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = canOperationalMutate(context, "inventory.branch_transfer");

  useEffect(() => {
    if (searchParams.has("created")) {
      router.replace("/inventory/transfers", { scroll: false });
    }
  }, [router, searchParams]);

  const loadData = useCallback(async () => {
    const trfRes = await fetchBranchTransfers(branchParam);
    if (trfRes.ok && trfRes.data) {
      setTransfers(trfRes.data.data);
    } else {
      handleApiError(trfRes.data, "Failed to load branch transfers.");
    }
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    fetchBranchTransfers(branchParam).then((trfRes) => {
      if (!active) return;
      if (trfRes.ok && trfRes.data) {
        setTransfers(trfRes.data.data);
      } else {
        handleApiError(trfRes.data, "Failed to load branch transfers.");
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function handleDispatch(transferId: string) {
    feedback.clearFeedback();
    setRedirectNotice(null);
    setSubmitting(true);
    const res = await dispatchBranchTransfer(transferId);
    setSubmitting(false);
    if (!res.ok) return feedback.handleApiError(res.data, "Failed to dispatch transfer.");
    feedback.setNotice("Transfer dispatched and Due From clearing GL posted.");
    await loadData();
  }

  async function handleReceive(
    transferId: string,
    payload: Parameters<typeof receiveBranchTransfer>[1],
  ) {
    feedback.clearFeedback();
    setRedirectNotice(null);
    setSubmitting(true);
    const res = await receiveBranchTransfer(transferId, payload);
    setSubmitting(false);
    if (!res.ok) return feedback.handleApiError(res.data, "Failed to receive transfer.");
    feedback.setNotice("Transfer received and Due To clearing GL posted.");
    await loadData();
  }

  const searchedTransfers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return transfers;
    return transfers.filter((t) => {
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
    });
  }, [search, transfers]);

  const statusTabs = useMemo<ErpButtonTabItem<TransferStatusFilter>[]>(() => {
    return TRANSFER_STATUS_TABS.map((tab) => ({
      key: tab.key,
      label: tab.label,
      count:
        tab.key === "ALL"
          ? searchedTransfers.length
          : searchedTransfers.filter((t) => matchesTransferStatusFilter(t.status, tab.key)).length,
    }));
  }, [searchedTransfers]);

  const filteredTransfers = useMemo(
    () =>
      statusFilter === "ALL"
        ? searchedTransfers
        : searchedTransfers.filter((t) => matchesTransferStatusFilter(t.status, statusFilter)),
    [searchedTransfers, statusFilter],
  );

  const activeNotice = feedback.notice ?? redirectNotice;

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Inventory · Inter-Branch Logistics"
        title="Branch Transfers"
        description="Internal unit transfers, inter-unit requisitions (Business+), emergency BAP relocations, and shortage/excess resolution."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="inventory-transfer-search"
              name="transfer_search"
              aria-label="Filter transfers by number, branch, scope, or SKU"
              type="search"
              autoComplete="off"
              value={search}
              onChange={(e) => {
                setRedirectNotice(null);
                setSearch(e.target.value);
              }}
              placeholder="Filter TRF / branch / SKU..."
              className="min-h-9 w-56 max-w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink sm:w-64"
            />
            {canMutate ? (
              <Link
                href="/inventory/transfers/create"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90"
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Create Transfer</span>
              </Link>
            ) : null}
          </div>
        }
      />
      <InventorySubNav />
      <ErpTabBar<TransferStatusFilter>
        ariaLabel="Filter branch transfers by status"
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
          Loading transfers...
        </div>
      ) : (
        <TransfersTable
          transfers={filteredTransfers}
          isFiltered={statusFilter !== "ALL" || Boolean(search.trim())}
          canMutate={canMutate}
          currentUserId={context?.user.id ?? null}
          currentBranchId={context?.user.branch_id ?? null}
          isTenantAdmin={Boolean(context?.user.is_tenant_admin)}
          submitting={submitting}
          onDispatch={handleDispatch}
          onReceive={handleReceive}
        />
      )}
    </div>
  );
}

export default function InventoryTransfersPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-transfers",
      }}
    >
      <Suspense
        fallback={
          <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
            Loading transfers...
          </div>
        }
      >
        <InventoryTransfersContent />
      </Suspense>
    </ErpRouteGuard>
  );
}
