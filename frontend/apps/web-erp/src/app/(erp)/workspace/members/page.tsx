"use client";

import type {
  DeputyAssignmentListItemDto,
  MemberCredentialSlipDto,
  MemberSummaryDto,
  MoveMemberPreviewDto,
  RoleSummaryDto,
} from "@japra/api-contract";
import { UserPlus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { AddMemberForm } from "@/components/erp/members/AddMemberForm";
import { CredentialSlipBanner } from "@/components/erp/members/CredentialSlipBanner";
import { DeputyManagementTab } from "@/components/erp/members/DeputyManagementTab";
import { MembersTable } from "@/components/erp/members/MembersTable";
import { MoveMemberPanel } from "@/components/erp/members/MoveMemberPanel";
import type { ActiveBranchOption } from "@/components/erp/members/types";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  deactivateMember,
  fetchDeputies,
  fetchMembers,
  fetchMoveMemberPreview,
  fetchRolesAndPermissions,
} from "@/lib/workspace/workspaceClient";

export default function MembersAndDeputiesPage() {
  const { context, refreshContext } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [activeTab, setActiveTab] = useState<"members" | "deputies">("members");
  const [members, setMembers] = useState<MemberSummaryDto[]>([]);
  const [roles, setRoles] = useState<RoleSummaryDto[]>([]);
  const [deputies, setDeputies] = useState<DeputyAssignmentListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [showInvite, setShowInvite] = useState(false);
  const [credentialSlip, setCredentialSlip] = useState<MemberCredentialSlipDto | null>(null);
  const [movePreview, setMovePreview] = useState<MoveMemberPreviewDto | null>(null);

  const allActiveBranches: ActiveBranchOption[] = useMemo(() => {
    if (!context) return [];
    return context.organization.business_units.flatMap((u) =>
      u.branches.map((b) => ({ ...b, unitName: u.name })),
    );
  }, [context]);

  const loadAll = useCallback(async () => {
    const [mRes, rRes, dRes] = await Promise.all([
      fetchMembers(),
      fetchRolesAndPermissions(),
      fetchDeputies(),
    ]);
    if (mRes.ok) setMembers(mRes.data.members);
    if (rRes.ok) setRoles(rRes.data.roles);
    if (dRes.ok) setDeputies(dRes.data.deputies);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [mRes, rRes, dRes] = await Promise.all([
        fetchMembers(),
        fetchRolesAndPermissions(),
        fetchDeputies(),
      ]);
      if (!active) return;
      if (mRes.ok) setMembers(mRes.data.members);
      if (rRes.ok) setRoles(rRes.data.roles);
      if (dRes.ok) setDeputies(dRes.data.deputies);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  function handleOpenMoveModal(member: MemberSummaryDto) {
    feedback.clearFeedback();
    startTransition(async () => {
      const res = await fetchMoveMemberPreview(member.id);
      if (res.ok) {
        setMovePreview(res.data);
      } else {
        feedback.handleApiError(res.data, "Gagal memuat pratinjau mutasi cabang.");
      }
    });
  }

  function handleDeactivateMember(member: MemberSummaryDto) {
    feedback.clearFeedback();
    startTransition(async () => {
      const res = await deactivateMember(member.id);
      if (!res.ok) {
        feedback.handleApiError(res.data, "Gagal menonaktifkan anggota.");
        return;
      }
      feedback.setNotice(`Akun ${member.full_name} dinonaktifkan dan sesi dicabut.`);
      await loadAll();
    });
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Workspace · Team & Delegation"
        title="Members & Deputy Approver"
        description="Penugasan cabang tunggal (1 Akun = 1 Cabang), deteksi bentrokan SoD, Direct Staff ID UMKM, mutasi cabang, dan delegasi Deputy sementara."
        actions={
          <button
            type="button"
            onClick={() => setShowInvite((prev) => !prev)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)]"
          >
            <UserPlus className="size-3.5" aria-hidden />
            <span>{showInvite ? "Tutup Form" : "Undang / Tambah Anggota"}</span>
          </button>
        }
      />

      <div className="flex gap-2 border-b border-line pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("members")}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === "members" ? "bg-accent-soft text-ink" : "text-muted hover:text-ink"
          }`}
        >
          Team Members ({members.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("deputies")}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === "deputies" ? "bg-accent-soft text-ink" : "text-muted hover:text-ink"
          }`}
        >
          Deputy Approver ({deputies.filter((d) => d.is_currently_active).length} aktif)
        </button>
      </div>

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {credentialSlip ? (
        <CredentialSlipBanner slip={credentialSlip} onDismiss={() => setCredentialSlip(null)} />
      ) : null}

      {showInvite ? (
        <AddMemberForm
          branches={allActiveBranches}
          roles={roles}
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onCreated={async (slip) => {
            if (slip) setCredentialSlip(slip);
            setShowInvite(false);
            feedback.setNotice("Anggota tim berhasil didaftarkan dan dicatat di audit log.");
            await loadAll();
          }}
        />
      ) : null}

      {movePreview ? (
        <MoveMemberPanel
          key={movePreview.member.id}
          preview={movePreview}
          branches={allActiveBranches}
          onClose={() => setMovePreview(null)}
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onMoved={async () => {
            setMovePreview(null);
            feedback.setNotice("Anggota berhasil dipindahkan; sesi lama dicabut dan context_version dinaikkan.");
            await loadAll();
          }}
        />
      ) : null}

      {activeTab === "members" ? (
        <MembersTable
          members={members}
          loading={loading}
          isPending={isPending}
          onRequestMove={handleOpenMoveModal}
          onDeactivate={handleDeactivateMember}
        />
      ) : (
        <DeputyManagementTab
          members={members}
          deputies={deputies}
          onBeforeAction={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onSuccess={async (msg) => {
            feedback.setNotice(msg);
            await Promise.all([loadAll(), refreshContext()]);
          }}
        />
      )}
    </div>
  );
}
