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
import { EditMemberEmailModal } from "@/components/erp/members/EditMemberEmailModal";
import { MembersTable } from "@/components/erp/members/MembersTable";
import { MoveMemberPanel } from "@/components/erp/members/MoveMemberPanel";
import type { ActiveBranchOption } from "@/components/erp/members/types";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { useOverlayTarget } from "@/components/erp/shared/ErpOverlay";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { ErpTabBar } from "@/components/erp/shared/ErpTabBar";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  deactivateMember,
  fetchDeputies,
  fetchMembers,
  fetchMoveMemberPreview,
  fetchRolesAndPermissions,
} from "@/lib/workspace/workspaceClient";

function MembersAndDeputiesContent() {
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
  const emailModal = useOverlayTarget<MemberSummaryDto>();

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
        feedback.handleApiError(res.data, "Failed to load branch transfer preview.");
      }
    });
  }

  function handleDeactivateMember(member: MemberSummaryDto) {
    feedback.clearFeedback();
    startTransition(async () => {
      const res = await deactivateMember(member.id);
      if (!res.ok) {
        feedback.handleApiError(res.data, "Failed to deactivate member.");
        return;
      }
      feedback.setNotice(`Deactivated ${member.full_name} and revoked active sessions.`);
      await loadAll();
    });
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Workspace · Team & Delegation"
        title="Members & Deputy Approver"
        description="Manage single-branch assignments (1 Account = 1 Branch), SoD conflict checks, Direct Staff IDs, branch transfers, and temporary deputy delegations."
        actions={
          <button
            type="button"
            onClick={() => setShowInvite((prev) => !prev)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)]"
          >
            <UserPlus className="size-3.5" aria-hidden />
            <span>{showInvite ? "Close Form" : "Add Member"}</span>
          </button>
        }
      />

      <ErpTabBar
        ariaLabel="Members and deputy tabs"
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: "members", label: "Team Members", count: members.length },
          {
            key: "deputies",
            label: "Deputy Approver",
            count: deputies.filter((d) => d.is_currently_active).length,
          },
        ]}
      />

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
            feedback.setNotice("Member added and recorded in the audit log.");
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
            feedback.setNotice("Member transferred, previous sessions revoked, and access context refreshed.");
            await loadAll();
          }}
        />
      ) : null}

      {activeTab === "members" ? (
        <MembersTable
          members={members}
          loading={loading}
          isPending={isPending}
          currentUserIsPrimaryTa={context?.user.roles.includes("TENANT_ADMIN") ?? false}
          onRequestEditEmail={(member) => {
            feedback.clearFeedback();
            emailModal.openWith(member);
          }}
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

      {emailModal.target ? (
        <EditMemberEmailModal
          key={emailModal.target.id}
          member={emailModal.target}
          open={emailModal.open}
          isSelf={emailModal.target.id === context?.user.id}
          onClose={emailModal.close}
          onExited={emailModal.clear}
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onUpdated={async (member, newEmail) => {
            const isSelf = member.id === context?.user.id;
            emailModal.close();
            feedback.setNotice(
              isSelf
                ? `Updated your account email to ${newEmail}.`
                : `Updated ${member.full_name}'s email to ${newEmail} and revoked active sessions.`,
            );
            await (isSelf ? Promise.all([loadAll(), refreshContext()]) : loadAll());
          }}
        />
      ) : null}
    </div>
  );
}

export default function MembersAndDeputiesPage() {
  return (
    <ErpRouteGuard
      requireTenantAdmin
      deniedMessage="Only Tenant Admins and Co-Admins can access Members & Deputies."
    >
      <MembersAndDeputiesContent />
    </ErpRouteGuard>
  );
}
