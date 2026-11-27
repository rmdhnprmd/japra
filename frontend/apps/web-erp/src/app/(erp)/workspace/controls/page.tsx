"use client";

import type { ControlsOverviewDto } from "@japra/api-contract";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ApprovalRulesTable } from "@/components/erp/controls/ApprovalRulesTable";
import { AuditorEmailCard } from "@/components/erp/controls/AuditorEmailCard";
import { ControlsSummaryStrip } from "@/components/erp/controls/ControlsSummaryStrip";
import { RoleConflictsSection } from "@/components/erp/controls/RoleConflictsSection";
import { SodProfileCard } from "@/components/erp/controls/SodProfileCard";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { fetchControlsOverview } from "@/lib/workspace/workspaceClient";

function ControlsAndSodContent() {
  const { refreshContext } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [data, setData] = useState<ControlsOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);

  const { handleApiError } = feedback;

  const reload = useCallback(async () => {
    const res = await fetchControlsOverview();
    if (res.ok) {
      setData(res.data);
    } else {
      handleApiError(res.data, "Failed to load Controls & SoD settings.");
    }
    setLoading(false);
  }, [handleApiError]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await fetchControlsOverview();
      if (!active) return;
      if (res.ok) {
        setData(res.data);
      } else {
        handleApiError(res.data, "Failed to load Controls & SoD settings.");
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [handleApiError]);

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Workspace Governance · Controls & SoD"
        title="Internal Controls & Approval Rules"
        description={`Manage manager limits, hard caps, SoD profile (${data?.tenant.entity_type ?? "—"}), Single-Owner Override, and independent Auditor Email verification.`}
        actions={
          <button
            type="button"
            onClick={() => void reload()}
            disabled={loading}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition hover:bg-surface-2 disabled:opacity-50"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            <span>Reload</span>
          </button>
        }
      />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {loading || !data ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-xs text-muted">
          Loading internal controls...
        </div>
      ) : (
        <>
          <ControlsSummaryStrip data={data} />

          <div className="grid gap-5 lg:grid-cols-2">
            <AuditorEmailCard
              tenant={data.tenant}
              onBeforeAction={feedback.clearFeedback}
              onError={feedback.handleApiError}
              onSuccess={async (msg) => {
                feedback.setNotice(msg);
                await Promise.all([reload(), refreshContext()]);
              }}
            />
            <SodProfileCard
              tenant={data.tenant}
              capabilities={data.capabilities}
              onBeforeAction={feedback.clearFeedback}
              onError={feedback.handleApiError}
              onSuccess={async (msg, refreshWorkspace) => {
                feedback.setNotice(msg);
                if (refreshWorkspace) {
                  await Promise.all([reload(), refreshContext()]);
                } else {
                  await reload();
                }
              }}
            />
          </div>

          <ApprovalRulesTable
            rules={data.approval_rules}
            onBeforeAction={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onSaved={async (msg) => {
              feedback.setNotice(msg);
              await reload();
            }}
          />

          <RoleConflictsSection conflicts={data.role_conflicts} />
        </>
      )}
    </div>
  );
}

export default function ControlsAndSodPage() {
  return (
    <ErpRouteGuard
      requireTenantAdmin
      deniedMessage="Only Tenant Admins and Co-Admins can access Controls & SoD."
    >
      <ControlsAndSodContent />
    </ErpRouteGuard>
  );
}
