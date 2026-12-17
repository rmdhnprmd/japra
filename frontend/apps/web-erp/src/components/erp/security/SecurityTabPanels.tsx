"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import type { SelectedScope } from "@/components/erp/WorkspaceContextProvider";
import { AccountIdentityCard } from "@/components/erp/security/AccountIdentityCard";
import { ChangePasswordCard } from "@/components/erp/security/ChangePasswordCard";
import { DigitalSignatureCard } from "@/components/erp/security/signature/DigitalSignatureCard";
import { MfaTotpCard } from "@/components/erp/security/MfaTotpCard";
import { OnlinePinCard } from "@/components/erp/security/OnlinePinCard";
import { PosPinRotationCard } from "@/components/erp/security/PosPinRotationCard";
import { ProfileAvatarCard } from "@/components/erp/security/ProfileAvatarCard";
import { ProfileContactCard } from "@/components/erp/security/ProfileContactCard";
import { ProfileNameCard } from "@/components/erp/security/ProfileNameCard";
import { QuickNavSettingsCard } from "@/components/erp/security/QuickNavSettingsCard";

export type SecurityTabKey = "profile" | "navigation" | "credentials" | "pins" | "signature";

interface SecurityTabPanelsProps {
  activeTab: SecurityTabKey;
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  user: WorkspaceContextDto["user"];
  tenant: WorkspaceContextDto["tenant"];
  deputy: WorkspaceContextDto["deputy"];
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallbackMessage: string) => void;
  onSuccess: (message: string) => Promise<void>;
}

export function SecurityTabPanels({
  activeTab,
  context,
  selectedScope,
  user,
  tenant,
  deputy,
  onBeforeSubmit,
  onError,
  onSuccess,
}: SecurityTabPanelsProps) {
  if (activeTab === "profile") {
    return (
      <div role="tabpanel" aria-label="Account Profile" className="grid gap-5 lg:grid-cols-2">
        <ProfileNameCard
          key={user.full_name}
          currentFullName={user.full_name}
          onBeforeSubmit={onBeforeSubmit}
          onError={onError}
          onSuccess={onSuccess}
        />

        <ProfileAvatarCard
          fullName={user.full_name}
          currentAvatarUrl={user.avatar_data_url}
          updatedAt={user.avatar_updated_at}
          onBeforeSubmit={onBeforeSubmit}
          onError={onError}
          onSuccess={onSuccess}
        />

        <ProfileContactCard
          key={`${user.email ?? ""}|${user.phone_number ?? ""}`}
          currentEmail={user.email}
          currentPhoneNumber={user.phone_number ?? null}
          onBeforeSubmit={onBeforeSubmit}
          onError={onError}
          onSuccess={onSuccess}
        />

        <AccountIdentityCard user={user} tenant={tenant} />
      </div>
    );
  }

  if (activeTab === "navigation") {
    return (
      <div role="tabpanel" aria-label="Navigation">
        <QuickNavSettingsCard
          context={context}
          selectedScope={selectedScope}
          onBeforeSubmit={onBeforeSubmit}
          onError={onError}
          onSuccess={onSuccess}
        />
      </div>
    );
  }

  if (activeTab === "credentials") {
    return (
      <div role="tabpanel" aria-label="Password & 2FA" className="grid gap-5 lg:grid-cols-2">
        <ChangePasswordCard
          isTenantAdmin={user.is_tenant_admin}
          onBeforeSubmit={onBeforeSubmit}
          onError={onError}
          onSuccess={onSuccess}
        />
        <MfaTotpCard
          isMfaEnabled={user.is_mfa_enabled}
          isTenantAdmin={user.is_tenant_admin}
          hasOnlinePin={user.has_online_pin}
          canResetMfa={
            !user.is_tenant_admin ||
            tenant?.status === "TRIAL" ||
            tenant?.subscription_tier === "TRIAL"
          }
          onBeforeSubmit={onBeforeSubmit}
          onError={onError}
          onSuccess={onSuccess}
        />
      </div>
    );
  }

  if (activeTab === "pins") {
    return (
      <div role="tabpanel" aria-label="POS & Online PINs" className="grid gap-5 lg:grid-cols-2">
        <PosPinRotationCard onBeforeSubmit={onBeforeSubmit} onError={onError} onSuccess={onSuccess} />
        {user.is_tenant_admin ? (
          <OnlinePinCard
            isPinCoolingActive={Boolean(tenant?.is_pin_cooling_active)}
            pinCoolingEndsAt={tenant?.pin_cooling_ends_at}
            onBeforeSubmit={onBeforeSubmit}
            onError={onError}
            onSuccess={onSuccess}
          />
        ) : null}
      </div>
    );
  }

  if (activeTab === "signature" && user.requires_signature) {
    return (
      <div role="tabpanel" aria-label="Digital Signature">
        <DigitalSignatureCard
          currentSignatureUrl={user.signature_data_url}
          updatedAt={user.signature_updated_at}
          roles={user.roles}
          isDeputy={deputy !== null}
          onBeforeSubmit={onBeforeSubmit}
          onError={onError}
          onSuccess={onSuccess}
        />
      </div>
    );
  }

  return null;
}
