"use client";

import type { UnitsIndexResponseDto } from "@japra/api-contract";
import { useCallback, useEffect, useState, useTransition } from "react";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { CreateBranchForm } from "@/components/erp/units/CreateBranchForm";
import { CreateUnitForm } from "@/components/erp/units/CreateUnitForm";
import { QuotaSummaryStrip } from "@/components/erp/units/QuotaSummaryStrip";
import { UnitsTreeList } from "@/components/erp/units/UnitsTreeList";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  fetchUnitsAndBranches,
  updateBranch,
  updateBusinessUnit,
} from "@/lib/workspace/workspaceClient";

export default function UnitsAndBranchesPage() {
  const { refreshContext } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [data, setData] = useState<UnitsIndexResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();

  const { handleApiError } = feedback;

  const loadData = useCallback(async () => {
    const res = await fetchUnitsAndBranches();
    if (res.ok) {
      setData(res.data);
    } else {
      handleApiError(res.data, "Gagal memuat data unit & cabang.");
    }
    setLoading(false);
  }, [handleApiError]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await fetchUnitsAndBranches();
      if (!active) return;
      if (res.ok) {
        setData(res.data);
      } else {
        handleApiError(res.data, "Gagal memuat data unit & cabang.");
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [handleApiError]);

  function handleToggleUnitStatus(unitId: string, nextStatus: "ACTIVE" | "ARCHIVED") {
    feedback.clearFeedback();
    startTransition(async () => {
      const res = await updateBusinessUnit(unitId, { status: nextStatus });
      if (!res.ok) {
        feedback.handleApiError(res.data, "Gagal mengubah status unit bisnis.");
        return;
      }
      feedback.setNotice(
        nextStatus === "ARCHIVED" ? "Unit bisnis diarsipkan." : "Unit bisnis diaktifkan kembali.",
      );
      await Promise.all([loadData(), refreshContext()]);
    });
  }

  function handleToggleBranchStatus(branchId: string, nextStatus: "ACTIVE" | "ARCHIVED") {
    feedback.clearFeedback();
    startTransition(async () => {
      const res = await updateBranch(branchId, { status: nextStatus });
      if (!res.ok) {
        feedback.handleApiError(res.data, "Gagal mengubah status cabang.");
        return;
      }
      feedback.setNotice(nextStatus === "ARCHIVED" ? "Cabang diarsipkan." : "Cabang diaktifkan kembali.");
      await Promise.all([loadData(), refreshContext()]);
    });
  }

  const activeUnits = data?.business_units.filter((u) => u.status === "ACTIVE") ?? [];

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Workspace · Organization"
        title="Units & Branches"
        description="Kelola unit bisnis, cabang fisik, zona waktu operasional (WIB/WITA/WIT), dan kuota paket langganan."
      />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {data?.quotas ? <QuotaSummaryStrip quotas={data.quotas} /> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <CreateUnitForm
          quotas={data?.quotas}
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onCreated={async () => {
            feedback.setNotice("Unit bisnis baru berhasil dibuat.");
            await Promise.all([loadData(), refreshContext()]);
          }}
        />
        <CreateBranchForm
          activeUnits={activeUnits}
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onCreated={async () => {
            feedback.setNotice("Cabang baru berhasil ditambahkan.");
            await Promise.all([loadData(), refreshContext()]);
          }}
        />
      </div>

      <UnitsTreeList
        units={data?.business_units ?? []}
        loading={loading}
        isPending={isPending}
        onToggleUnitStatus={handleToggleUnitStatus}
        onToggleBranchStatus={handleToggleBranchStatus}
      />
    </div>
  );
}
