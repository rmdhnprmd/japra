"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ChangePasswordCard } from "@/components/erp/security/ChangePasswordCard";
import { DigitalSignatureCard } from "@/components/erp/security/DigitalSignatureCard";
import { MfaTotpCard } from "@/components/erp/security/MfaTotpCard";
import { OnlinePinCard } from "@/components/erp/security/OnlinePinCard";
import { PosPinRotationCard } from "@/components/erp/security/PosPinRotationCard";
import { ProfileAvatarCard } from "@/components/erp/security/ProfileAvatarCard";
import { ProfileNameCard } from "@/components/erp/security/ProfileNameCard";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpTabBar } from "@/components/erp/shared/ErpTabBar";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";

type SecurityTabKey = "profile" | "credentials" | "pins" | "signature";

function parseSecurityTabParam(raw: string | null | undefined): SecurityTabKey | null {
  const normalized = raw?.replace(/^#/, "").trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === "profile" || normalized === "profil" || normalized === "name" || normalized === "nama" || normalized === "account") {
    return "profile";
  }
  if (normalized === "signature" || normalized === "ttd") {
    return "signature";
  }
  if (normalized === "pins" || normalized === "pin" || normalized === "pos-pin" || normalized === "online-pin") {
    return "pins";
  }
  if (normalized === "credentials" || normalized === "password" || normalized === "2fa" || normalized === "mfa") {
    return "credentials";
  }
  return null;
}

function ProfileSecurityContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { context, refreshContext } = useWorkspaceContext();
  const feedback = useErpFeedback();

  const queryTab = parseSecurityTabParam(searchParams.get("tab"));
  const [hashTab, setHashTab] = useState<SecurityTabKey | null>(null);

  useEffect(() => {
    const syncFromHash = () => {
      const next = parseSecurityTabParam(window.location.hash);
      setHashTab(next);
    };
    queueMicrotask(syncFromHash);
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  if (!context) return null;
  const { user, tenant, deputy } = context;

  const requestedTab: SecurityTabKey = queryTab ?? hashTab ?? "credentials";
  const activeTab: SecurityTabKey =
    requestedTab === "signature" && !user.requires_signature ? "credentials" : requestedTab;

  function handleTabChange(nextTab: SecurityTabKey) {
    feedback.clearFeedback();
    setHashTab(null);
    const params = new URLSearchParams(searchParams.toString());
    if (nextTab === "credentials") {
      params.delete("tab");
    } else {
      params.set("tab", nextTab);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  async function handleSuccess(message: string) {
    feedback.setNotice(message);
    await refreshContext();
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Profile > Settings & Security"
        title={user.requires_signature ? "Profile, Credentials & Digital Signature" : "Profile, Credentials & 2FA"}
        description="Manage your account details, password, two-factor authentication, and PINs."
      />

      <ErpTabBar<SecurityTabKey>
        ariaLabel="Profile, security, and signature tabs"
        activeKey={activeTab}
        onChange={handleTabChange}
        items={[
          { key: "profile", label: "Account Profile" },
          { key: "credentials", label: "Password & 2FA" },
          { key: "pins", label: "POS & Online PINs" },
          {
            key: "signature",
            label: "Digital Signature",
            visible: user.requires_signature,
          },
        ]}
      />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {activeTab === "profile" ? (
        <div role="tabpanel" aria-label="Account Profile" className="grid gap-5 lg:grid-cols-2">
          <ProfileNameCard
            key={user.full_name}
            currentFullName={user.full_name}
            onBeforeSubmit={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onSuccess={handleSuccess}
          />

          <ProfileAvatarCard
            fullName={user.full_name}
            currentAvatarUrl={user.avatar_data_url}
            updatedAt={user.avatar_updated_at}
            onBeforeSubmit={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onSuccess={handleSuccess}
          />

          <section className="space-y-3 rounded-2xl border border-line bg-surface p-5 lg:col-span-2">
            <h2 className="font-display text-sm font-semibold text-ink">Account Identity</h2>
            <p className="text-xs text-muted">
              Review your login identity, active roles, and branch assignment. To update a staff work email, contact your Tenant Admin via Workspace &gt; Members.
            </p>
            <dl className="grid gap-2.5 text-xs md:grid-cols-2 md:gap-x-8">
              <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
                <dt className="text-muted">Current Name</dt>
                <dd className="font-semibold text-ink">{user.full_name}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
                <dt className="text-muted">Login Credential</dt>
                <dd className="font-mono text-ink">{user.email ?? user.staff_id ?? user.username ?? "-"}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2 md:border-b-0 md:pb-0">
                <dt className="text-muted">Roles</dt>
                <dd className="font-mono text-ink">{user.roles.join(", ") || "-"}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Branch</dt>
                <dd className="text-ink">
                  {user.branch ? `${user.branch.name} (${user.branch.code})` : "All Branches (Tenant-Wide)"}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      ) : null}

      {activeTab === "credentials" ? (
        <div role="tabpanel" aria-label="Password & 2FA" className="grid gap-5 lg:grid-cols-2">
          <ChangePasswordCard
            isTenantAdmin={user.is_tenant_admin}
            onBeforeSubmit={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onSuccess={handleSuccess}
          />

          <MfaTotpCard
            isMfaEnabled={user.is_mfa_enabled}
            onBeforeSubmit={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onSuccess={handleSuccess}
          />
        </div>
      ) : null}

      {activeTab === "pins" ? (
        <div role="tabpanel" aria-label="POS & Online PINs" className="grid gap-5 lg:grid-cols-2">
          <PosPinRotationCard
            onBeforeSubmit={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onSuccess={handleSuccess}
          />

          {user.is_tenant_admin ? (
            <OnlinePinCard
              isPinCoolingActive={Boolean(tenant?.is_pin_cooling_active)}
              pinCoolingEndsAt={tenant?.pin_cooling_ends_at}
              onBeforeSubmit={feedback.clearFeedback}
              onError={feedback.handleApiError}
              onSuccess={handleSuccess}
            />
          ) : null}
        </div>
      ) : null}

      {activeTab === "signature" && user.requires_signature ? (
        <div role="tabpanel" aria-label="Digital Signature">
          <DigitalSignatureCard
            currentSignatureUrl={user.signature_data_url}
            updatedAt={user.signature_updated_at}
            roles={user.roles}
            isDeputy={deputy !== null}
            onBeforeSubmit={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onSuccess={handleSuccess}
          />
        </div>
      ) : null}
    </div>
  );
}

export default function ProfileSecurityPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading security settings...
        </div>
      }
    >
      <ProfileSecurityContent />
    </Suspense>
  );
}
