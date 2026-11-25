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
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { fetchControlsOverview } from "@/lib/workspace/workspaceClient";

export default function ControlsAndSodPage() {
  const { context, refreshContext } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [data, setData] = useState<ControlsOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);

  const { handleApiError } = feedback;

  const reload = useCallback(async () => {
    const res = await fetchControlsOverview();
    if (res.ok) {
      setData(res.data);
    } else {
      handleApiError(res.data, "Gagal memuat konfigurasi Controls & SoD.");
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
        handleApiError(res.data, "Gagal memuat konfigurasi Controls & SoD.");
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [handleApiError]);

  if (!context?.user.is_tenant_admin) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted">
        Menu Controls &amp; SoD eksklusif untuk Tenant Admin / Co-Admin.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Workspace Governance · Controls & SoD"
        title="Pengendalian Internal & Aturan Persetujuan"
        description={`Kelola Batas Manajer, Hard Cap, profil SoD (${data?.tenant.entity_type ?? "—"}), Single-Owner Override, dan verifikasi Auditor Email independen.`}
        actions={
          <button
            type="button"
            onClick={() => void reload()}
            disabled={loading}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition hover:bg-surface-2 disabled:opacity-50"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            <span>Muat Ulang</span>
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
          Memuat status pengendalian internal...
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
