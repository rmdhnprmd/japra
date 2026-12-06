"use client";

import type {
  AssetDisposalRecord,
  AssetMaintenanceScheduleRecord,
  AssetMaintenanceTicketRecord,
  AssetTagPayload,
  FixedAssetRecord,
} from "@japra/api-contract";
import { AssetTagModal } from "./AssetTagModal";
import { CompleteTicketModal } from "./CompleteTicketModal";
import { CreateScheduleModal } from "./CreateScheduleModal";
import { CreateTicketModal } from "./CreateTicketModal";
import { RegisterAssetModal } from "./RegisterAssetModal";
import { RequestDisposalModal } from "./RequestDisposalModal";
import { VerifyDisposalBookValueModal } from "./VerifyDisposalBookValueModal";

interface AssetWorkspaceOverlaysProps {
  registerOpen: boolean;
  onCloseRegister: () => void;
  lookups: { suppliers: Array<{ id: string; code: string; name: string }>; categories: string[] };
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  showBranchSelect: boolean;
  tagTarget: AssetTagPayload | null;
  onCloseTag: () => void;
  scheduleOpen: boolean;
  onCloseSchedule: () => void;
  ticketOpen: boolean;
  onCloseTicket: () => void;
  completeTicketTarget: AssetMaintenanceTicketRecord | null;
  onCloseCompleteTicket: () => void;
  disposalAssetTarget: FixedAssetRecord | null;
  onCloseDisposalAsset: () => void;
  verifyDisposalTarget: AssetDisposalRecord | null;
  onCloseVerifyDisposal: () => void;
  assets: FixedAssetRecord[];
  schedules: AssetMaintenanceScheduleRecord[];
  selectedAssetId: string | null;
  onAssetCreated: (id: string, code: string) => Promise<void>;
  onNoticeReload: (msg: string) => Promise<void>;
  onDisposalRequested: (msg: string) => Promise<void>;
  onConfirmVerifyDisposal: (disposal: AssetDisposalRecord, notes: string) => Promise<boolean>;
}

export function AssetWorkspaceOverlays({
  registerOpen,
  onCloseRegister,
  lookups,
  branches,
  defaultBranchId,
  showBranchSelect,
  tagTarget,
  onCloseTag,
  scheduleOpen,
  onCloseSchedule,
  ticketOpen,
  onCloseTicket,
  completeTicketTarget,
  onCloseCompleteTicket,
  disposalAssetTarget,
  onCloseDisposalAsset,
  verifyDisposalTarget,
  onCloseVerifyDisposal,
  assets,
  schedules,
  selectedAssetId,
  onAssetCreated,
  onNoticeReload,
  onDisposalRequested,
  onConfirmVerifyDisposal,
}: AssetWorkspaceOverlaysProps) {
  return (
    <>
      <RegisterAssetModal
        open={registerOpen}
        onClose={onCloseRegister}
        lookups={lookups}
        branches={branches}
        defaultBranchId={defaultBranchId}
        showBranchSelect={showBranchSelect}
        onCreated={onAssetCreated}
      />
      <AssetTagModal open={Boolean(tagTarget)} onClose={onCloseTag} tag={tagTarget} />
      <CreateScheduleModal
        open={scheduleOpen}
        onClose={onCloseSchedule}
        assets={assets}
        defaultAssetId={selectedAssetId}
        onSaved={onNoticeReload}
      />
      <CreateTicketModal
        open={ticketOpen}
        onClose={onCloseTicket}
        assets={assets}
        schedules={schedules}
        defaultAssetId={selectedAssetId}
        onSaved={onNoticeReload}
      />
      <CompleteTicketModal
        ticket={completeTicketTarget}
        onClose={onCloseCompleteTicket}
        onCompleted={onNoticeReload}
      />
      <RequestDisposalModal
        asset={disposalAssetTarget}
        onClose={onCloseDisposalAsset}
        onRequested={onDisposalRequested}
      />
      <VerifyDisposalBookValueModal
        disposal={verifyDisposalTarget}
        onClose={onCloseVerifyDisposal}
        onConfirm={onConfirmVerifyDisposal}
      />
    </>
  );
}
