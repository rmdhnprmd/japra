"use client";

import type {
  ApprovalItemDto,
  ApprovalsIndexResponseDto,
  ApprovalTabKey,
  BulkApproveResultDto,
} from "@japra/api-contract";
import { CheckCheck, ExternalLink, Plus, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, useTransition } from "react";
import { ApprovalDetailDrawer } from "@/components/erp/approvals/ApprovalDetailDrawer";
import { ApprovalsTable } from "@/components/erp/approvals/ApprovalsTable";
import { BulkApproveSummary } from "@/components/erp/approvals/BulkApproveSummary";
import { SubmitApprovalModal } from "@/components/erp/approvals/SubmitApprovalModal";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { useOverlayTarget } from "@/components/erp/shared/ErpOverlay";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { ErpTabBar } from "@/components/erp/shared/ErpTabBar";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { bulkApproveItems, fetchApprovalsInbox } from "@/lib/workspace/workspaceClient";

function parseApprovalTabParam(
  rawTab: string | null,
  fallback: ApprovalTabKey,
  allowedKeys: ReadonlySet<ApprovalTabKey>,
): ApprovalTabKey {
  if (rawTab && allowedKeys.has(rawTab as ApprovalTabKey)) {
    return rawTab as ApprovalTabKey;
  }
  return fallback;
}

function ApprovalsInboxContent() {
  const router = useRouter();
  const { context, selectedScope: selectedBranchId } = useWorkspaceContext();
  const searchParams = useSearchParams();
  const feedback = useErpFeedback();
  const isTa = Boolean(context?.user.is_tenant_admin);
  const isDeputy = Boolean(context?.deputy);
  const isBm = Boolean(context?.user.roles.includes("BRANCH_MANAGER"));

  const defaultTab: ApprovalTabKey =
    isTa || isDeputy ? "needs_my_decision" : isBm ? "pending" : "my_submissions";

  const allowedTabs = new Set<ApprovalTabKey>([
    ...(isTa || isDeputy ? (["needs_my_decision"] as const) : []),
    ...(isTa || Boolean(context?.deputy?.grant_payroll_final) ? (["payroll_final"] as const) : []),
    ...(isTa || isBm ? (["pending", "escalated"] as const) : []),
    "my_submissions",
    "history",
  ]);
  const queryTabKey = searchParams.toString();
  const [tabOverride, setTabOverride] = useState<{ query: string; tab: ApprovalTabKey } | null>(null);
  const activeTab =
    tabOverride && tabOverride.query === queryTabKey
      ? tabOverride.tab
      : parseApprovalTabParam(searchParams.get("tab"), defaultTab, allowedTabs);
  const [data, setData] = useState<ApprovalsIndexResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const detailDrawer = useOverlayTarget<ApprovalItemDto>();
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [bulkSummary, setBulkSummary] = useState<BulkApproveResultDto | null>(null);
  const [devAuditorToken, setDevAuditorToken] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const { setErrorMessage, handleApiError, clearFeedback } = feedback;

  const loadInbox = useCallback(
    async (tabToLoad: ApprovalTabKey) => {
      const res = await fetchApprovalsInbox({
        tab: tabToLoad,
        branch_id: selectedBranchId,
      });
      if (res.ok) {
        setData(res.data);
        setSelectedIds({});
        setErrorMessage(null);
      } else {
        handleApiError(res.data, "Failed to load the Approval Inbox.");
      }
      setLoading(false);
    },
    [selectedBranchId, setErrorMessage, handleApiError],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await fetchApprovalsInbox({
        tab: activeTab,
        branch_id: selectedBranchId,
      });
      if (!active) return;
      if (res.ok) {
        setData(res.data);
        setSelectedIds({});
        setErrorMessage(null);
      } else {
        handleApiError(res.data, "Failed to load the Approval Inbox.");
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [activeTab, selectedBranchId, setErrorMessage, handleApiError]);

  function clearAllAlerts() {
    clearFeedback();
    setBulkSummary(null);
  }

  function handleBulkApprove() {
    if (!data) return;
    const chosen = data.items
      .filter((item) => selectedIds[item.id])
      .map((item) => ({ id: item.id, version: item.version }));
    if (chosen.length === 0) return;

    clearAllAlerts();
    startTransition(async () => {
      const res = await bulkApproveItems({ items: chosen });
      if (!res.ok) {
        handleApiError(res.data, "Failed to execute Bulk Approve.");
        return;
      }
      setBulkSummary(res.data);
      await loadInbox(activeTab);
    });
  }

  const tabs: Array<{ key: ApprovalTabKey; label: string; count?: number; visible: boolean }> = [
    {
      key: "needs_my_decision",
      label: "Needs my decision",
      count: data?.counts.needs_my_decision,
      visible: isTa || isDeputy,
    },
    {
      key: "payroll_final",
      label: "Payroll final",
      count: data?.counts.payroll_final,
      visible: isTa || Boolean(data?.can_access_payroll_final),
    },
    {
      key: "pending",
      label: "Pending (Branch)",
      count: data?.counts.pending,
      visible: isTa || isBm,
    },
    {
      key: "escalated",
      label: "Escalated",
      count: data?.counts.escalated,
      visible: isTa || isBm,
    },
    {
      key: "my_submissions",
      label: "My Submissions",
      count: data?.counts.my_submissions,
      visible: true,
    },
    {
      key: "history",
      label: "History",
      visible: true,
    },
  ];

  const selectedCount = Object.values(selectedIds).filter(Boolean).length;

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Approval Inbox · Primary DB Read (Zero Lag)"
        title="Multi-Tier Approvals & SoD"
        description={
          <>
            {isTa || isDeputy ? (
              <>
                The <strong>Needs my decision</strong> tab ignores the sidebar branch filter so every escalation stays visible.{" "}
              </>
            ) : (
              <>
                Displays your branch queue and escalated submissions.{" "}
              </>
            )}
            Bulk Approve applies only to 5 low-risk criteria (≤ 10% of the Manager Limit).
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => loadInbox(activeTab)}
              disabled={loading || isPending}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-2"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:opacity-90"
            >
              <Plus className="size-3.5" aria-hidden />
              <span>Submit Document</span>
            </button>
          </>
        }
      />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {devAuditorToken ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-xs text-ink">
          <div>
            <p className="font-semibold">
              Owner Payroll Awaiting External Auditor Authorization (One-Time 256-bit Link)
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-muted">
              /auditor-oversight/{devAuditorToken}
            </p>
          </div>
          <Link
            href={`/auditor-oversight/${devAuditorToken}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 font-semibold text-white"
          >
            <span>Open Auditor Link</span>
            <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        </div>
      ) : null}

      {bulkSummary ? <BulkApproveSummary summary={bulkSummary} /> : null}

      {data?.subscription_read_only ? (
        <div className="rounded-xl border border-warning/40 bg-tint-peach px-4 py-3 text-xs text-[var(--tint-ink-peach)]">
          <strong>Suspended (Read-Only):</strong> Approval is disabled and SLA timers are paused. Reject and
          Request Changes remain available to clear the queue.
        </div>
      ) : null}

      <ErpTabBar
        ariaLabel="Approval inbox tabs"
        activeKey={activeTab}
        onChange={(nextTab) => {
          setTabOverride({ query: queryTabKey, tab: nextTab });
          router.replace(`/approvals?tab=${nextTab}`, { scroll: false });
        }}
        items={tabs}
        actions={
          selectedCount > 0 ? (
            <button
              type="button"
              disabled={isPending || Boolean(data?.subscription_read_only)}
              onClick={handleBulkApprove}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-positive/40 bg-tint-mint px-3.5 text-xs font-semibold text-[var(--tint-ink-mint)] hover:opacity-90 disabled:opacity-50"
            >
              <CheckCheck className="size-4" aria-hidden />
              <span>Bulk Approve ({selectedCount})</span>
            </button>
          ) : null
        }
      />

      <ApprovalsTable
        items={data?.items ?? []}
        loading={loading}
        hasData={Boolean(data)}
        selectedIds={selectedIds}
        onToggleSelect={(id, checked) => setSelectedIds((prev) => ({ ...prev, [id]: checked }))}
        onInspect={(item) => detailDrawer.openWith(item)}
      />

      <ApprovalDetailDrawer
        open={detailDrawer.open}
        item={detailDrawer.target}
        isTa={isTa}
        onClose={detailDrawer.close}
        onExited={detailDrawer.clear}
        onBeforeAction={clearAllAlerts}
        onError={handleApiError}
        onValidationError={setErrorMessage}
        onCompleted={async (message, auditorToken) => {
          feedback.setNotice(message);
          setDevAuditorToken(auditorToken ?? null);
          detailDrawer.close();
          await loadInbox(activeTab);
        }}
      />

      <SubmitApprovalModal
        open={showSubmitModal}
        selectedBranchId={selectedBranchId}
        onClose={() => setShowSubmitModal(false)}
        onBeforeSubmit={clearAllAlerts}
        onError={handleApiError}
        onSubmitted={async () => {
          feedback.setNotice("Document submitted to the Approval Inbox.");
          setShowSubmitModal(false);
          await loadInbox(activeTab);
        }}
      />
    </div>
  );
}

export default function ApprovalsInboxPage() {
  return (
    <Suspense fallback={<ErpStatusBox message="Loading Approval Inbox..." />}>
      <ApprovalsInboxContent />
    </Suspense>
  );
}
