"use client";

import type {
  BranchSummaryDto,
  BusinessUnitSummaryDto,
  UnitsIndexResponseDto,
} from "@japra/api-contract";
import { useCallback, useState, useTransition } from "react";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { CompanyBrandingCard } from "@/components/erp/units/branding/CompanyBrandingCard";
import { CreateBranchForm } from "@/components/erp/units/branches/CreateBranchForm";
import { CreateUnitForm } from "@/components/erp/units/business-units/CreateUnitForm";
import { EditBranchModal } from "@/components/erp/units/branches/EditBranchModal";
import { EditBusinessUnitModal } from "@/components/erp/units/business-units/EditBusinessUnitModal";
import { QuotaSummaryStrip } from "@/components/erp/units/business-units/QuotaSummaryStrip";
import { UnitsTreeList } from "@/components/erp/units/business-units/UnitsTreeList";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  fetchUnitsAndBranches,
  updateBranch,
  updateBusinessUnit,
} from "@/lib/workspace/workspaceClient";

function UnitsAndBranchesContent() {
  const { context, refreshContext } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [data, setData] = useState<UnitsIndexResponseDto | null>(null);
  const [isPending, startTransition] = useTransition();
  const unitModal = useOverlayTarget<BusinessUnitSummaryDto>();
  const branchModal = useOverlayTarget<BranchSummaryDto>();

  const { handleApiError } = feedback;

  const loadUnits = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchUnitsAndBranches();
      if (!isCurrent()) return;
      if (res.ok) {
        setData(res.data);
      } else {
        handleApiError(res.data, "Failed to load business units and branches.");
      }
    },
    [handleApiError],
  );

  const { loading, reload: loadData } = useErpAsyncLoad(loadUnits);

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
  const tenant = context?.tenant ?? null;
  const brandingKey = `${tenant?.display_name ?? ""}:${tenant?.logo_updated_at ?? tenant?.logo_data_url ?? ""}`;

  async function handleSavedFeedback(message: string) {
    feedback.setNotice(message);
    await Promise.all([loadData(), refreshContext()]);
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        title="Units & Branches"
        description="Manage company branding, business units, branch addresses, operational timezones, and quotas."
      />

      <ErpPageSheet sheetClassName="space-y-6">
        <ErpFeedbackAlerts
          blockPayload={feedback.blockPayload}
          onDismissBlock={() => feedback.setBlockPayload(null)}
          errorMessage={feedback.errorMessage}
          notice={feedback.notice}
        />

        <CompanyBrandingCard
          key={brandingKey}
          tenant={tenant}
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onSaved={handleSavedFeedback}
        />

        {data?.quotas ? <QuotaSummaryStrip quotas={data.quotas} /> : null}

        <div className="grid gap-4 lg:grid-cols-2">
          <CreateUnitForm
            quotas={data?.quotas}
            onBeforeSubmit={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onCreated={() => handleSavedFeedback("Created business unit.")}
          />
          <CreateBranchForm
            activeUnits={activeUnits}
            allowedAddons={data?.quotas.allowed_addons}
            onBeforeSubmit={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onCreated={() => handleSavedFeedback("Added branch.")}
          />
        </div>

        <UnitsTreeList
          units={data?.business_units ?? []}
          loading={loading}
          isPending={isPending}
          onEditUnit={unitModal.openWith}
          onEditBranch={branchModal.openWith}
          onToggleUnitStatus={handleToggleUnitStatus}
          onToggleBranchStatus={handleToggleBranchStatus}
        />
      </ErpPageSheet>

      {unitModal.target ? (
        <EditBusinessUnitModal
          key={unitModal.target.id}
          unit={unitModal.target}
          open={unitModal.open}
          onClose={unitModal.close}
          onExited={unitModal.clear}
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onSaved={handleSavedFeedback}
        />
      ) : null}

      {branchModal.target ? (
        <EditBranchModal
          key={branchModal.target.id}
          branch={branchModal.target}
          allowedAddons={data?.quotas.allowed_addons}
          open={branchModal.open}
          onClose={branchModal.close}
          onExited={branchModal.clear}
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onSaved={handleSavedFeedback}
        />
      ) : null}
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
