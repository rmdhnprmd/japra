"use client";

import type { DashboardSummaryDto } from "@japra/api-contract";
import { AlertTriangle, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { BranchManagerDashboardView } from "@/components/erp/dashboard/BranchManagerDashboardView";
import { ExecutiveDashboardView } from "@/components/erp/dashboard/ExecutiveDashboardView";
import { OperationalDashboardView } from "@/components/erp/dashboard/OperationalDashboardView";
import { QuickModulesGrid } from "@/components/erp/dashboard/QuickModulesGrid";
import { hasWorkspacePermission } from "@/components/erp/shared/erpPermissions";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { purgeOnboardingSampleData } from "@/lib/onboarding/onboardingClient";
import { fetchDashboardSummary } from "@/lib/workspace/workspaceClient";

export default function DashboardPage() {
  const { context, selectedScope: selectedBranchId, refreshContext } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [summary, setSummary] = useState<DashboardSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();

  const { setBlockPayload, handleApiError } = feedback;

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await fetchDashboardSummary(selectedBranchId);
      if (!active) return;
      if (res.ok) {
        setSummary(res.data);
      } else {
        handleApiError(res.data, "Gagal memuat ringkasan dashboard.");
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [selectedBranchId, handleApiError]);

  if (!context) return null;

  const { user, tenant } = context;

  function handlePurgeSampleData() {
    feedback.clearFeedback();
    startTransition(async () => {
      const res = await purgeOnboardingSampleData();
      if (!res.ok) {
        feedback.handleApiError(res.data, "Gagal menghapus data sampel.");
        return;
      }
      feedback.setNotice(
        `Data sampel berhasil dibersihkan (${res.data.total_deleted_rows} baris dihapus secara atomik).`,
      );
      await refreshContext();
    });
  }

  const eyebrow =
    summary?.view_mode === "EXECUTIVE_TA"
      ? "Executive Workspace Overview"
      : summary?.view_mode === "BRANCH_MANAGER"
        ? `Branch Overview · ${summary.branch.name}`
        : "Operational Workspace Overview";

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow={eyebrow}
        title={`Selamat datang, ${user.full_name}`}
        description={
          <>
            {tenant?.legal_name} · {tenant?.entity_type} · Profil SoD {tenant?.sod_profile} · Analytics:{" "}
            <span className="font-mono text-ink">{summary?.analytics_connection ?? context.connection}</span>
          </>
        }
        actions={
          user.is_tenant_admin && tenant?.status === "TRIAL" && tenant.has_sample_data ? (
            <button
              type="button"
              disabled={isPending}
              onClick={handlePurgeSampleData}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-warning/40 bg-tint-peach px-3.5 text-xs font-semibold text-[var(--tint-ink-peach)] transition hover:opacity-90 disabled:opacity-50"
            >
              <Trash2 className="size-3.5" aria-hidden />
              <span>{isPending ? "Menghapus..." : "Hapus Data Sampel Trial (1-Klik)"}</span>
            </button>
          ) : null
        }
      />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {summary?.view_mode === "EXECUTIVE_TA" && summary.escalation_telemetry.show_high_escalation_banner ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/45 bg-tint-peach px-4 py-3.5 text-xs text-[var(--tint-ink-peach)]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div>
              <p className="font-semibold">Telemetri Eskalasi Tinggi (&gt; 15 item/hari selama 3 hari kerja)</p>
              <p className="mt-0.5">{summary.escalation_telemetry.recommendation}</p>
            </div>
          </div>
          <Link
            href="/workspace/controls"
            className="inline-flex min-h-8 items-center rounded-lg bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-2"
          >
            Sesuaikan Batas Manajer
          </Link>
        </div>
      ) : null}

      {loading || !summary ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-xs text-muted">
          Memuat KPI real-time &amp; agregasi analitik...
        </div>
      ) : summary.view_mode === "EXECUTIVE_TA" ? (
        <ExecutiveDashboardView summary={summary} />
      ) : summary.view_mode === "BRANCH_MANAGER" ? (
        <BranchManagerDashboardView summary={summary} />
      ) : (
        <OperationalDashboardView summary={summary} />
      )}

      <QuickModulesGrid
        isTenantAdmin={user.is_tenant_admin}
        canAccessApprovals={
          user.is_tenant_admin ||
          context.deputy !== null ||
          hasWorkspacePermission(context, "approvals.view", "approvals.approve_level1")
        }
      />
    </div>
  );
}
