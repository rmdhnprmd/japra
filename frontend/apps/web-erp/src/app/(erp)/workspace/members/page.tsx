"use client";

import { UserPlus } from "lucide-react";
import { AddMemberForm } from "@/components/erp/members/add-member/AddMemberForm";
import { CredentialSlipBanner } from "@/components/erp/members/directory/CredentialSlipBanner";
import { DeputyManagementTab } from "@/components/erp/members/deputy/DeputyManagementTab";
import { EditMemberEmailModal } from "@/components/erp/members/directory/EditMemberEmailModal";
import { EditMemberRolesModal } from "@/components/erp/members/directory/EditMemberRolesModal";
import { MembersTable } from "@/components/erp/members/directory/MembersTable";
import { MoveMemberPanel } from "@/components/erp/members/directory/MoveMemberPanel";
import { useMembersWorkspace } from "@/components/erp/members/useMembersWorkspace";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpTabBar } from "@/components/erp/shared/navigation/ErpTabBar";

function MembersAndDeputiesContent() {
  const ws = useMembersWorkspace();
  const { feedback, context } = ws;

  return (
    <div>
      <ErpPageHeader
        icon="members"
        title="Members & Deputy Approver"
        description="Manage single-branch assignments (1 Account = 1 Branch), SoD conflict checks, Direct Staff IDs, branch transfers, and temporary deputy delegations."
        actions={
          <ErpButton
            variant="cta"
            size="lg"
            onClick={() => ws.setShowInvite((prev) => !prev)}
            className="min-h-10 gap-2 px-4"
          >
            <UserPlus className="size-3.5" aria-hidden />
            <span>{ws.showInvite ? "Close Form" : "Add Member"}</span>
          </ErpButton>
        }
      />

      <ErpTabBar
        variant="folder"
        ariaLabel="Members and deputy tabs"
        activeKey={ws.activeTab}
        onChange={ws.setActiveTab}
        items={[
          { key: "members", label: "Team Members", count: ws.members.length },
          {
            key: "deputies",
            label: "Deputy Approver",
            count: ws.deputies.filter((d) => d.is_currently_active).length,
          },
        ]}
      />

      <ErpPageSheet sheetClassName="space-y-5">
        <ErpFeedbackAlerts
          blockPayload={feedback.blockPayload}
          onDismissBlock={() => feedback.setBlockPayload(null)}
          errorMessage={feedback.errorMessage}
          notice={feedback.notice}
        />

        {ws.credentialSlip ? (
          <CredentialSlipBanner slip={ws.credentialSlip} onDismiss={() => ws.setCredentialSlip(null)} />
        ) : null}

        {ws.showInvite ? (
          <AddMemberForm
            branches={ws.allActiveBranches}
            roles={ws.roles}
            onBeforeSubmit={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onCreated={async (slip) => {
              if (slip) ws.setCredentialSlip(slip);
              ws.setShowInvite(false);
              feedback.setNotice("Member added and recorded in the audit log.");
              await ws.loadAll();
            }}
          />
        ) : null}

        {ws.movePreview ? (
          <MoveMemberPanel
            key={ws.movePreview.member.id}
            preview={ws.movePreview}
            branches={ws.allActiveBranches}
            onClose={() => ws.setMovePreview(null)}
            onBeforeSubmit={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onMoved={async () => {
              ws.setMovePreview(null);
              feedback.setNotice("Member transferred, previous sessions revoked, and access context refreshed.");
              await ws.loadAll();
            }}
          />
        ) : null}

        {ws.activeTab === "members" ? (
          <MembersTable
            members={ws.members}
            loading={ws.loading}
            isPending={ws.isPending}
            currentUserIsPrimaryTa={context?.user.roles.includes("TENANT_ADMIN") ?? false}
            currentUserId={context?.user.id ?? null}
            onRequestEditEmail={(member) => {
              feedback.clearFeedback();
              ws.emailModal.openWith(member);
            }}
            onRequestEditRoles={(member) => {
              feedback.clearFeedback();
              ws.rolesModal.openWith(member);
            }}
            onRequestMove={ws.handleOpenMoveModal}
            onDeactivate={ws.handleDeactivateMember}
          />
        ) : (
          <DeputyManagementTab
            members={ws.members}
            deputies={ws.deputies}
            onBeforeAction={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onSuccess={async (msg) => {
              feedback.setNotice(msg);
              await Promise.all([ws.loadAll(), ws.refreshContext()]);
            }}
          />
        )}
      </ErpPageSheet>

      {ws.rolesModal.target ? (
        <EditMemberRolesModal
          key={ws.rolesModal.target.id}
          member={ws.rolesModal.target}
          roles={ws.roles}
          branches={ws.allActiveBranches}
          open={ws.rolesModal.open}
          onClose={ws.rolesModal.close}
          onExited={ws.rolesModal.clear}
          onBeforeSubmit={feedback.clearFeedback}
          onUpdated={async (member) => {
            ws.rolesModal.close();
            feedback.setNotice(`Updated ${member.full_name}'s roles and recorded the change in the audit log.`);
            await ws.loadAll();
          }}
        />
      ) : null}

      {ws.emailModal.target ? (
        <EditMemberEmailModal
          key={ws.emailModal.target.id}
          member={ws.emailModal.target}
          open={ws.emailModal.open}
          isSelf={ws.emailModal.target.id === context?.user.id}
          onClose={ws.emailModal.close}
          onExited={ws.emailModal.clear}
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onUpdated={async (member, result) => {
            const isSelf = member.id === context?.user.id;
            ws.emailModal.close();

            if (result.emailChanged && result.phoneChanged) {
              feedback.setNotice(
                isSelf
                  ? `Updated your email to ${result.email} and phone number.`
                  : `Updated ${member.full_name}'s email to ${result.email}, updated phone number, and revoked active sessions.`,
              );
            } else if (result.emailChanged) {
              feedback.setNotice(
                isSelf
                  ? `Updated your account email to ${result.email}.`
                  : `Updated ${member.full_name}'s email to ${result.email} and revoked active sessions.`,
              );
            } else {
              feedback.setNotice(
                isSelf
                  ? "Updated your account phone number."
                  : `Updated ${member.full_name}'s phone number.`,
              );
            }

            await (isSelf ? Promise.all([ws.loadAll(), ws.refreshContext()]) : ws.loadAll());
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
