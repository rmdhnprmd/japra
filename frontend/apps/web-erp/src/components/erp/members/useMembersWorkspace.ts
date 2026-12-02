"use client";

import type {
  DeputyAssignmentListItemDto,
  MemberCredentialSlipDto,
  MemberSummaryDto,
  MoveMemberPreviewDto,
  RoleSummaryDto,
} from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import type { ActiveBranchOption } from "@/components/erp/members/types";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  deactivateMember,
  fetchDeputies,
  fetchMembers,
  fetchMoveMemberPreview,
  fetchRolesAndPermissions,
} from "@/lib/workspace/workspaceClient";

export function useMembersWorkspace() {
  const {
    context,
    refreshContext,
    feedback,
    submitting: isPending,
    runMutation,
  } = useErpWorkspaceBootstrap();
  const [activeTab, setActiveTab] = useState<"members" | "deputies">("members");
  const [members, setMembers] = useState<MemberSummaryDto[]>([]);
  const [roles, setRoles] = useState<RoleSummaryDto[]>([]);
  const [deputies, setDeputies] = useState<DeputyAssignmentListItemDto[]>([]);
  const [showInvite, setShowInvite] = useState(false);
  const [credentialSlip, setCredentialSlip] = useState<MemberCredentialSlipDto | null>(null);
  const [movePreview, setMovePreview] = useState<MoveMemberPreviewDto | null>(null);
  const emailModal = useOverlayTarget<MemberSummaryDto>();
  const rolesModal = useOverlayTarget<MemberSummaryDto>();

  const allActiveBranches: ActiveBranchOption[] = useMemo(() => {
    if (!context) return [];
    return context.organization.business_units.flatMap((u) =>
      u.branches.map((b) => ({ ...b, unitName: u.name })),
    );
  }, [context]);

  const fetchMembersBundle = useCallback(async (isCurrent: () => boolean) => {
    const [mRes, rRes, dRes] = await Promise.all([
      fetchMembers(),
      fetchRolesAndPermissions(),
      fetchDeputies(),
    ]);
    if (!isCurrent()) return;
    if (mRes.ok) setMembers(mRes.data.members);
    if (rRes.ok) setRoles(rRes.data.roles);
    if (dRes.ok) setDeputies(dRes.data.deputies);
  }, []);

  const { loading, reload: loadAll } = useErpAsyncLoad(fetchMembersBundle);

  async function handleOpenMoveModal(member: MemberSummaryDto) {
    await runMutation(() => fetchMoveMemberPreview(member.id), {
      errorFallback: "Failed to load branch transfer preview.",
      onSuccess: (res) => {
        setMovePreview(res.data);
      },
    });
  }

  async function handleDeactivateMember(member: MemberSummaryDto) {
    await runMutation(() => deactivateMember(member.id), {
      errorFallback: "Failed to deactivate member.",
      successNotice: `Deactivated ${member.full_name} and revoked active sessions.`,
      onSuccess: async () => {
        await loadAll();
      },
    });
  }

  return {
    context,
    refreshContext,
    feedback,
    activeTab,
    setActiveTab,
    members,
    roles,
    deputies,
    loading,
    isPending,
    showInvite,
    setShowInvite,
    credentialSlip,
    setCredentialSlip,
    movePreview,
    setMovePreview,
    emailModal,
    rolesModal,
    allActiveBranches,
    loadAll,
    handleOpenMoveModal,
    handleDeactivateMember,
  };
}
