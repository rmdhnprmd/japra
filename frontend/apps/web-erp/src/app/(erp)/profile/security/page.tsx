"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { SecurityTabPanels, type SecurityTabKey } from "@/components/erp/security/SecurityTabPanels";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTabBar } from "@/components/erp/shared/navigation/ErpTabBar";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";

function parseSecurityTabParam(raw: string | null | undefined): SecurityTabKey | null {
  const normalized = raw?.replace(/^#/, "").trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === "profile" || normalized === "profil" || normalized === "name" || normalized === "nama" || normalized === "account") {
    return "profile";
  }
  if (normalized === "navigation" || normalized === "nav" || normalized === "quick-nav" || normalized === "navigasi" || normalized === "menu") {
    return "navigation";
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
  const { context, selectedScope, refreshContext } = useWorkspaceContext();
  const feedback = useErpFeedback();

  const queryTab = parseSecurityTabParam(searchParams.get("tab"));
  const [hashTab, setHashTab] = useState<SecurityTabKey | null>(null);

  useEffect(() => {
    const syncFromHash = () => {
      setHashTab(parseSecurityTabParam(window.location.hash));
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
    <div>
      <ErpPageHeader
        icon="controls"
        showSearch
        title={user.requires_signature ? "Profile, Credentials & Digital Signature" : "Profile, Credentials & 2FA"}
        description="Manage your account details, password, two-factor authentication, and PINs."
      />

      <ErpTabBar<SecurityTabKey>
        variant="folder"
        ariaLabel="Profile, security, and signature tabs"
        activeKey={activeTab}
        onChange={handleTabChange}
        items={[
          { key: "profile", label: "Account Profile" },
          { key: "navigation", label: "Navigation" },
          { key: "credentials", label: "Password & 2FA" },
          { key: "pins", label: "POS & Online PINs" },
          { key: "signature", label: "Digital Signature", visible: user.requires_signature },
        ]}
      />

      <ErpPageSheet sheetClassName="space-y-5">
        <ErpFeedbackAlerts
          blockPayload={feedback.blockPayload}
          onDismissBlock={() => feedback.setBlockPayload(null)}
          errorMessage={feedback.errorMessage}
          notice={feedback.notice}
        />

        <SecurityTabPanels
          activeTab={activeTab}
          context={context}
          selectedScope={selectedScope}
          user={user}
          tenant={tenant}
          deputy={deputy}
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onSuccess={handleSuccess}
        />
      </ErpPageSheet>
    </div>
  );
}

export default function ProfileSecurityPage() {
  return (
    <Suspense fallback={<ErpStatusBox message="Loading security settings..." />}>
      <ProfileSecurityContent />
    </Suspense>
  );
}
