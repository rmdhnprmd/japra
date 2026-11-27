"use client";

import type { UnitsIndexResponseDto } from "@japra/api-contract";
import { useCallback, useEffect, useState, useTransition } from "react";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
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

function UnitsAndBranchesContent() {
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
      handleApiError(res.data, "Failed to load business units and branches.");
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
        handleApiError(res.data, "Failed to load business units and branches.");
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
        feedback.handleApiError(res.data, "Failed to update business unit status.");
        return;
      }
      feedback.setNotice(
        nextStatus === "ARCHIVED" ? "Business unit archived." : "Business unit reactivated.",
      );
      await Promise.all([loadData(), refreshContext()]);
    });
  }

  function handleToggleBranchStatus(branchId: string, nextStatus: "ACTIVE" | "ARCHIVED") {
    feedback.clearFeedback();
    startTransition(async () => {
      const res = await updateBranch(branchId, { status: nextStatus });
      if (!res.ok) {
        feedback.handleApiError(res.data, "Failed to update branch status.");
        return;
      }
      feedback.setNotice(nextStatus === "ARCHIVED" ? "Branch archived." : "Branch reactivated.");
      await Promise.all([loadData(), refreshContext()]);
    });
  }

  const activeUnits = data?.business_units.filter((u) => u.status === "ACTIVE") ?? [];

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Workspace · Organization"
        title="Units & Branches"
        description="Manage business units, physical branches, operational timezones (WIB/WITA/WIT), and subscription quotas."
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
            feedback.setNotice("Created business unit.");
            await Promise.all([loadData(), refreshContext()]);
          }}
        />
        <CreateBranchForm
          activeUnits={activeUnits}
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onCreated={async () => {
            feedback.setNotice("Added branch.");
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

export default function UnitsAndBranchesPage() {
  return (
    <ErpRouteGuard
      requireTenantAdmin
      deniedMessage="Only Tenant Admins and Co-Admins can access Units & Branches."
    >
      <UnitsAndBranchesContent />
    </ErpRouteGuard>
  );
}
