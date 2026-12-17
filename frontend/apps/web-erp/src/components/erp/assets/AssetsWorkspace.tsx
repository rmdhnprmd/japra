"use client";

import { ErpCtaPillButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { formatIdr } from "@/lib/workspace/formatters";
import { AssetDepreciationTab } from "./AssetDepreciationTab";
import { AssetDisposalTab } from "./AssetDisposalTab";
import { AssetMaintenanceTab } from "./AssetMaintenanceTab";
import { AssetModuleLockedNotice } from "./AssetModuleLockedNotice";
import { AssetRegisterTab } from "./AssetRegisterTab";
import { AssetWorkspaceOverlays } from "./AssetWorkspaceOverlays";
import { type AssetWorkspaceTab, useAssetsWorkspace } from "./useAssetsWorkspace";

export function AssetsWorkspace() {
  const ws = useAssetsWorkspace();

  if (ws.context && !ws.addonEnabled) {
    return <AssetModuleLockedNotice context={ws.context} title="Asset & Maintenance" />;
  }

  const branches = ws.context?.organization.business_units.flatMap((bu) => bu.branches.map((b) => ({ id: b.id, name: b.name }))) ?? [];
  const defaultBranchId = ws.branchParam ?? ws.context?.user.branch?.id ?? branches[0]?.id ?? "";
  const summary = ws.overview?.summary;
  const assets = ws.overview?.assets ?? [];
  const schedules = ws.overview?.maintenance_schedules ?? [];
  const tickets = ws.overview?.maintenance_tickets ?? [];
  const runs = ws.overview?.depreciation_runs ?? [];
  const disposals = ws.overview?.disposals ?? [];
  const lookups = ws.overview?.lookups ?? { suppliers: [], categories: [] };

  return (
    <ErpListWorkspaceShell<AssetWorkspaceTab>
      title="Asset & Maintenance"
      description="Physical asset register, QR asset tags, preventive maintenance schedules, monthly straight-line depreciation, and SoD-governed asset disposal."
      search={{
        id: "assets-search",
        name: "assets_search",
        ariaLabel: "Search fixed assets by code, tag, name, or serial number",
        placeholder: "Search asset code, tag, name, serial...",
        value: ws.search,
        onChange: ws.setSearch,
      }}
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <ErpRefreshButton refreshing={ws.loading} onClick={() => void ws.reload()} />
          {ws.canManage && !ws.readOnly ? (
            <ErpCtaPillButton onClick={() => ws.setRegisterOpen(true)}>
              <span>Register Asset</span>
            </ErpCtaPillButton>
          ) : null}
        </div>
      }
      tabs={{
        ariaLabel: "Asset & Maintenance sections",
        activeKey: ws.tab,
        onChange: ws.setTab,
        items: [
          { key: "register", label: "Asset Register", count: assets.length },
          { key: "maintenance", label: "Maintenance & Service", count: summary?.open_maintenance_tickets },
          { key: "depreciation", label: "Depreciation Schedule", count: runs.length },
          { key: "disposal", label: "Asset Disposal", count: summary?.pending_disposals },
        ],
      }}
      feedback={ws.feedback}
      loading={ws.loading}
      loadingMessage="Loading Asset & Maintenance workspace..."
      beforeContent={
        summary ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <ErpStatCard label="Active / Total Assets" value={`${summary.active_assets} / ${summary.total_assets}`} />
            <ErpStatCard label="Total Acquisition Cost" value={formatIdr(summary.total_acquisition_cost)} />
            <ErpStatCard label="Net Book Value" value={formatIdr(summary.total_net_book_value)} />
            <ErpStatCard label="Open Service / Disposals" value={`${summary.open_maintenance_tickets} / ${summary.pending_disposals}`} />
          </div>
        ) : null
      }
      overlays={
        <AssetWorkspaceOverlays
          registerOpen={ws.registerOpen}
          onCloseRegister={() => ws.setRegisterOpen(false)}
          lookups={lookups}
          branches={branches}
          defaultBranchId={defaultBranchId}
          showBranchSelect={ws.selectedScope === "ALL"}
          tagTarget={ws.tagTarget}
          onCloseTag={() => ws.setTagTarget(null)}
          scheduleOpen={ws.scheduleOpen}
          onCloseSchedule={() => ws.setScheduleOpen(false)}
          ticketOpen={ws.ticketOpen}
          onCloseTicket={() => ws.setTicketOpen(false)}
          completeTicketTarget={ws.completeTicketTarget}
          onCloseCompleteTicket={() => ws.setCompleteTicketTarget(null)}
          disposalAssetTarget={ws.disposalAssetTarget}
          onCloseDisposalAsset={() => ws.setDisposalAssetTarget(null)}
          verifyDisposalTarget={ws.verifyDisposalTarget}
          onCloseVerifyDisposal={() => ws.setVerifyDisposalTarget(null)}
          assets={assets}
          schedules={schedules}
          selectedAssetId={ws.selectedAssetId}
          onAssetCreated={async (id, code) => { ws.feedback.setNotice(`Fixed asset ${code} registered.`); await ws.reload(); await ws.selectAsset(id); }}
          onNoticeReload={async (msg) => { ws.feedback.setNotice(msg); await ws.reload(); }}
          onDisposalRequested={async (msg) => { ws.feedback.setNotice(msg); ws.setTab("disposal"); await ws.reload(); }}
          onConfirmVerifyDisposal={ws.verifyDisposal}
        />
      }
    >
      {ws.tab === "register" ? (
        <AssetRegisterTab
          assets={assets}
          selectedAssetId={ws.selectedAssetId}
          detail={ws.detail}
          statusFilter={ws.statusFilter}
          categoryFilter={ws.categoryFilter}
          canManage={ws.canManage}
          submitting={ws.submitting}
          onStatusFilterChange={ws.setStatusFilter}
          onCategoryFilterChange={ws.setCategoryFilter}
          onSelectAsset={(id) => void ws.selectAsset(id)}
          onScanTag={ws.scanByTag}
          onOpenTagModal={(tag) => ws.setTagTarget(tag)}
          onActivateAsset={(asset) => void ws.activateAsset(asset)}
          onRequestMaintenance={() => ws.setTicketOpen(true)}
          onRequestDisposal={(asset) => ws.setDisposalAssetTarget(asset)}
        />
      ) : null}

      {ws.tab === "maintenance" ? (
        <AssetMaintenanceTab
          schedules={schedules}
          tickets={tickets}
          canManage={ws.canManage}
          canApproveTier1={ws.canApproveTier1}
          canApproveTier2={ws.canApproveTier2}
          submitting={ws.submitting}
          onOpenNewSchedule={() => ws.setScheduleOpen(true)}
          onOpenNewTicket={() => ws.setTicketOpen(true)}
          onToggleSchedule={(s) => void ws.toggleScheduleStatus(s)}
          onSubmitTicket={(t) => void ws.submitTicket(t)}
          onDecideTicket={(t, d) => void ws.decideTicket(t, d)}
          onCompleteTicketModal={(t) => ws.setCompleteTicketTarget(t)}
          onCancelTicket={(t) => void ws.cancelTicket(t)}
        />
      ) : null}

      {ws.tab === "depreciation" ? (
        <AssetDepreciationTab
          period={ws.depPeriod}
          preview={ws.depPreview}
          runs={runs}
          assets={assets}
          fiscalYear={ws.fiscalYear}
          fiscalRecon={ws.fiscalRecon}
          unitsByAsset={ws.unitsByAsset}
          branchId={defaultBranchId}
          canManage={ws.canManage}
          canVerifyDep={ws.canVerifyDep}
          isTrialTa={ws.isTrialTa}
          canApproveTier2={ws.canApproveTier2}
          submitting={ws.submitting}
          onPeriodChange={ws.setDepPeriod}
          onFiscalYearChange={ws.setFiscalYear}
          onUnitsChange={(assetId, units) =>
            ws.setUnitsByAsset((prev) => ({ ...prev, [assetId]: units }))
          }
          onExportFiscalCsv={() => void ws.exportFiscalCsv()}
          onCreateRun={(p, verifyImmediately, bId, units) =>
            void ws.createDepRun(p, verifyImmediately, bId, units)
          }
          onVerifyRun={(run) => void ws.verifyDepRun(run)}
          onEscalateRun={(run) => void ws.escalateDepRun(run)}
          onDecideRun={(run, d) => void ws.decideDepRun(run, d)}
        />
      ) : null}

      {ws.tab === "disposal" ? (
        <AssetDisposalTab
          disposals={disposals}
          branchHasAccountant={summary?.branch_has_accountant ?? true}
          canManage={ws.canManage}
          canVerifyDep={ws.canVerifyDep}
          isTrialTa={ws.isTrialTa}
          canApproveTier1={ws.canApproveTier1}
          canApproveTier2={ws.canApproveTier2}
          currentUserId={ws.context?.user.id}
          submitting={ws.submitting}
          onOpenVerifyModal={(d) => ws.setVerifyDisposalTarget(d)}
          onEscalateDisposal={(d) => void ws.submitDisposal(d)}
          onDecideDisposal={(d, dec) => void ws.decideDisposal(d, dec)}
        />
      ) : null}
    </ErpListWorkspaceShell>
  );
}
